import { env } from '$env/dynamic/private'
import type { PageServerLoad } from './$types'
import { getAcct } from '$lib/server/acct-data'
import { setupLeft } from '$lib/server/steps'
import { hasPhoto } from '$lib/server/photo'
import { hasBit } from '$lib/cg-defs'

export const load: PageServerLoad = async ({ parent }) => {
  const { user } = await parent()
  const a = user?.manage ? await getAcct(user.uid).catch(e => void console.error('[dashboard] setup steps', e)) : undefined
  const setup = a ? setupLeft(a) : null
  const active = !!a && hasBit(a.flags, 'ok')
  const askPhoto = active && !setup && !hasBit(a!.flags, 'co') && !await hasPhoto(a!.uid).catch(() => true) // an active member needs a photo for a card or QR code
  return { cgpayPwaUrl: env.CGPAY_PWA_URL ?? '', setup, askPhoto, card: active && !setup }
}
