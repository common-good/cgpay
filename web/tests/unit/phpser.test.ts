import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { serialize, serializeBytes, unserialize, PhpFloat, type PhpVal } from '../../src/lib/server/phpser'

// Fixtures: PHP's own serialize() output (tests/fixtures/php/gen-phpser.php).
type Case = { name: string; ser: string; value: PhpVal; float?: boolean; special?: string; bigint?: string; oneWay?: boolean }
const cases: Case[] = JSON.parse(readFileSync(new URL('../fixtures/php/phpser.json', import.meta.url), 'utf8')).cases

const intLike = (n: number) => Number.isSafeInteger(n) || Object.is(n, -0)
const want = (c: Case): PhpVal => (c.float && intLike(c.value as number) ? new PhpFloat(c.value as number) : c.special ? { NAN: NaN, INF: Infinity, '-INF': -Infinity }[c.special]! : c.bigint ? BigInt(c.bigint) : c.value)
const mine = (c: Case): PhpVal => (c.float ? new PhpFloat(c.value as number) : want(c))

describe('phpser against PHP output', () => {
  for (const c of cases) {
    it(`reads ${c.name}`, () => {
      expect(unserialize(c.ser)).toEqual(want(c))
      expect(unserialize(Buffer.from(c.ser, 'utf8'))).toEqual(want(c))
    })
    if (!c.oneWay) it(`writes ${c.name}`, () => {
      const v = mine(c)
      expect(serialize(v)).toBe(c.ser)
      expect(serialize(unserialize(c.ser))).toBe(c.ser)
    })
  }
})

describe('serialize', () => {
  it('counts string length in bytes, not characters', () => {
    expect(serialize('\u00e9')).toBe('s:2:"\u00e9";')
    expect(serialize('\u{1F600}')).toBe('s:4:"\u{1F600}";')
  })
  it('writes int-like object keys as ints and others as strings', () => {
    expect(serialize({ 5: 'a', x: 'b', '007': 'c' })).toBe('a:3:{i:5;s:1:"a";s:1:"x";s:1:"b";s:3:"007";s:1:"c";}')
  })
  it('writes an unsafe integer-valued number as a float', () => {
    expect(serialize(2 ** 60)).toBe('d:1.152921504606847E+18;')
  })
  it('rejects values PHP cannot hold', () => {
    expect(() => serialize(undefined)).toThrow()
    expect(() => serialize((() => 1) as unknown as PhpVal)).toThrow()
  })
  it('rejects absurd nesting', () => {
    let v: PhpVal = 1
    for (let i = 0; i < 100; i++) v = [v]
    expect(() => serialize(v)).toThrow(/deep/)
  })
})

describe('unserialize rejects bad input', () => {
  for (const [what, s] of [
    ['empty', ''],
    ['string shorter than its length', 's:5:"abc";'],
    ['string longer than its length', 's:2:"abc";'],
    ['missing semicolon', 'i:5'],
    ['trailing data', 'i:5;i:6;'],
    ['array short of elements', 'a:2:{i:0;i:1;}'],
    ['array count huge, no data', 'a:99999999:{}'],
    ['unknown type', 'x:1;'],
    ['object', 'O:8:"stdClass":0:{}'],
    ['reference', 'a:2:{i:0;i:1;i:1;R:2;}'],
    ['bad bool', 'b:2;'],
    ['bad int', 'i:5x;'],
    ['bad float', 'd:abc;'],
    ['bad array key type', 'a:1:{b:1;i:1;}'],
    ['bad length', 's:-1:"";'],
  ] as const) it(what, () => expect(() => unserialize(s)).toThrow(/unserialize/))
  it('rejects absurd nesting', () => {
    expect(() => unserialize('a:1:{i:0;'.repeat(100) + 'i:1;' + '}'.repeat(100))).toThrow(/deep/)
  })
})

describe('unserialize details', () => {
  it('keeps a "__proto__" key as plain data', () => {
    const o = unserialize('a:2:{s:9:"__proto__";s:1:"p";s:1:"x";i:1;}') as { [k: string]: PhpVal }
    expect(Object.keys(o)).toEqual(['__proto__', 'x'])
    expect(Object.getPrototypeOf(o)).toBe(Object.prototype)
    expect(({} as { polluted?: unknown }).polluted).toBeUndefined()
  })
  it('reads a string that is not valid UTF-8 as its bytes, and writes them back', () => {
    const ser = Buffer.from([0x61, 0x3a, 0x31, 0x3a, 0x7b, 0x69, 0x3a, 0x30, 0x3b, 0x73, 0x3a, 0x32, 0x3a, 0x22, 0xff, 0xc3, 0x22, 0x3b, 0x7d]) // a:1:{i:0;s:2:"\xff\xc3";}
    const v = unserialize(ser) as PhpVal[]
    expect(v[0]).toEqual(Buffer.from([0xff, 0xc3]))
    expect(serializeBytes(v)).toEqual(ser)
    expect(serializeBytes(['\u00e9', Buffer.from([0])])).toEqual(Buffer.from('a:2:{i:0;s:2:"\u00e9";i:1;s:1:"\0";}', 'utf8'))
  })
})
