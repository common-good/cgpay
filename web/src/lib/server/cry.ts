// Encryption byte-compatible with PHP's u\cry and u\decry (cgmembers-frame rcredits/cg-util.inc).
// A value is CRYPT_FLAG + type letter + body. Node does P (searchable email, phone), S (users.secure blobs),
// C (cookies) and H (photos). V (users.vsecure values of activated accounts) node only encrypts, with the public key;
// decrypting V and R needs an admin-held key, so node recognizes them but never decrypts them.

import { constants, createCipheriv, createDecipheriv, createPublicKey, getCipherInfo, publicEncrypt, randomBytes } from 'node:crypto'
import { cryHow, type CryType } from './cgconf'

export const CRYPT_FLAG = '`!'
const ALL_TYPES = 'CHPRSV'
type In = string | Buffer | number

const bytes = (v: In) => (Buffer.isBuffer(v) ? v : Buffer.from(String(v), 'utf8'))

export function cryType(v: unknown) {
  const s = Buffer.isBuffer(v) ? v.subarray(0, 3).toString('latin1') : typeof v === 'string' ? v : ''
  const t = s.startsWith(CRYPT_FLAG) ? s[CRYPT_FLAG.length] : ''
  return t && ALL_TYPES.includes(t) ? t : null
}

export const isCrypted = (v: unknown) => cryType(v) !== null

// PHP strXor: mask repeats.
function xor(s: Buffer, mask: Buffer) {
  return Buffer.from(s.map((c, i) => c ^ mask[i % mask.length]))
}

// PHP strRotate: rotate the string's bits n places left (right for negative n).
function rot(s: Buffer, n: number) {
  const blen = s.length * 8
  if (!blen) return s
  n = (n % blen) + (n < 0 ? blen : 0)
  const chars = Math.trunc(n / 8), bits = n & 7
  s = Buffer.concat([s.subarray(chars), s.subarray(0, chars)])
  if (!bits) return s
  return Buffer.from(s.map((c, i) => (c << bits) + (s[(i + 1) % s.length] >> (8 - bits))))
}

// PHP strScramble: swap each byte with one at a key-chosen place; unscrambling makes the same swaps in reverse order.
function scram(s: Buffer, key: Buffer, un: boolean) {
  s = Buffer.from(s)
  for (let i0 = 0; i0 < s.length; i0++) {
    const i = un ? s.length - i0 - 1 : i0, j = key[i % key.length] % s.length, c = s[i]
    s[i] = s[j]; s[j] = c
  }
  return s
}

// Any openssl cipher named in the config (u\crypt): key cut to 32 bytes and IV to the cipher's IV length,
// both zero-padded as openssl pads them for PHP. PHP returns standard base64 (with padding).
function aes(s: Buffer, how: string, key: Buffer, iv: Buffer, de: boolean) {
  const info = getCipherInfo(how)
  if (!info) throw new Error(`unknown cipher: ${how}`)
  const fit = (b: Buffer, n = 0) => Buffer.concat([b, Buffer.alloc(n)]).subarray(0, n)
  const k = fit(key.subarray(0, 32), info.keyLength), v = fit(iv, info.ivLength ?? 0)
  if (de) {
    const d = createDecipheriv(how, k, v)
    return Buffer.concat([d.update(Buffer.from(s.toString('latin1'), 'base64')), d.final()])
  }
  const c = createCipheriv(how, k, v)
  return Buffer.from(Buffer.concat([c.update(s), c.final()]).toString('base64'), 'latin1')
}

export const PP_TRASH_LEN = 30 // PHP's random bytes added before the public-key step; PHP strips them after decrypting

// PHP's 'pp' step (V only): random bytes added, then RSA with the public key (openssl_public_encrypt, PKCS#1 v1.5).
// pw is the key's DER (u\fmtKey makes it a PUBLIC KEY PEM, so SubjectPublicKeyInfo).
function pp(s: Buffer, pw: Buffer) {
  const key = createPublicKey({ key: pw, format: 'der', type: 'spki' })
  return publicEncrypt({ key, padding: constants.RSA_PKCS1_PADDING }, Buffer.concat([s, randomBytes(PP_TRASH_LEN)]))
}

// Apply the config's steps for type t (or the given ones: tests undo V's steps before pp with this).
export function run(t: CryType, s: Buffer, de: boolean, hows = cryHow(t).hows) {
  const { pw, iv } = cryHow(t)
  for (const how of de ? [...hows].reverse() : hows) {
    if (how === 'xor') s = xor(s, Buffer.concat([pw, iv]))
    else if (how === 'rot') s = rot(s, pw.readUInt32BE(0) * (de ? -1 : 1))
    else if (how === 'scram') s = scram(s, Buffer.concat([pw, iv]), de)
    else if (how === 'pp' && t === 'V' && !de) s = pp(s, pw)
    else if (how === 'b64') s = de ? Buffer.from(s.toString('latin1'), 'base64url') : Buffer.from(s.toString('base64url'), 'latin1')
    else s = aes(s, how, pw, iv, de)
  }
  return s
}

function check(t: string, types = 'CHPS') {
  if (!types.includes(t) || t.length !== 1) throw new Error(`node does not handle crypt type ${t} here`)
}

/**
 * Encrypt like u\cry(t, v). P, C and H give a string, S and V give bytes (they are not text). Empty in, empty out.
 * V output differs each time (random bytes are added before the public-key step), as in PHP.
 * Normalize before encrypting a searchable value: see cryEmail and cryPhone.
 */
export function cry(t: 'S' | 'V', v: In): Buffer
export function cry(t: 'C' | 'H' | 'P', v: In): string
export function cry(t: CryType, v: In): string | Buffer {
  check(t, 'CHPSV')
  const s = bytes(v)
  const res = s.length ? Buffer.concat([Buffer.from(CRYPT_FLAG + t, 'latin1'), run(t, s, false)]) : s
  return t === 'S' || t === 'V' ? res : res.toString('latin1')
}

/**
 * Decrypt like u\decry(t, v). A value without the flag is legacy plaintext and comes back as is;
 * one flagged with another type throws (as PHP does). P and C give a string, S and H give bytes.
 */
export function decry(t: 'S' | 'H', v: In): Buffer
export function decry(t: 'C' | 'P', v: In): string
export function decry(t: CryType, v: In): string | Buffer {
  check(t)
  let s = typeof v === 'string' && v.startsWith(CRYPT_FLAG) ? Buffer.from(v, 'latin1') : bytes(v)
  if (s.subarray(0, CRYPT_FLAG.length).toString('latin1') === CRYPT_FLAG) {
    if (cryType(s) !== t) throw new Error(`encrypted value must begin with ${CRYPT_FLAG}${t}`)
    s = run(t, s.subarray(CRYPT_FLAG.length + 1), true)
  }
  return t === 'S' || t === 'H' ? s : s.toString('utf8')
}

/** The searchable form of an email, as PHP stores users.email and r_invites.email. */
export const cryEmail = (email: string) => cry('P', email.toLowerCase())

/** The searchable form of a phone, as PHP stores users.phone (null if it is not a phone number). */
export function cryPhone(phone: string) {
  const n = fmtPhone(phone)
  return n ? cry('P', n) : null
}

/** PHP u\fmtPhone(phone, '+n'): '+1' and 10 digits for the US, '+' and the digits otherwise; null if not a phone. */
export function fmtPhone(phone: string) {
  let p = phone.replace(/[() \-./]/g, ''), foreign = false
  if (p.startsWith('+1')) p = p.slice(2)
  else if (p.startsWith('1')) p = p.slice(1)
  else if (p.startsWith('+')) [p, foreign] = [p.slice(1), true]
  if (!/^\d{7,15}$/.test(p)) return null
  if (!foreign && (p[0] < '2' || p.length !== 10)) return null
  return foreign ? `+${p}` : `+1${p}`
}
