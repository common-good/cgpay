// The checks of the backing and crumbs steps, in the browser and again on the server, as PHP's forms/backing.inc and forms/crumbs.inc make them.

import { amount } from './fund-validation'

export const BACKING_LEVELS = [10000, 2000, 500, 100, 20, 1]

/** The amount to back, in whole dollars, and what is wrong with it, if anything. */
export function backingAmt(choice: unknown, other: unknown): [number, string | null] {
  const [n, err] = choice === -1 ? amount(typeof other === 'string' ? other : '', true) : [Number(choice), null]
  if (err) return [n, err]
  if (!(n >= 1)) return [n, 'The amount must be at least $1.']
  if (!Number.isInteger(n)) return [n, 'Please choose a whole number of dollars.']
  return n > 1e8 ? [n, 'That amount is too big.'] : [n, null]
}

/** The percentage to share ("1.5" or "1.5%"; empty is 0) and what is wrong with it, if anything. */
export function crumbsPct(v: unknown): [number, string | null] {
  const [n, err] = amount(typeof v === 'string' ? v.replaceAll('%', '') : '', true)
  if (err) return [n, err.replace('amount', 'percentage')]
  if (n > 100) return [n, 'The percentage cannot be more than 100.']
  return /\.\d{2,}$/.test(String(n)) ? [n, 'Please give at most one digit after the decimal point.'] : [n, null]
}
