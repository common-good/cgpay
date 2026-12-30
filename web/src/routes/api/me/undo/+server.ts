import { error, json, type RequestHandler } from '@sveltejs/kit'
import { callAsMember } from '$lib/server/php-member'
import type { UndoResult } from '$lib/info'

const MSGS: Record<string, string> = {
  'no-tx': 'That transaction is not one of yours.',
  bank: 'A bank transfer can be canceled while it waits, but not undone.',
  'bad-session': 'Sign in again, please.'
}

// Undo one of the signed-in account's transactions, from the dashboard's undo icon. PHP decides what undoing it does (see cgpayUndo).
export const POST: RequestHandler = async ({ request, cookies }) => {
  const xid = Number((await request.json().catch(() => ({}))).xid)
  if (!Number.isInteger(xid) || xid <= 0) throw error(400, 'Which transaction?')
  return json(await callAsMember<UndoResult>(cookies, 'cgpay/undo', { xid }, MSGS))
}
