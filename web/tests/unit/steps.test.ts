import { describe, it, expect } from 'vitest'
import { stepNum } from '../../src/lib/cg-defs'
import { afterStep, progress, setupLeft, stepsLeft } from '../../src/lib/server/steps'
import type { Acct } from '../../src/lib/server/acct-data'

const bits = (...ks: string[]) => ks.reduce((m, k) => m | 1n << BigInt(stepNum(k)), 0n)
const acct = (data: Acct['data'], ...done: string[]): Acct =>
  ({ uid: 5, flags: 0n, steps: bits(...done), risks: 0n, floor: 0, activated: 0, state: '', fullName: 'Dee Four', data })

describe('setup steps', () => {
  it('lists the steps left in order, without those already done, as PHP does', () => {
    expect(stepsLeft(acct({ task: 'person', stepsLeft: ['contact', 'preferences', 'donate'] }, 'preferences'))).toEqual(['contact', 'donate'])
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
    const a = acct({ task: 'person', stepsLeft: ['contact', 'preferences', 'donate', 'fund'] }, 'signup', 'agree', 'verifyid', 'photo')
    expect(progress(a, 'contact')).toEqual({ n: 3, of: 6 })
    expect(progress(a, 'fund')).toEqual({ n: 6, of: 6 })
  })

  it('gives no place for a step that is not left (a member changing a setting)', () => {
    expect(progress(acct({ task: 'person', stepsLeft: ['donate'] }), 'preferences')).toBeNull()
    expect(progress(acct({ task: '', stepsLeft: [] }), 'preferences')).toBeNull()
  })

  it('carries on through PHP\'s step-done page', () => {
    expect(afterStep('preferences')).toBe('settings/step-done/preferences')
  })
})
