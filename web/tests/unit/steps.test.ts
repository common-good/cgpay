import { describe, it, expect, beforeEach, vi } from 'vitest'
import { stepNum } from '../../src/lib/cg-defs'
import type { Acct } from '../../src/lib/server/acct-data'
import type { StepDone } from '../../src/lib/server/php-step-done'

let me: Acct | null, php: StepDone | null
const asked: [number, string][] = []
vi.mock('$env/dynamic/public', () => ({ env: { PUBLIC_PHP_BASE_URL: 'https://cg.example/cgmembers' } }))
vi.mock('../../src/lib/server/acct-data', () => ({ getAcct: async () => me }))
vi.mock('../../src/lib/server/php-step-done', () => ({ phpStepDone: async (uid: number, step: string) => { asked.push([uid, step]); return php } }))
const { progress, setupLeft, stepsLeft } = await import('../../src/lib/server/steps')
const { goOn } = await import('../../src/lib/server/go-on')

const bits = (...ks: string[]) => ks.reduce((m, k) => m | 1n << BigInt(stepNum(k)), 0n)
const acct = (data: Acct['data'], ...done: string[]): Acct =>
  ({ uid: 5, flags: 0n, steps: bits(...done), risks: 0n, floor: 0, activated: 0, state: '', fullName: 'Dee Four', data })

describe('setup steps', () => {
  it('lists the steps left in order, without those already done, as PHP does', () => {
    expect(stepsLeft(acct({ task: 'person', stepsLeft: ['contact', 'preferences', 'donate'] }, 'preferences'))).toEqual(['contact', 'donate'])
  })

  it('skips the partner steps, which are gone, for an account begun as a partner signup', () => {
    expect(stepsLeft(acct({ task: 'partner', stepsLeft: ['fund', 'partnersteptwo', 'partnerend'] }))).toEqual(['fund'])
  })

  it('has no steps left without a task, or without a list', () => {
    expect(stepsLeft(acct({ stepsLeft: ['contact'] }))).toEqual([])
    expect(stepsLeft(acct({ task: 'person' }))).toEqual([])
    expect(setupLeft(acct({ task: '', stepsLeft: ['contact'] }))).toBeNull()
  })

  it('tells the dashboard how many steps are left and which is next', () => {
    expect(setupLeft(acct({ task: 'person', stepsLeft: ['donate', 'fund'] }))).toEqual({ left: 2, next: 'donate' })
  })

  it('counts a step\'s place from the task\'s steps done (not the signup pages) and the steps left', () => {
    const a = acct({ task: 'person', stepsLeft: ['contact', 'preferences', 'donate', 'fund'] }, 'signup', 'agree', 'verifyid')
    expect(progress(a, 'contact')).toEqual({ n: 2, of: 5 })
    expect(progress(a, 'fund')).toEqual({ n: 5, of: 5 })
  })

  it('gives no place for a step that is not left (a member changing a setting)', () => {
    expect(progress(acct({ task: 'person', stepsLeft: ['donate'] }), 'preferences')).toBeNull()
    expect(progress(acct({ task: '', stepsLeft: [] }), 'preferences')).toBeNull()
  })

})

describe('goOn', () => {
  const set: [string, string, object][] = []
  const cookies = { set: (k: string, v: string, o: object) => { set.push([k, v, o]) } } as never
  beforeEach(() => { set.length = 0; asked.length = 0; php = null })

  it('goes to the next step left, on this site or the member site, without asking PHP', async () => {
    me = acct({ task: 'person', stepsLeft: ['preferences', 'fund', 'donate'] }, 'preferences')
    expect(await goOn(5, 'preferences', cookies)).toBe('/settings/fund')
    me = acct({ task: 'person', stepsLeft: ['verifyemail'] })
    expect(await goOn(5, 'fund', cookies)).toBe('https://cg.example/cgmembers/settings/verifyemail')
    expect(asked).toEqual([])
  })

  it('after the last step lets PHP finish the task, then shows its message on the dashboard', async () => {
    me = acct({ task: 'person', stepsLeft: [] }, 'fund')
    php = { url: '', message: 'Success! Thank you for joining us!' }
    expect(await goOn(5, 'fund', cookies)).toBe('/')
    expect(asked).toEqual([[5, 'fund']])
    expect(set).toEqual([['cgpay-msg', 'info:Success! Thank you for joining us!', { path: '/', httpOnly: false, sameSite: 'lax', maxAge: 300 }]])
  })

  it('goes where PHP says when it still has a step left', async () => {
    me = acct({ task: 'person', stepsLeft: [] })
    php = { url: 'settings/verifyemail', message: 'Step completed!' }
    expect(await goOn(5, 'fund', cookies)).toBe('https://cg.example/cgmembers/settings/verifyemail')
    php = { url: 'settings/contact', message: '' }
    expect(await goOn(5, 'fund', cookies)).toBe('/settings/contact')
    expect(set).toEqual([])
  })

  it('falls back to PHP\'s step-done page when PHP cannot be reached, or the account cannot be read', async () => {
    me = acct({ task: 'person', stepsLeft: [] })
    expect(await goOn(5, 'fund', cookies)).toBe('https://cg.example/cgmembers/settings/step-done/fund')
    me = null
    expect(await goOn(5, 'fund', cookies)).toBe('https://cg.example/cgmembers/settings/step-done/fund')
  })

  it('outside setup (a settings page) goes to the dashboard, saying the information is saved', async () => {
    me = acct({ task: '', stepsLeft: [] })
    expect(await goOn(5, 'contact', cookies)).toBe('/')
    expect(set.map(([k, v]) => [k, v])).toEqual([['cgpay-msg', 'info:Your information has been saved.']])
    expect(asked).toEqual([])
  })
})
