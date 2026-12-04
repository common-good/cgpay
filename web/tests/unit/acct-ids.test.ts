import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { n2a, a2n, uidRegion, mainQid, qidUid, cardQid, shortName, phoneDigits, nameBase, uniqueName, randomWord, R_REGION_MAX } from '../../src/lib/server/acct-ids'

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

describe('shortName keeps Unicode letters like PHP', () => {
  const { ranges, kept, changed, unassigned, pcre, icu } = fx.chars
  it(`gives shortName("0<char>b") as PHP does for every code point in planes 0 to 3 (PHP's PCRE ${pcre}, ICU ${icu})`, () => {
    const within = (rs: number[][], c: number) => rs.some(([a, b]) => c >= a && c <= b)
    const keep = (c: number) => within(kept, c)
    const bad: string[] = []
    for (const [a, b] of ranges) for (let c = a; c <= b; c++) {
      if (c >= 0xd800 && c <= 0xdfff || within(unassigned, c)) continue // PHP's tables do not know newer characters
      const ch = String.fromCodePoint(c)
      const mid = keep(c) ? (changed[c.toString(16)] !== undefined ? Buffer.from(changed[c.toString(16)], 'hex').toString() : ch) : ''
      const got = shortName('0' + ch + 'b')
      if (got !== '0' + mid + 'b') bad.push(`U+${c.toString(16)} want ${JSON.stringify(mid)} got ${JSON.stringify(got)}`)
    }
    expect(bad.slice(0, 20)).toEqual([])
  })
  it('gives what PHP gives for input with invalid UTF-8 (the bad bytes are dropped)', () => {
    for (const { hex, out } of fx.shortNameBytes) expect(shortName(Buffer.from(hex, 'hex').toString('utf8'))).toBe(out)
  })
  it('drops a lone surrogate', () => {
    expect(shortName('a\ud800b\u4e2d')).toBe('ab\u4e2d')
  })
  it('keeps the accent and lowercases it: an accented name stays accented', () => {
    expect(shortName('Jos\u00e9 Mu\u00f1oz')).toBe('jos\u00e9mu\u00f1oz')
    expect(shortName('Jose\u0301')).toBe('jos\u00e9')
  })
  it('lowercases a final sigma like PHP, without the final form', () => {
    expect(shortName('\u039f\u0394\u03a5\u03a3\u03a3')).toBe('\u03bf\u03b4\u03c5\u03c3\u03c3')
  })
})

describe('cardQid', () => {
  // Expected values from PHP's cg-qr.inc qid() on the same input
  const php: [string, string | null][] = [['K6VMDCB', 'NEWZPB'], ['K6VMDCA', 'NEWZPA'], ['H6VMDC1', 'NEWASM-B'], ['0101', 'AABAAB'], ['G6VMDC2', 'NEWASM'],
    ['L6VMDCB1', 'NEWZPB-B'], ['8101', null], ['Z1234567890', null], ['W1234567', null]]
  for (const [c, qid] of php) it(`${c} -> ${qid}`, () => expect(cardQid(c)).toBe(qid))
  it('takes the lowercase region nginx passes from the host name', () => expect(cardQid('K6vmDCB')).toBe('NEWZPB'))
  it('refuses what is not a compressed QID', () => {
    for (const c of ['', 'K6', 'K6VM-DCB', 'K6VMDC.', 'junk']) expect(cardQid(c)).toBeNull()
  })
})
