import { error, json, type RequestHandler } from '@sveltejs/kit'
import { callAsMember } from '$lib/server/php-member'
import { isIntent, type PayResult } from '$lib/pay'

const PERIODS = ['day', 'week', 'month', 'year']
const date = (v: unknown) => !v ? '' : /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : null // yyyy-mm-dd, '' for none, null for bad

const MSGS: Record<string, string> = { forbidden: 'This account cannot do that here.', 'bad-session': 'Sign in again, please.' }

// Pay or charge another account from the Pay and Charge form, now, later (start) or repeating (every periods periods until end), with a category (cat) if the account needs one; PHP checks and makes it as its own form does (see cgpayPay).
export const POST: RequestHandler = async ({ request, cookies }) => {
  const b = await request.json().catch(() => ({}))
  const uid = Number(b.uid), purpose = String(b.purpose ?? '').trim()
  if (!isIntent(b.intent) || !Number.isInteger(uid) || uid <= 0) throw error(400, 'Who?')
  if (!purpose) throw error(400, 'What is it for?')
  const [start, end, periods, period] = [date(b.start), date(b.end), Number(b.periods ?? 0), String(b.period ?? '')]
  if (start === null || end === null) throw error(400, 'Bad date')
  if (!Number.isInteger(periods) || periods < 0 || (periods && !PERIODS.includes(period))) throw error(400, 'Bad repeat')
  const cat = Number(b.cat ?? 0)
  if (!Number.isInteger(cat) || cat < 0) throw error(400, 'Bad category')
  const tx = { cat, intent: b.intent, uid, amount: String(b.amount ?? ''), purpose: purpose.slice(0, 255), isGift: b.isGift ? 1 : 0, isLoan: b.isLoan ? 1 : 0, start, end, periods, period: periods ? period : '' }
  return json(await callAsMember<PayResult>(cookies, 'cgpay/pay', tx, MSGS))
}
