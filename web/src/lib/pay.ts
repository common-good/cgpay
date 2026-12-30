// What node's Pay and Charge form and PHP's /cgpay/tx-form, /cgpay/who and /cgpay/pay exchange (cgmembers-frame forms/cgpay).

export type Intent = 'pay' | 'charge'
export type Cat = { id: number, name: string }
export type TxForm = { mayPay: boolean, mayCharge: boolean, hasCats: boolean, sponsored: boolean, nonmemberOk: boolean, earliest: string | null, isell: string[], cats: Cat[] }
export type WhoChoice = { uid: number, name: string }
export type Found = { ok: true, uid: number, name: string, selling: string[], purpose?: string, cat?: number | null } // purpose, cat: PHP's suggestions where a category is needed
export type WhoResult = Found | { ok: true, which: WhoChoice[] } | { ok: false, message: string }
export type PayResult = { ok: boolean, message: string, field?: string, notes?: string[] }

export const isIntent = (s: unknown): s is Intent => s === 'pay' || s === 'charge'