// POST /api/step/<step> - save a setup step of the signed-in account (the body holds that step's fields; see SAVE) and
// mark it done. The reply says where to carry on: PHP's step-done page, which goes to the next step or finishes the task.

import { error, json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { requireUser } from '$lib/server/auth'
import { PREF_KEYS, savePrefs } from '$lib/server/prefs'
import { StepError, afterStep } from '$lib/server/steps'

type Body = Record<string, unknown>
const bools = (b: Body, ks: readonly string[]) => Object.fromEntries(ks.filter(k => typeof b[k] === 'boolean').map(k => [k, b[k] as boolean]))

const SAVE: Record<string, (uid: number, by: number, b: Body) => Promise<void>> = {
  preferences: (uid, by, b) => savePrefs(uid, by, bools(b, PREF_KEYS))
}

export const POST: RequestHandler = async ({ request, cookies, url, params }) => {
  if (request.headers.get('origin') !== url.origin) throw error(403, 'Wrong origin.')
  const step = params.step
  if (!Object.hasOwn(SAVE, step)) throw error(404, 'No such step.')
  const user = await requireUser(cookies)
  if (!user.manage) throw error(403, 'You cannot change this account\'s settings.')

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw error(400, 'Invalid JSON body')
  try {
    await SAVE[step](user.uid, user.agent, body)
  } catch (e) {
    if (e instanceof StepError) throw error(400, e.message)
    console.error(`[api/step/${step}]`, e)
    throw error(500, 'Could not save. Try again.')
  }
  return json({ next: afterStep(step) })
}
