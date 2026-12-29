// The payment of a gift to Common Good, through PHP's /cgpay/gift: it ends an earlier recurring gift (with its unpaid
// invoices) when a new one replaces it, pays (or, for an account not active yet, makes an approved invoice), and sends
// PHP's notices. message is PHP's text for the member, or why the payment failed.

import { callPhp } from './php-client'

export type GiftCall = { uid: number, amount: number, period: string, recursId: number | null, honor: string, honored: string }

type GiftReply = { ok: boolean, message: string }

async function call(path: string, body: object): Promise<GiftReply> {
  try {
    const r = await callPhp<Partial<GiftReply>>(path, { body })
    if (r.ok) return { ok: r.data?.ok === true, message: typeof r.data?.message === 'string' ? r.data.message : '' }
    console.error('[php-gift] PHP refused:', r.status)
  } catch (e) {
    console.error('[php-gift]', e)
  }
  return { ok: false, message: '' }
}

export const phpGift = (body: GiftCall) => call('/cgpay/gift', body)

/** Start (and pay the first of) or end the account's monthly donation for printed statements, unless it is already so. */
export const phpStatementGift = (uid: number, on: boolean) => call('/cgpay/statement-gift', { uid, on })
