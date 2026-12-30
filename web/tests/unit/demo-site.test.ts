import { describe, it, expect } from 'vitest'
import { isDemoSite, keepsEmail } from '../../src/lib/demo'

describe('isDemoSite', () => {
  it('is true only for the demo env\'s PHP host', () => {
    expect(isDemoSite('https://demo.commongood.earth/')).toBe(true)
    expect(isDemoSite('https://test.commongood.earth')).toBe(false)
    expect(isDemoSite('https://commongood.earth')).toBe(false)
    expect(isDemoSite('http://localhost/cg/cgmembers')).toBe(false)
    expect(isDemoSite('')).toBe(false)
  })
})

describe('keepsEmail', () => {
  it('is true only for test, dev and a developer\'s own machine', () => {
    for (const u of ['https://test.commongood.earth', 'https://dev.commongood.earth/', 'http://localhost/cg/cgmembers']) expect(keepsEmail(u)).toBe(true)
    for (const e of ['members', 'main', 'beta', 'staging', 'demo', 'standby', 'new']) expect(keepsEmail(`https://${e}.commongood.earth`)).toBe(false)
    for (const u of ['https://commongood.earth', 'https://test-members.example.org', '']) expect(keepsEmail(u)).toBe(false)
  })
})
