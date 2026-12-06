// POST /api/step/<step>/skip - "Skip for now": put that step at the end of the signed-in account's steps left, as PHP's skipStep does.
// With {drop: true} take it out instead, for the steps PHP lets a member leave undone (skipStepLonger). next null: no step is left.

const DROPPABLE = ['fund']

import { error, json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { requireUser } from '$lib/server/auth'
import { skipStep } from '$lib/server/acct-data'
import { STEPS } from '$lib/cg-defs'

export const POST: RequestHandler = async ({ request, cookies, url, params }) => {
  if (request.headers.get('origin') !== url.origin) throw error(403, 'Wrong origin.')
  if (!STEPS.includes(params.step)) throw error(404, 'No such step.')
  const user = await requireUser(cookies)
  if (!user.manage) throw error(403, 'You cannot change this account\'s settings.')
  const drop = (await request.json().catch(() => ({})))?.drop === true
  if (drop && !DROPPABLE.includes(params.step)) throw error(400, 'This step cannot be left undone.')
  try {
    return json({ next: (await skipStep(user.uid, params.step, drop)) ?? null })
  } catch (e) {
    console.error(`[api/step/${params.step}/skip]`, e)
    throw error(500, 'Could not skip. Try again.')
  }
}
