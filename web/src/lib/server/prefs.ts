// The preferences step: what the page shows for an account, and saving the member's choices.
// Mirrors cgmembers/rcredits/forms/prefs.inc.

import { hasBit, hasRisk, stepNum } from '../cg-defs'
import { getAcct, inTx, stepDone, updateAcct, type Acct } from './acct-data'
import { tellAdmin } from './php-tell'

export const STATEMENT_COST = 10 // dollars a month for printed statements (R_STATEMENT_COST in cg-settings.inc)
export const PREF_KEYS = ['roundup', 'snap', 'paper', 'secret', 'nosearch', 'debt', 'balFirst'] as const
export type PrefKey = typeof PREF_KEYS[number]
export class PrefsError extends Error {}

// PHP's truthiness: the form stored snap as the string "0" or "1"
const truthy = (x: unknown) => !!x && x !== '0'

const snapList = (state: string) => 'CHIP, CNP, EAEDC, EITC, Fuel Assistance, Medicaid, LIHEAP, Section 8, SNAP, SSP, TAFDC, TANF, WIC' + (state === 'MA' ? ', HIP' : '')

/**
 * The account's current choices, which of them it may see or change, and the texts that depend on the account.
 * chosen: the account has chosen how to get statements (printed, or it saved its preferences before), so the page shows that choice; else neither.
 */
export function prefsView(a: Acct) {
  const co = hasBit(a.flags, 'co'), debt = hasBit(a.flags, 'debt'), underage = hasBit(a.flags, 'underage')
  return {
    chosen: hasBit(a.flags, 'paper') || (a.steps >> BigInt(stepNum('preferences')) & 1n) === 1n,
    values: {
      roundup: hasBit(a.flags, 'roundup'), snap: truthy(a.data.snap), paper: hasBit(a.flags, 'paper'), secret: hasBit(a.flags, 'secret'),
      nosearch: hasBit(a.flags, 'nosearch'), debt, balFirst: hasBit(a.flags, 'balFirst')
    } as Record<PrefKey, boolean>,
    co, underage,
    debtOk: debt || (hasRisk(a.risks, 'hasBank') && hasBit(a.flags, 'refill')),
    limit: -a.floor,
    snapList: snapList(a.state)
  }
}

/**
 * Save the choices given (only those this kind of account has), mark the step done, and tell the staff about
 * a new request for paper statements or food assistance. Throws PrefsError for a choice the account may not make.
 */
export async function savePrefs(uid: number, by: number, input: Partial<Record<PrefKey, boolean>>) {
  const a = await getAcct(uid)
  if (!a) throw new PrefsError('No such account.')
  const v = prefsView(a)
  if (typeof input.paper !== 'boolean' && !v.chosen) throw new PrefsError('Choose how you want to receive statements.')
  const fields: Record<string, boolean | number> = {}
  for (const k of PREF_KEYS) {
    if (typeof input[k] !== 'boolean') continue
    if (v.co && ['roundup', 'snap', 'nosearch'].includes(k)) continue
    if (v.underage && k === 'debt') continue
    if (k === 'debt' && input.debt && !v.debtOk) throw new PrefsError('Debt is allowed only with automatic refills from a bank account.')
    fields[k] = k === 'snap' ? +input[k] : input[k]
  }
  await inTx(async c => {
    await updateAcct(uid, fields, by, c)
    await stepDone(uid, 'preferences', c)
  })
  if (fields.paper === true && !v.values.paper) await tellAdmin(`${a.fullName} wants paper statements`, 'paper', uid)
  if (input.snap && 'snap' in fields && !v.values.snap) await tellAdmin(`${a.fullName} has SNAP`, 'SNAP', uid)
}
