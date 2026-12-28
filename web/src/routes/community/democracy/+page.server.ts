import { error, redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { getAcct } from '$lib/server/acct-data'
import { eventsView } from '$lib/server/democracy'

export const load: PageServerLoad = async ({ parent }) => {
  const { user } = await parent()
  if (!user) throw redirect(302, '/login')
  if (!user.manage) throw error(403, 'You cannot see this page for this account.')
  const a = await getAcct(user.uid)
  if (!a) throw error(404, 'No such account.')
  return await eventsView(a, user.agent)
}
