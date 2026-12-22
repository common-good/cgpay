// The company step's field checks, in the browser and again on the server, as PHP's formCompany_validate makes them.

import { nyMidnight } from './verifyid-validation'

export const SELLING_MAXLEN = 25
export const SHORT_DESC_MAX = 35

const plusMonths = (n: number, now: Date) => { const d = new Date(now); d.setMonth(d.getMonth() + n); return d.getTime() / 1000 }
const RESERVED = ['', 'refund', 'usd out', 'cash'] // S_REFUND, S_USD_OUT and cash, in any case (they would be saved lowercased)
const nonish = (s: string) => ['n/a', 'nothing', 'na', 'none', '0.00'].includes(s.toLowerCase())

/** The selling lines PHP keeps (lowercased, without empty, reserved or "USD in..." ones), or an error. As zBadSelling. */
export function cleanSelling(v: string): { lines: string[] } | { error: string } {
  const lines: string[] = []
  for (const raw of v.split('\n')) {
    const one = raw.trim()
    if (one.length > SELLING_MAXLEN) return { error: `Each short description of something you are selling is limited to ${SELLING_MAXLEN} characters.` }
    const low = one.toLowerCase()
    if (!nonish(low) && !RESERVED.includes(low) && !low.startsWith('usd in')) lines.push(low)
  }
  return lines.length ? { lines } : { error: 'Please say what you sell.' }
}

const intErr = (v: string, max: number | null, what: string) =>
  /^\d+$/.test(v.trim()) && (max === null || Number(v) <= max) ? null : `${what} must be a whole number${max === null ? '' : ` from 0 to ${max}`}.`

export type CompanyFields = { shortDesc: string, selling: string, employees: string, gross: string, founded: string, staleNudge: string }

/** The first problem with the fields, or null. founded is YYYY-MM-DD; a company may be up to 999 years old. */
export function companyErr(f: CompanyFields, now = new Date()): string | null {
  if (!f.shortDesc.trim()) return 'Please give a short description of what the company does.'
  if (f.shortDesc.trim().length > SHORT_DESC_MAX) return `The short description is limited to ${SHORT_DESC_MAX} characters.`
  const s = cleanSelling(f.selling)
  if ('error' in s) return s.error
  const e = intErr(f.employees, null, 'The employee count') ?? intErr(f.staleNudge, 365, 'The days between nudges')
  if (e) return e
  if (!/^-?\d+(\.\d{1,2})?$/.test(f.gross.trim())) return 'The annual gross must be an amount (like 50000 or 1234.56).'
  const t = nyMidnight(f.founded)
  if (t === null) return 'That founding date is not a valid date.'
  if (t < plusMonths(-999 * 12, now) || t > now.getTime() / 1000) return 'That founding date is out of range.'
  return null
}
