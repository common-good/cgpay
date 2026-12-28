import { error, redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { getAcct } from '$lib/server/acct-data'
import { resultsView } from '$lib/server/vote-count'

export const load: PageServerLoad = async ({ parent, params }) => {
  const { user } = await parent()
  if (!user) throw redirect(302, '/login')
  if (!user.manage) throw error(403, 'You cannot see this page for this account.')
  const a = await getAcct(user.uid), v = a && /^\d{1,9}$/.test(params.eid) ? await resultsView(a, Number(params.eid)) : null
  if (!v) throw error(404, 'There are no results of that vote to show.')
  return v
}
