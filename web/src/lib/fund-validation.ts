// The fund step's field checks, in the browser and again on the server, as PHP's u\badAmount, u\routingOk and
// u\bankAcctOk make them (the server also looks the routing number up in the bank list).

export const R_ACHMIN = 10
export const R_ACHMIN_DEFAULT = 50
export const R_MIN_DEFAULT = 100
export const MIN_WEEKLY_BUMP = 1

export const cleanAcct = (v: string) => v.replace(/[.\- ]/g, '')
export const routingErr = (r: string) => /^\d{9}$/.test(r) ? null : 'US bank routing numbers are 9 digits. Use the number on the lower left edge of your checks.'
export const acctErr = (a: string) => /^\d{3,17}$/.test(a) ? null : 'Your bank account number must be 3-17 digits long.'

/** The amount typed ("$1,000" will do; empty or "none" is 0) and what is wrong with it, if anything. */
export function amount(v: string, nonNegative = false): [number, string | null] {
  let s = v.trim().replace(/^\$/, '').replace(/[ ,]/g, '')
  if (s === '' || ['n/a', 'nothing', 'na', 'none', '0.00'].includes(s.toLowerCase())) s = '0'
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return [0, 'The amount must be a number.']
  const n = +s
  if (/\.\d{3,}$/.test(String(n))) return [n, 'You have too many digits after the decimal point.']
  if (nonNegative && n < 0) return [n, 'The amount cannot be negative.']
  return [n, null]
}
