import { json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { requireUser } from '$lib/server/auth'
import { callAsMember } from '$lib/server/php-member'
import { dashInfo } from '$lib/server/dash-info'
import type { BankInfo } from '$lib/info'

// The signed-in account's dashboard data (see dashInfo). The bank info comes from PHP; the dashboard works without it (Transfer then goes to PHP's page).
export const GET: RequestHandler = async ({ cookies, url }) => {
  const me = await requireUser(cookies)
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') ?? 20)))
  const bank = await callAsMember<BankInfo>(cookies, 'cgpay/bank-info').catch(() => undefined)
  return json(await dashInfo(me.uid, bank, limit))
}
