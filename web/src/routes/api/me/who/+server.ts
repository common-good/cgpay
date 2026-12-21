import { error, json, type RequestHandler } from '@sveltejs/kit'
import { callAsMember } from '$lib/server/php-member'
import { isIntent, type WhoResult } from '$lib/pay'

// Find the account the member means to pay or charge, as PHP's form finds it (see cgpayWho): {intent, q} or {intent, q, list: 1} for the
// suggestions while typing, or {intent, uid} for one picked from them.
export const POST: RequestHandler = async ({ request, cookies }) => {
  const b = await request.json().catch(() => ({}))
  const q = String(b.q ?? '').slice(0, 100), uid = Number(b.uid) || 0, list = b.list ? 1 : 0
  if (!isIntent(b.intent) || (!q.trim() && !uid)) throw error(400, 'Who?')
  return json(await callAsMember<WhoResult>(cookies, 'cgpay/who', { intent: b.intent, q, list, uid }, { 'bad-session': 'Sign in again, please.' }))
}
