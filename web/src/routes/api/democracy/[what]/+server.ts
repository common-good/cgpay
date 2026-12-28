// POST /api/democracy/ballot - a member votes on one question of the open vote.
// POST /api/democracy/share {share: true or false} - a member lets the people they represent see their votes, or not.
// POST /api/democracy/event, question or remove-question - a community's administrator saves an event or a question, or removes a question.
// next is where to go then, or null to stay.

import { error, json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { requireUser } from '$lib/server/auth'
import { getAcct, type Acct } from '$lib/server/acct-data'
import { rateLimit } from '$lib/server/rate-limit'
import { saveSharing } from '$lib/server/proxies'
import { StepError } from '$lib/server/steps'
import { saveBallot } from '$lib/server/ballots'
import { removeQuestion, saveEvent, saveQuestion } from '$lib/server/event-edit'

type Body = Record<string, unknown>
const HOME = '/community/democracy', eventPage = (id: unknown) => `${HOME}/event/${Number(id)}`

const BALLOTS = 60 // a member's votes per minute, at most

const SAVE: Record<string, (a: Acct, agent: number, b: Body) => Promise<string | null>> = {
  share: async (a, agent, b) => { await saveSharing(a, agent, b); return null },
  ballot: async (a, agent, b) => { const next = await saveBallot(a, agent, b); return `${HOME}/vote${next ? `/${next}` : '?done=1'}` },
  event: async (a, agent, b) => { const id = await saveEvent(a, agent, b); return !b.id && b.type === 'V' ? eventPage(id) : HOME }, // a new vote needs questions next
  question: async (a, agent, b) => { await saveQuestion(a, agent, b); return eventPage(b.event) },
  'remove-question': async (a, agent, b) => { await removeQuestion(a, agent, b); return eventPage(b.event) }
}

export const POST: RequestHandler = async ({ request, cookies, url, params }) => {
  if (request.headers.get('origin') !== url.origin) throw error(403, 'Wrong origin.')
  if (!Object.hasOwn(SAVE, params.what)) throw error(404, 'No such action.')
  const user = await requireUser(cookies)
  if (!user.manage) throw error(403, 'You cannot do that for this account.')
  if (params.what === 'ballot' && !rateLimit(`ballot:${user.agent}`, Date.now(), BALLOTS).ok) throw error(429, 'That is a lot of votes at once. Wait a while, then try again.')
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw error(400, 'Invalid JSON body')
  const a = await getAcct(user.uid)
  if (!a) throw error(404, 'No such account.')
  try {
    return json({ next: await SAVE[params.what](a, user.agent, body) })
  } catch (e) {
    if (e instanceof StepError) throw error(400, e.message)
    console.error(`[api/democracy/${params.what}]`, e)
    throw error(500, 'Could not save. Try again.')
  }
}
