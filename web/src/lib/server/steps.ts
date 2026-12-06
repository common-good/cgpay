// Where an account stands in its setup task: the steps left (as PHP's Acct::stepsLeft() finds them), how far along
// the member is, and where to go once a step is saved.

import { STEPS, stepNum, taskSteps } from '../cg-defs'
import type { Acct } from './acct-data'

/** A message for the member: what to fix before the step can be saved. */
export class StepError extends Error {}

const SIGNUP_PAGES = ['signup', 'agree'] // steps done on the signup pages, before the step pages begin
const done = (a: Acct, k: string) => STEPS.includes(k) && (a.steps >> BigInt(stepNum(k)) & 1n) === 1n

/** The steps left in the account's current task, in order, without those already done (none when there is no task). */
export function stepsLeft(a: Acct) {
  const left = a.data.task && Array.isArray(a.data.stepsLeft) ? a.data.stepsLeft : []
  return left.filter((k): k is string => typeof k === 'string' && !done(a, k))
}

/** Step n of `of` for a step the member has yet to do (the signup pages not counted); null for any other step. */
export function progress(a: Acct, step: string) {
  const left = stepsLeft(a).filter(k => !SIGNUP_PAGES.includes(k)), i = left.indexOf(step)
  if (i < 0) return null
  const gone = taskSteps(String(a.data.task)).filter(k => !SIGNUP_PAGES.includes(k) && !left.includes(k) && done(a, k)).length
  return { n: gone + i + 1, of: gone + left.length }
}

/** For the dashboard: how many steps are left and which is next; null when the account has none. */
export function setupLeft(a: Acct) {
  const left = stepsLeft(a)
  return left.length ? { left: left.length, next: left[0] } : null
}

/** Where to go once a step is saved: PHP's page that goes to the next step, or finishes the task and activates. */
export const afterStep = (step: string) => `settings/step-done/${step}`
