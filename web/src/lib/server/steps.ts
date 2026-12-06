// Where an account stands in its setup task. stepsLeft matches PHP's Acct::stepsLeft().

import { STEPS, stepNum, taskSteps } from '../cg-defs'
import type { Acct } from './acct-data'

export class StepError extends Error {}

const SIGNUP_PAGES = ['signup', 'agree'] // steps done on the signup pages, before the step pages begin
const done = (a: Acct, k: string) => STEPS.includes(k) && (a.steps >> BigInt(stepNum(k)) & 1n) === 1n

export function stepsLeft(a: Acct) {
  const left = a.data.task && Array.isArray(a.data.stepsLeft) ? a.data.stepsLeft : []
  return left.filter((k): k is string => typeof k === 'string' && !done(a, k))
}

// null for a step not left to do: the page is then a settings page, not a setup step
export function progress(a: Acct, step: string) {
  const left = stepsLeft(a).filter(k => !SIGNUP_PAGES.includes(k)), i = left.indexOf(step)
  if (i < 0) return null
  const gone = taskSteps(String(a.data.task)).filter(k => !SIGNUP_PAGES.includes(k) && !left.includes(k) && done(a, k)).length
  return { n: gone + i + 1, of: gone + left.length }
}

export function setupLeft(a: Acct) {
  const left = stepsLeft(a)
  return left.length ? { left: left.length, next: left[0] } : null
}

// Only PHP's step-done page finishes the task and activates the account, until that moves to node.
export const afterStep = (step: string) => `settings/step-done/${step}`
