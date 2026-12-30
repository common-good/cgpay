// The Stripe check of the identity step, for the signed-in member (see stripe-identity.ts):
// POST /api/identity/start {legalName, dob} saves them and returns what Stripe's screen needs ({secret, key});
// POST /api/identity/check, once the screen has closed, returns how the check stands (CheckAnswer), with next when done.

import { error, json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { requireUser } from '$lib/server/auth'
import { getAcct } from '$lib/server/acct-data'
import { checkVerify, startVerify, verifyInput } from '$lib/server/verifyid'
import { StepError } from '$lib/server/steps'
import { goOn } from '$lib/server/go-on'

export const POST: RequestHandler = async ({ request, cookies, url, params }) => {
  if (request.headers.get('origin') !== url.origin) throw error(403, 'Wrong origin.')
  if (!['start', 'check'].includes(params.op)) throw error(404, 'No such operation.')
  const user = await requireUser(cookies)
  if (!user.manage) throw error(403, 'You cannot change this account\'s settings.')
  const body = await request.json().catch(() => ({}))
  const a = await getAcct(user.uid)
  if (!a) throw error(404, 'No such account.')
  try {
    if (params.op === 'start') return json(await startVerify(a, user.agent, verifyInput(body && typeof body === 'object' ? body : {})))
    const r = await checkVerify(a)
    return json(r.done ? { ...r, next: await goOn(user.uid, 'verifyid', cookies) } : r)
  } catch (e) {
    if (e instanceof StepError) throw error(400, e.message)
    console.error(`[api/identity/${params.op}]`, e)
    throw error(500, 'Could not reach the identity service. Try again.')
  }
}
