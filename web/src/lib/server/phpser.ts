// PHP serialize()/unserialize() for the plain data types the members DB holds (users.data,
// and users.secure / users.vsecure once decrypted): null, bool, int, float, string, array.
// Strings are counted in UTF-8 bytes, as PHP counts them. A PHP string that is not valid UTF-8 (a V-encrypted value
// inside users.vsecure) comes back as a Buffer, and a Buffer is written as those bytes (use serializeBytes). Objects (O:, C:), references (r:, R:)
// and escaped strings (S:) are rejected.
//
// JS mapping: PHP list arrays <-> JS arrays; PHP assoc arrays <-> plain objects. Limits:
// - an integer-valued JS number (within +-2^53) is written as an int; wrap it in PhpFloat to write a PHP float.
//   unserialize returns exactly those floats (5.0, -0.0) as PhpFloat, so a read/write round trip keeps d: and i: apart;
//   other floats come back as plain numbers
// - JS orders integer-like object keys first and ascending, so a PHP assoc array with such keys
//   (other than 0..n-1) can come back in a different key order

export class PhpFloat {
  constructor(public v: number) {}
  valueOf() { return this.v }
}

const intLike = (n: number) => Number.isSafeInteger(n) || Object.is(n, -0) // what serialize would write as an int

export type PhpVal = null | boolean | number | bigint | string | Buffer | PhpFloat | PhpVal[] | { [k: string]: PhpVal }

const MAX_DEPTH = 64
const utf8 = new TextDecoder('utf-8', { fatal: true })
const INT_KEY = /^(0|-?[1-9]\d*)$/ // the keys PHP turns into ints

/** PHP's text for a float (serialize_precision -1): shortest round trip digits, E notation outside 1e-4 .. 1e17. */
function dbl(n: number): string {
  if (Number.isNaN(n)) return 'NAN'
  if (!Number.isFinite(n)) return n < 0 ? '-INF' : 'INF'
  if (Object.is(n, -0)) return '-0'
  const [m, e] = n.toExponential().split('e')
  const x = +e
  if (x < -4 || x >= 17) {
    const [i, f = ''] = m.split('.')
    return `${i}.${f || '0'}E${x < 0 ? '-' : '+'}${Math.abs(x)}`
  }
  return String(n)
}

const lat = (v: string | Buffer) => (Buffer.isBuffer(v) ? v : Buffer.from(v, 'utf8')).toString('latin1') // one char per byte

/** Serialize a value the way PHP's serialize() does, as text (for values that hold no Buffer). */
export const serialize = (v: PhpVal | undefined) => serializeBytes(v).toString('utf8')

/** Serialize a value the way PHP's serialize() does, as bytes. */
export const serializeBytes = (v: PhpVal | undefined) => Buffer.from(ser(v, 0), 'latin1')

// Works in latin1 text, one char per byte, so Buffers and UTF-8 strings mix.

function ser(v: PhpVal | undefined, depth: number): string {
  if (depth > MAX_DEPTH) throw new Error('serialize: nested too deep')
  if (v === null) return 'N;'
  if (typeof v === 'boolean') return `b:${+v};`
  if (typeof v === 'bigint') return `i:${v};`
  if (typeof v === 'number') return intLike(v) && !Object.is(v, -0) ? `i:${v};` : `d:${dbl(v)};`
  if (v instanceof PhpFloat) return `d:${dbl(v.v)};`
  if (typeof v === 'string' || Buffer.isBuffer(v)) { const t = lat(v); return `s:${t.length}:"${t}";` }
  if (Array.isArray(v)) return `a:${v.length}:{${v.map((x, i) => `i:${i};${ser(x, depth + 1)}`).join('')}}`
  if (v && typeof v === 'object') {
    const ks = Object.keys(v)
    return `a:${ks.length}:{${ks.map(k => (INT_KEY.test(k) && Number.isSafeInteger(+k) ? `i:${k};` : ser(k, 0)) + ser(v[k], depth + 1)).join('')}}`
  }
  throw new Error(`serialize: cannot serialize ${typeof v}`)
}

/** Parse PHP serialized data (string, or bytes when the exact bytes matter). Throws on malformed input. */
export function unserialize(s: string | Uint8Array): PhpVal {
  const b = typeof s === 'string' ? Buffer.from(s, 'utf8') : Buffer.from(s.buffer, s.byteOffset, s.byteLength)
  let p = 0
  const bad = (why: string): never => { throw new Error(`unserialize: ${why} at byte ${p}`) }
  const eat = (c: string) => { if (b[p] !== c.charCodeAt(0)) bad(`expected "${c}"`); p++ }
  const upto = (c: string) => { // text up to the next c (consumed)
    const i = b.indexOf(c, p)
    if (i < 0) bad(`missing "${c}"`)
    const t = b.toString('latin1', p, i)
    p = i + 1
    return t
  }
  const int = (t: string) => { // digits only, so Number() is exact enough to tell safe ints
    if (!/^[+-]?\d+$/.test(t)) bad('bad integer')
    const n = Number(t)
    return Number.isSafeInteger(n) ? n : BigInt(t)
  }
  const len = (t: string) => /^\d+$/.test(t) ? Number(t) : bad('bad length')
  const str = (): string | Buffer => {
    const n = len(upto(':'))
    eat('"')
    if (p + n > b.length) bad('string runs past the end')
    const t = b.subarray(p, p + n)
    p += n
    eat('"')
    try { return utf8.decode(t) } catch { return Buffer.from(t) }
  }
  const val = (depth: number): PhpVal => {
    if (depth > MAX_DEPTH) bad('nested too deep')
    const type = String.fromCharCode(b[p++])
    if (type === 'N') { eat(';'); return null }
    eat(':')
    if (type === 'b') { const t = upto(';'); if (t !== '0' && t !== '1') bad('bad bool'); return t === '1' }
    if (type === 'i') return int(upto(';'))
    if (type === 'd') {
      const t = upto(';')
      if (t === 'NAN') return NaN
      if (t === 'INF' || t === '-INF') return t === 'INF' ? Infinity : -Infinity
      if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)) bad('bad float')
      const n = Number(t)
      return intLike(n) ? new PhpFloat(n) : n
    }
    if (type === 's') { const t = str(); eat(';'); return t }
    if (type === 'a') {
      const n = len(upto(':'))
      eat('{')
      const ents: [string | number | bigint, PhpVal][] = []
      for (let i = 0; i < n; i++) {
        const kt = String.fromCharCode(b[p++])
        eat(':')
        const k = kt === 'i' ? int(upto(';')) : kt === 's' ? (() => { const t = str(); eat(';'); return typeof t === 'string' ? t : bad('key is not UTF-8') })() : bad('bad array key')
        ents.push([k, val(depth + 1)])
      }
      eat('}')
      if (ents.every(([k], i) => k === i)) return ents.map(([, v]) => v)
      const o: { [k: string]: PhpVal } = {}
      for (const [k, v] of ents) Object.defineProperty(o, String(k), { value: v, enumerable: true, writable: true, configurable: true }) // defineProperty: a key "__proto__" stays plain data
      return o
    }
    return bad(`unsupported type "${type}"`)
  }
  const v = val(0)
  if (p !== b.length) bad('trailing data')
  return v
}
