import { error, isHttpError, redirect } from '@sveltejs/kit'
import type { LayoutServerLoad } from './$types'
import { adminOverview } from '$lib/server/php-admin'
import { phpUrl } from '$lib/utils'

// PHP decides who may see the dashboard. An admin it is not for goes on to PHP's admin pages, as before the dashboard.
export const load: LayoutServerLoad = async ({ parent, cookies }) => {
  const { user } = await parent()
  if (!user) throw redirect(302, '/login')
  if (!user.admin) throw error(403, 'Admin access required.')
  try {
    return { user, overview: await adminOverview(cookies) }
  } catch (e) {
    if (isHttpError(e, 401)) throw redirect(302, '/login')
    if (isHttpError(e, 403)) throw redirect(302, phpUrl('sadmin'))
    throw e
  }
}
