import { error, json, type RequestHandler } from '@sveltejs/kit'
import { callAsMember } from '$lib/server/php-member'

// Cancel the signed-in account's transfers in one direction (way: in or out) that have not gone to the bank yet, from the Transfer sheet: {ok, canceled}.
export const POST: RequestHandler = async ({ request, cookies }) => {
  const way = (await request.json().catch(() => ({}))).way
  if (way !== 'in' && way !== 'out') throw error(400, 'Which way?')
  return json(await callAsMember<{ ok: boolean, canceled: number }>(cookies, 'cgpay/transfer-cancel', { way }, { 'bad-session': 'Sign in again, please.' }))
}
