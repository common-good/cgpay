import { env } from '$env/dynamic/private'
import type { PageServerLoad } from './$types'
import { getAcct } from '$lib/server/acct-data'
import { setupLeft } from '$lib/server/steps'

export const load: PageServerLoad = async ({ parent }) => {
  const { user } = await parent()
  const a = user?.manage ? await getAcct(user.uid).catch(e => void console.error('[dashboard] setup steps', e)) : undefined
  return { cgpayPwaUrl: env.CGPAY_PWA_URL ?? '', setup: a ? setupLeft(a) : null }
}
