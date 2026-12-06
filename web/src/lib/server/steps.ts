// Where an account stands in its setup task. stepsLeft matches PHP's Acct::stepsLeft().

import type { Cookies } from '@sveltejs/kit'
import { STEPS, STEP_URL, stepNum, taskSteps } from '../cg-defs'
import { stepHref } from '../steps'
import { phpUrl } from '../utils'
import { getAcct, type Acct } from './acct-data'
import { phpStepDone } from './php-step-done'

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

/**
 * Where to go once a step is saved: the next step left. After the last one, PHP finishes the task and activates the account
 * when it qualifies (phpStepDone), and the dashboard shows PHP's message once. If PHP cannot be reached, its step-done page
 * does the same in the browser. Not in setup (a settings page): the dashboard, saying the information is saved.
 */
export async function goOn(uid: number, step: string, cookies: Cookies) {
  const a = await getAcct(uid).catch(e => void console.error('[steps] goOn', e))
  const left = a ? stepsLeft(a) : []
  if (left.length) return stepHref(left[0])
  if (a && !a.data.task) return say(cookies, 'Your information has been saved.')
  const r = a ? await phpStepDone(uid, step) : null
  if (!r) return phpUrl(`settings/step-done/${step}`)
  const k = r.url && Object.keys(STEP_URL).find(k => STEP_URL[k] === r.url)
  return k ? stepHref(k) : r.url ? phpUrl(r.url) : say(cookies, r.message)
}

// A message for the dashboard to show once (its takeMessage reads and clears the cookie), then the dashboard's address.
function say(cookies: Cookies, text: string) {
  if (text) cookies.set('cgpay-msg', `info:${text}`, { path: '/', httpOnly: false, sameSite: 'lax', maxAge: 300 })
  return '/'
}
