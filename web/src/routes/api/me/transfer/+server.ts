import { error, json, type RequestHandler } from '@sveltejs/kit'
import { callAsMember } from '$lib/server/php-member'

// Ask for a transfer between the signed-in account and its bank, from the dashboard's Transfer sheet: amount positive from the bank, negative to it;
// cat: the category, which a sponsored account chooses.
// PHP checks it as the Transfer Funds page does (see cgpayTransfer): {ok, message}.
export const POST: RequestHandler = async ({ request, cookies }) => {
  const b = await request.json().catch(() => ({})), amount = Number(b.amount), cat = Number(b.cat ?? 0)
  if (!Number.isFinite(amount) || !amount) throw error(400, 'Type an amount.')
  if (!Number.isInteger(cat) || cat < 0) throw error(400, 'Bad category')
  return json(await callAsMember<{ ok: boolean, message: string }>(cookies, 'cgpay/transfer', { amount: Math.round(amount * 100) / 100, cat }, { 'bad-session': 'Sign in again, please.' }))
}
