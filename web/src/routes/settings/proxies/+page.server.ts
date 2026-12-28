import { error, redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { getAcct } from '$lib/server/acct-data'
import { proxiesView } from '$lib/server/proxies'
import { hasBit } from '$lib/cg-defs'

export const load: PageServerLoad = async ({ parent }) => {
  const { user } = await parent()
  if (!user) throw redirect(302, '/login?to=/settings/proxies') // the way in from an emailed link
  if (!user.manage) throw error(403, 'You cannot change this account\'s settings.')
  const a = await getAcct(user.uid)
  if (!a) throw error(404, 'No such account.')
  if (hasBit(a.flags, 'co')) throw error(403, 'That page is for individual accounts only.')
  return await proxiesView(a, user.agent)
}
