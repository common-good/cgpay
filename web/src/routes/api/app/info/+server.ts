import { json, type RequestHandler } from '@sveltejs/kit'
import { appCall } from '$lib/server/app-api'
import { dashInfo } from '$lib/server/dash-info'
import type { BankInfo } from '$lib/info'

// The store app's dashboard data for the account it acts for ({token, actorId}): what the web app's /api/me/info gives, with every transaction of the past week (at least 20),
// which the app keeps for when it is offline, and the website's menu. PHP checks the token and names the account (with its bank info and menu, see cgpayBankInfo).
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
  const { status, data } = await appCall('bank-info', request, getClientAddress(), ['token', 'actorId'])
  const headers = { 'Cache-Control': 'no-store' }
  if (status !== 200) return json(data, { status, headers })
  const { uid, menu, ...bank } = data as BankInfo & { uid: number, menu?: string[] }
  return json({ ...await dashInfo(uid, bank, 20, true), menu }, { headers })
}
