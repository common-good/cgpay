import { error, json, type RequestHandler } from '@sveltejs/kit'
import { callAsMember } from '$lib/server/php-member'
import { isIntent, type PayResult } from '$lib/pay'

const MSGS: Record<string, string> = { forbidden: 'This account cannot do that here.', 'bad-session': 'Sign in again, please.' }

// Pay or charge another account from the Pay and Charge form; PHP checks and makes it as its own form does (see cgpayPay).
export const POST: RequestHandler = async ({ request, cookies }) => {
  const b = await request.json().catch(() => ({}))
  const uid = Number(b.uid), purpose = String(b.purpose ?? '').trim()
  if (!isIntent(b.intent) || !Number.isInteger(uid) || uid <= 0) throw error(400, 'Who?')
  if (!purpose) throw error(400, 'What is it for?')
  const tx = { intent: b.intent, uid, amount: String(b.amount ?? ''), purpose: purpose.slice(0, 255), isGift: b.isGift ? 1 : 0, isLoan: b.isLoan ? 1 : 0 }
  return json(await callAsMember<PayResult>(cookies, 'cgpay/pay', tx, MSGS))
}
