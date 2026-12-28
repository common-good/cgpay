import { error, redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { getAcct } from '$lib/server/acct-data'
import { ballotView } from '$lib/server/ballots'
import { sharedVotes } from '$lib/server/proxies'

export const load: PageServerLoad = async ({ parent, params }) => {
  const { user } = await parent()
  if (!user) throw redirect(302, '/login')
  const a = user.manage ? await getAcct(user.uid) : null, v = a && /^\d{1,9}$/.test(params.qid) ? await ballotView(a, user.agent, Number(params.qid)) : null
  if (!v) throw error(404, 'There is no such question to vote on now.')
  return { ...v, shared: await sharedVotes(a!.uid, v.question.id) }
}
