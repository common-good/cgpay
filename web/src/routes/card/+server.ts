// GET /card - "Print your card": PHP's card PDF (forms/printcard.inc) for an active account, once the card has a photo to show.
// A member without a photo adds one first. A company's card shows the manager's own photo, which the manager adds from their own account.

import { redirect } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { currentUser } from '$lib/server/auth'
import { getAcct } from '$lib/server/acct-data'
import { hasPhoto } from '$lib/server/photo'
import { say } from '$lib/server/go-on'
import { hasBit } from '$lib/cg-defs'
import { phpUrl } from '$lib/utils'

export const GET: RequestHandler = async ({ cookies }) => {
  const user = await currentUser(cookies)
  if (!user) throw redirect(303, '/login')
  const a = await getAcct(user.uid), co = !!a && hasBit(a.flags, 'co')
  if (!a || !hasBit(a.flags, 'ok')) throw redirect(303, say(cookies, 'You can print your card once your account is active.'))
  if (!await hasPhoto(user.agent)) throw redirect(303, co
    ? say(cookies, 'The company card shows your own photo. Switch to your own account and add it there, then print the company card.')
    : '/settings/photo?then=card')
  throw redirect(303, phpUrl('print-rcard'))
}
