// The setup chain: where to go once a step is saved, and the end of the task (through PHP).

import type { Cookies } from '@sveltejs/kit'
import { STEP_URL } from '../cg-defs'
import { stepHref } from '../steps'
import { phpUrl } from '../utils'
import { getAcct } from './acct-data'
import { phpStepDone } from './php-step-done'
import { stepsLeft } from './steps'

/**
 * Where to go once a step is saved: the next step left. After the last one, PHP finishes the task and activates the account
 * when it qualifies (phpStepDone), and the dashboard shows PHP's message once. If PHP cannot be reached, its step-done page
 * does the same in the browser. Not in setup (a settings page): the dashboard, with saved (by default that the information is saved).
 */
export async function goOn(uid: number, step: string, cookies: Cookies, saved = 'Your information has been saved.') {
  const a = await getAcct(uid).catch(e => void console.error('[steps] goOn', e))
  const left = a ? stepsLeft(a) : []
  if (left.length) return stepHref(left[0])
  if (a && !a.data.task) return say(cookies, saved)
  const r = a ? await phpStepDone(uid, step) : null
  if (!r) return phpUrl(`settings/step-done/${step}`)
  const k = r.url && Object.keys(STEP_URL).find(k => STEP_URL[k] === r.url)
  return k ? stepHref(k) : r.url ? phpUrl(r.url) : say(cookies, r.message)
}

// A message for the dashboard to show once (its takeMessage reads and clears the cookie), then the dashboard's address.
export function say(cookies: Cookies, text: string) {
  if (text) cookies.set('cgpay-msg', `info:${text}`, { path: '/', httpOnly: false, sameSite: 'lax', maxAge: 300 })
  return '/'
}
