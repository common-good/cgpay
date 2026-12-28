import { error, redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { getAcct } from '$lib/server/acct-data'
import { eventView } from '$lib/server/event-edit'

export const load: PageServerLoad = async ({ parent, params }) => {
  const { user } = await parent()
  if (!user) throw redirect(302, '/login')
  const a = user.manage ? await getAcct(user.uid) : null, view = a && await eventView(a, user.agent, Number(params.eid ?? 0))
  if (view === undefined) throw error(404, 'There is no such event.')
  if (!view) throw error(403, 'You cannot edit events for this community.')
  return view
}
