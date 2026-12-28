import { error, redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { getAcct } from '$lib/server/acct-data'
import { questionView } from '$lib/server/event-edit'

export const load: PageServerLoad = async ({ parent, params }) => {
  const { user } = await parent()
  if (!user) throw redirect(302, '/login')
  const a = user.manage ? await getAcct(user.uid) : null, view = a && await questionView(a, user.agent, Number(params.eid), Number(params.qid ?? 0))
  if (view === undefined) throw error(404, 'There is no such question.')
  if (!view) throw error(403, 'You cannot edit events for this community.')
  return view
}
