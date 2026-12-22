import { error, redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { getAcct } from '$lib/server/acct-data'
import { verifyEmailView } from '$lib/server/signup-steps'

export const load: PageServerLoad = async ({ parent }) => {
  const { user } = await parent()
  if (!user) throw redirect(302, '/login')
  if (!user.manage) throw error(403, 'You cannot change this account\'s settings.')
  const a = await getAcct(user.uid)
  if (!a) throw error(404, 'No such account.')
  const v = await verifyEmailView(a)
  if (!v.left) throw redirect(302, '/settings/contact')
  return v
}
