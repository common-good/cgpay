import { error, redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { getAcct } from '$lib/server/acct-data'
import { statementGiftOn } from '$lib/server/gift'
import { prefsView, STATEMENT_COST } from '$lib/server/prefs'
import { progress } from '$lib/server/steps'
import { CGF_LEGALNAME, CGF_POSTALADDR } from '$lib/cg-defs'

export const load: PageServerLoad = async ({ parent }) => {
  const { user } = await parent()
  if (!user) throw redirect(302, '/login')
  if (!user.manage) throw error(403, 'You cannot change this account\'s settings.')
  const a = await getAcct(user.uid)
  if (!a) throw error(404, 'No such account.')
  return { ...prefsView(a), donates: await statementGiftOn(a.uid), progress: progress(a, 'preferences'), cost: STATEMENT_COST, regName: CGF_LEGALNAME, regAddr: CGF_POSTALADDR }
}
