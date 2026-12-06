import { describe, it, expect } from 'vitest'
import { handleQrAttribution, appendToken, cardQid } from '../../src/lib/server/qr-attribution'

const go = (path: string, ad?: string) => handleQrAttribution(new URL('https://pay.commongood.earth' + path), ad, '.members.commongood.earth')
const cookie = (path: string, ad?: string) => go(path, ad)?.get('Set-Cookie') ?? null

describe('ad codes', () => {
  it('takes cg4.us codes in upper case (what it sends today) and records them in lower case', () => {
    expect(go('/A=CGE2606')!.get('Location')).toBe('/welcome')
    expect(cookie('/A=CGE2606')).toContain('ad=a%3Acge2606;')
  })
  it('takes lower case too', () => expect(cookie('/a=cge2606-whycg')).toContain('ad=a%3Acge2606-whycg;'))
  it('records a company id in upper case and lands on /welcome', () => {
    expect(go('/q=xyz123')!.get('Location')).toBe('/welcome')
    expect(cookie('/q=xyz123')).toContain('ad=q%3AXYZ123;')
  })
  it('sends w= to the website', () => {
    expect(go('/W=CARD2606')!.get('Location')).toBe('https://commongood.earth')
    expect(cookie('/W=CARD2606')).toContain('ad=w%3Acard2606;')
  })
  it('adds to the sources already there', () => expect(cookie('/q=xyz', 'a:cge2606')).toContain('ad=a%3Acge2606%20q%3AXYZ;'))
  it('sets the cookie on the PHP host scope, HttpOnly, Secure, Lax, for a year', () => {
    const c = cookie('/a=x')!
    for (const part of ['Domain=.members.commongood.earth', 'Path=/', 'HttpOnly', 'Secure', 'SameSite=Lax', `Max-Age=${365 * 86400}`]) expect(c).toContain(part)
  })
  it('leaves every other path to the app', () => {
    for (const p of ['/', '/welcome', '/x=foo', '/a=', '/a=-x', '/a=' + 'x'.repeat(101), '/a=x/y', '/signup']) expect(go(p)).toBeNull()
  })
})

describe('card scans (c=)', () => {
  it('records the regular QID and lands on /welcome', () => {
    expect(go('/c=K6vmDCB')!.get('Location')).toBe('/welcome')
    expect(cookie('/c=K6vmDCB')).toContain('ad=c%3ANEWZPB;')
  })
  it('records nothing for what is not a card, but still lands on /welcome', () => {
    expect(go('/c=8101')!.get('Location')).toBe('/welcome')
    expect(cookie('/c=8101')).toBeNull()
  })
  // Expected values from PHP's cg-qr.inc qid() on the same input
  const php: [string, string | null][] = [['K6VMDCB', 'NEWZPB'], ['K6VMDCA', 'NEWZPA'], ['H6VMDC1', 'NEWASM-B'], ['0101', 'AABAAB'], ['G6VMDC2', 'NEWASM'],
    ['L6VMDCB1', 'NEWZPB-B'], ['8101', null], ['Z1234567890', null], ['W1234567', null]]
  for (const [c, qid] of php) it(`cardQid ${c} -> ${qid}`, () => expect(cardQid(c)).toBe(qid))
})

describe('appendToken', () => {
  it('appends in order', () => expect(appendToken('a:x', 'w:y')).toBe('a:x w:y'))
  it('does not grow on a repeat', () => expect(appendToken('a:x w:y', 'w:y')).toBe('a:x w:y'))
  it('moves an earlier repeat to the end', () => expect(appendToken('a:x w:y', 'a:x')).toBe('w:y a:x'))
  it('drops the oldest when the encoded value passes 2048 bytes', () => {
    const r = appendToken(Array.from({ length: 500 }, (_, i) => `a:token${i}`).join(' '), 'a:newest')
    expect(encodeURIComponent(r).length).toBeLessThanOrEqual(2048)
    expect(r.endsWith('a:newest')).toBe(true)
    expect(r.includes('a:token0 ')).toBe(false)
  })
})
