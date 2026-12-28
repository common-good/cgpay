import { error, redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { getAcct } from '$lib/server/acct-data'
import { sharedVotes } from '$lib/server/proxies'
import { ballotsView } from '$lib/server/vote-count'

export const load: PageServerLoad = async ({ parent, params }) => {
  const { user } = await parent()
  if (!user) throw redirect(302, '/login')
  if (!user.manage) throw error(403, 'You cannot see this page for this account.')
  const ids = [params.eid, params.qid], a = await getAcct(user.uid), v = a && ids.every(s => /^\d{1,9}$/.test(s)) ? await ballotsView(a, Number(ids[0]), Number(ids[1])) : null
  if (!v) throw error(404, 'There are no ballots of that vote to show.')
  return { ...v, shared: await sharedVotes(a!.uid, v.question.id) }
}
