import { error, json, type RequestHandler } from '@sveltejs/kit'
import { callAsMember } from '$lib/server/php-member'

// Ask for a transfer between the signed-in account and its bank, from the dashboard's Transfer sheet: amount positive from the bank, negative to it.
// PHP checks it as the Transfer Funds page does (see cgpayTransfer): {ok, message}.
export const POST: RequestHandler = async ({ request, cookies }) => {
  const amount = Number((await request.json().catch(() => ({}))).amount)
  if (!Number.isFinite(amount) || !amount) throw error(400, 'Type an amount.')
  return json(await callAsMember<{ ok: boolean, message: string }>(cookies, 'cgpay/transfer', { amount: Math.round(amount * 100) / 100 }, { 'bad-session': 'Sign in again, please.' }))
}
