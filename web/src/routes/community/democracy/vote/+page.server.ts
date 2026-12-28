import { error, redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { getAcct } from '$lib/server/acct-data'
import { voteView } from '$lib/server/ballots'

export const load: PageServerLoad = async ({ parent, url }) => {
  const { user } = await parent()
  if (!user) throw redirect(302, '/login?to=/community/democracy/vote') // the way in from an emailed link
  if (!user.manage) throw error(403, 'You cannot see this page for this account.')
  const a = await getAcct(user.uid)
  if (!a) throw error(404, 'No such account.')
  return { ...await voteView(a, user.agent), done: url.searchParams.has('done') }
}
