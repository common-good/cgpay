import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { n2a, a2n, uidRegion, mainQid, qidUid, shortName, phoneDigits, nameBase, uniqueName, asciiOnly, randomWord, R_REGION_MAX } from '../../src/lib/server/acct-ids'

// Fixtures: results of cgmembers' own PHP functions (tests/fixtures/php/gen-acct-ids.php).
const fx = JSON.parse(readFileSync(new URL('../fixtures/php/acct-ids.json', import.meta.url), 'utf8'))

describe('n2a and a2n against PHP', () => {
  for (const c of fx.n2a) it(`n2a(${c.n}, ${c.len}, ${c.base}) = ${c.out}`, () => expect(n2a(c.n, c.len, c.base)).toBe(c.out))
  for (const c of fx.a2n) it(`a2n("${c.s}", ${c.base}) = ${c.out}`, () => expect(a2n(c.s, c.base)).toBe(c.out))
  it('refuses what PHP only garbles', () => {
    expect(() => n2a(-1, 3)).toThrow()
    expect(() => n2a(1.5, 3)).toThrow()
    expect(() => n2a(1, 3, 62)).toThrow()
  })
  it('a2n undoes n2a', () => {
    for (const n of [0, 1, 25, 26, 675, 17575, 17576, 123456789]) expect(a2n(n2a(n, -3))).toBe(n)
    for (const n of [0, 34, 35, 1224, 999999]) expect(a2n(n2a(n, -2, 35), 35)).toBe(n)
  })
})

describe('uidRegion and mainQid against PHP', () => {
  for (const c of fx.region) it(`uidRegion(${c.uid}) = ${c.out}`, () => expect(uidRegion(c.uid)).toBe(c.out))
  for (const c of fx.mainQid) it(`mainQid(${c.uid}) = ${c.qid}`, () => expect(mainQid(c.uid)).toBe(c.qid))
  it('qidUid undoes mainQid (for tails PHP itself can parse: 6-letter QIDs; longer ones are ambiguous in PHP too)', () => {
    for (const c of fx.mainQid.filter((c: { qid: string }) => c.qid.replace('!', '').length <= 6)) expect(qidUid(c.qid)).toBe(c.uid)
  })
  it('knows the test accounts', () => {
    expect(mainQid(1 + R_REGION_MAX * a2n('NEW') + a2n('ZPA'))).toBe('NEWZPA')
    expect(qidUid('NEWZPB')).toBe(1 + R_REGION_MAX * a2n('NEW') + a2n('ZPB'))
  })
})

describe('shortName and friends against PHP', () => {
  for (const c of fx.shortName) it(`shortName(${JSON.stringify(c.in)}, ${JSON.stringify(c.filler)})`, () => expect(shortName(c.in, c.filler, () => 'rnd')).toBe(c.out))
  for (const c of fx.phone) it(`phoneDigits(${JSON.stringify(c.in)})`, () => expect(phoneDigits(c.in)).toBe(c.out))
  for (const c of fx.uniqueName) it(`uniqueName(${JSON.stringify(c.fullName)}, ${JSON.stringify(c.info)}) with ${c.taken.length} taken`, async () => {
    expect(await uniqueName(c.fullName, c.info, async n => c.taken.includes(n), c.now)).toBe(c.out)
  })
  it('makes a random lowercase name when nothing usable is left', () => {
    expect(shortName('!!!')).toMatch(/^[a-z0-9]{8}$/)
    expect(randomWord(12)).toMatch(/^[A-Za-z0-9]{12}$/)
  })
})

describe('asciiOnly against PHP iconv in the C locale', () => {
  const { diff, locale } = fx.translit
  it(`gives shortName("a<char>b") as PHP does over ${fx.translit.ranges.length} Unicode ranges (U+00A0 up to U+FFEF, PHP locale ${locale})`, () => {
    const bad: string[] = []
    for (const [a, b] of fx.translit.ranges) for (let c = a; c <= b; c++) {
      const want = diff[c.toString(16)] ?? 'ab'
      const got = shortName('a' + String.fromCodePoint(c) + 'b')
      if (got !== want) bad.push(`U+${c.toString(16)} want ${want} got ${got}`)
    }
    expect(bad).toEqual([])
  })
  it('replaces a lone surrogate and an unknown letter with ?', () => {
    expect(asciiOnly('a\ud800b\u4e2d')).toBe('a?b?')
  })
})
