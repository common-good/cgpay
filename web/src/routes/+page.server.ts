import { env } from '$env/dynamic/private'
import type { PageServerLoad } from './$types'
import { getAcct } from '$lib/server/acct-data'
import { setupLeft, stepIsDone } from '$lib/server/steps'
import { hasPhoto } from '$lib/server/photo'
import { askSharing } from '$lib/server/proxies'
import { hasBit } from '$lib/cg-defs'

export const load: PageServerLoad = async ({ parent }) => {
  const { user } = await parent()
  const a = user?.manage ? await getAcct(user.uid).catch(e => void console.error('[dashboard] setup steps', e)) : undefined
  const setup = a ? setupLeft(a) : null
  const active = !!a && hasBit(a.flags, 'ok')
  const ready = active && !setup, co = ready && hasBit(a!.flags, 'co')
  const noPhoto = ready && !await hasPhoto(a!.uid).catch(() => true), left = (k: string) => co && !stepIsDone(a!, k)
  const ask = left('crumbs') ? 'crumbs' : noPhoto ? co ? 'logo' : 'photo' : left('backing') ? 'backing' : undefined // asked for after activation, one at a time
  return { cgpayPwaUrl: env.CGPAY_PWA_URL ?? '', setup, ask, askSharing: !!a && askSharing(a, user!.agent), card: ready }
}
