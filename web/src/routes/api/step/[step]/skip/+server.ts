// POST /api/step/<step>/skip - "Skip for now": put that step at the end of the signed-in account's steps left, as PHP's skipStep does.
// With {drop: true} take it out instead, for the steps PHP lets a member leave undone (skipStepLonger). next is the next step's page.
// The last step left can be neither skipped nor dropped, so the task always ends with a step done (see goOn).

import { error, json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { requireUser } from '$lib/server/auth'
import { AcctError, skipStep } from '$lib/server/acct-data'
import { STEPS } from '$lib/cg-defs'
import { stepHref } from '$lib/steps'

const DROPPABLE = ['fund']

export const POST: RequestHandler = async ({ request, cookies, url, params }) => {
  if (request.headers.get('origin') !== url.origin) throw error(403, 'Wrong origin.')
  if (!STEPS.includes(params.step)) throw error(404, 'No such step.')
  const user = await requireUser(cookies)
  if (!user.manage) throw error(403, 'You cannot change this account\'s settings.')
  const drop = (await request.json().catch(() => ({})))?.drop === true
  if (drop && !DROPPABLE.includes(params.step)) throw error(400, 'This step cannot be left undone.')
  try {
    const next = await skipStep(user.uid, params.step, drop)
    return json({ next: next ? stepHref(next) : '/' })
  } catch (e) {
    if (e instanceof AcctError) throw error(400, e.message)
    console.error(`[api/step/${params.step}/skip]`, e)
    throw error(500, 'Could not skip. Try again.')
  }
}
