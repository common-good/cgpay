// What node's Pay and Charge form and PHP's /cgpay/tx-form, /cgpay/who and /cgpay/pay exchange (cgmembers-frame forms/cgpay).

export type Intent = 'pay' | 'charge'
export type TxForm = { mayPay: boolean, mayCharge: boolean, hasCats: boolean, sponsored: boolean, nonmemberOk: boolean, isell: string[] }
export type WhoChoice = { uid: number, name: string }
export type WhoResult = { ok: true, uid: number, name: string, selling: string[] } | { ok: true, which: WhoChoice[] } | { ok: false, message: string }
export type PayResult = { ok: boolean, message: string, field?: string, notes?: string[] }

export const isIntent = (s: unknown): s is Intent => s === 'pay' || s === 'charge'
/** The form is PHP's for an account whose payments need a category: an insider org, or a sponsored account paying. */
export const phpOnly = (f: TxForm, intent: Intent) => f.hasCats || (intent === 'pay' && f.sponsored)
