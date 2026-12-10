// The payment of a gift to Common Good, through PHP's /cgpay/gift: it ends an earlier recurring gift (with its unpaid
// invoices) when a new one replaces it, pays (or, for an account not active yet, makes an approved invoice), and sends
// PHP's notices. message is PHP's text for the member, or why the payment failed.

import { callPhp } from './php-client'

export type GiftCall = { uid: number, amount: number, period: string, recursId: number | null, honor: string, honored: string }

export async function phpGift(body: GiftCall): Promise<{ ok: boolean, message: string }> {
  try {
    const r = await callPhp<{ ok?: boolean, message?: string }>('/cgpay/gift', { body })
    if (r.ok) return { ok: r.data?.ok === true, message: typeof r.data?.message === 'string' ? r.data.message : '' }
    console.error('[php-gift] PHP refused:', r.status)
  } catch (e) {
    console.error('[php-gift]', e)
  }
  return { ok: false, message: '' }
}
