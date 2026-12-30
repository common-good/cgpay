// The fund step and the Banking settings page: what the page shows for an account, and saving it.
// Mirrors cgmembers/rcredits/forms/connect.inc, without the partner signup path (dropped).

import type { RowDataPacket } from 'mysql2/promise'
import pool from './db'
import { REL_FLAGS, hasBit, stepNum } from '../cg-defs'
import { inTx, parseData, setRelBit, stepDone, updateAcct, type Acct } from './acct-data'
import { StepError, progress } from './steps'
import { R_ACHMIN, R_ACHMIN_DEFAULT, acctErr, amount, cleanAcct, routingErr } from '../fund-validation'
import { US_COUNTRY_ID } from '../contact-validation'

const rel = (k: string) => 1 << REL_FLAGS.indexOf(k)
const q = async (sql: string, args: unknown[]) => (await pool.query<RowDataPacket[]>(sql, args))[0]
const fmt = (n: number) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0 })

// A joint account's master (the lower uid) holds the bank, the target and refills (MASTER_FLDS); floor is the sum of both.
async function fundRow(a: Acct) {
  const [me] = await q('SELECT a.jid, a.balance, a.floor, p.country FROM accounts a JOIN upeople p ON p.id = a.id WHERE a.id = ?', [a.uid])
  if (!me) throw new StepError('No such account.')
  const jid = Number(me.jid) || 0
  const [m] = await q('SELECT CAST(flags AS CHAR) flags, data, minimum, saveWeekly, secure, vsecure FROM accounts WHERE id = ?', [jid && jid < a.uid ? jid : a.uid])
  const other = jid ? Number((await q('SELECT floor FROM accounts WHERE id = ?', [jid]))[0]?.floor) || 0 : 0
  const secure = parseData(m.secure, 'secure'), vsecure = parseData(m.vsecure, 'vsecure')
  return {
    us: Number(me.country) === US_COUNTRY_ID, balance: Number(me.balance), floor: Number(me.floor) + other,
    minimum: Number(m.minimum) || 0, saveWeekly: Number(m.saveWeekly) || 0, achMin: Number(parseData(m.data).achMin) || 0, refill: hasBit(m.flags, 'refill'),
    hasBank: vsecure.bankAccount != null && String(vsecure.bankAccount) !== '', last4bank: String(secure.last4bank ?? '')
  }
}

// The companies this account pays invoices to automatically. PHP offers the boxes only when at least one is checked (to turn it off).
async function autopays(uid: number) {
  const rows = await q(`SELECT r.main uid, p.fullName, (r.flags & ${rel('autopay')}) <> 0 auto FROM u_relations r LEFT JOIN upeople p ON p.id = r.main
    WHERE r.other = ? AND (r.flags & ${rel('customer')}) <> 0`, [uid])
  const list = rows.map(r => ({ uid: Number(r.uid), name: String(r.fullName ?? ''), auto: !!Number(r.auto) }))
  return list.some(r => r.auto) ? list : []
}

/** What the Banking page shows: the bank connection, refills and target, and which questions to ask. sponsored: from whoami. */
export async function fundView(a: Acct, sponsored: boolean) {
  const r = await fundRow(a), co = hasBit(a.flags, 'co')
  return {
    ...r, co, sponsored, depends: hasBit(a.flags, 'depends'),
    cashout: hasBit(a.flags, 'cashoutW') ? 1 : hasBit(a.flags, 'cashoutM') ? 2 : 0,
    later: (a.steps >> BigInt(stepNum('fund')) & 1n) === 1n, // the step is done, so connecting is a choice (Connect: No/Yes)
    oldTarget: !r.hasBank && (r.minimum || r.saveWeekly) ? fmt(r.minimum) + (r.saveWeekly ? ` (plus ${fmt(r.saveWeekly)} weekly)` : '') : '',
    autopays: await autopays(a.uid), progress: progress(a, 'fund')
  }
}

export type FundInput = {
  op: 'save' | 'clear' | 'remove', connect: boolean, routingNumber: string, bankAccount: string,
  refills: boolean, target: string, achMin: string, saveWeekly: string, cashout: number, autopay: number[]
}

/**
 * Check and save the Banking page, as formConnect_validate and _submit do. op clear forgets a leftover target, remove
 * disconnects the bank, save connects one or changes the settings. Returns true when the member goes on (the step is done),
 * false to stay on the page. Throws StepError with the message for the member. by: the signed-in agent.
 */
export async function saveFund(a: Acct, by: number, sponsored: boolean, input: FundInput) {
  const r = await fundRow(a), co = hasBit(a.flags, 'co')
  if (hasBit(a.flags, 'depends')) throw new StepError('This feature is not permitted for trial and sponsored accounts.')
  if (input.op === 'clear') {
    await updateAcct(a.uid, { minimum: 0, saveWeekly: 0 }, by)
    return false
  }
  const refills = !sponsored && input.refills
  const amts: Record<string, number> = {}
  for (const [k, label, nonNeg] of [['target', 'Target balance', false], ['achMin', 'Minimum transfer', false], ['saveWeekly', 'Save weekly', true]] as const) {
    const [n, err] = amount(input[k], nonNeg)
    if (err && refills) throw new StepError(`${label}: ${err}`)
    amts[k] = err ? 0 : n
  }

  const remove = input.op === 'remove'
  if (remove && (await q('SELECT 1 FROM txs2_bank WHERE deposit = 0 AND payee = ? LIMIT 1', [a.uid])).length)
    throw new StepError('You must cancel your pending transfers before you can disconnect.')
  const connect = r.hasBank ? !remove : input.connect
  const [route, acct] = [cleanAcct(input.routingNumber), cleanAcct(input.bankAccount)]
  if (!r.hasBank && connect) {
    const err = routingErr(route) ?? (!(await q('SELECT 1 FROM r_banks WHERE route = ?', [route])).length ? routingErr('') : null) ?? acctErr(acct)
    if (err) throw new StepError(err)
  }
  if (refills) {
    const floor = Math.min(r.balance, Math.max(0, r.floor)) // cannot go deeper in debt
    if (amts.target < floor) throw new StepError(`You cannot choose a Target Balance less than ${fmt(floor)}.`)
    if (amts.achMin < R_ACHMIN) throw new StepError(`The minimum transfer amount must be at least $${R_ACHMIN}.`)
  }

  let [minimum, saveWeekly, achMin] = [r.minimum, amts.saveWeekly, amts.achMin]
  if (!connect) [achMin, minimum, saveWeekly] = [r.achMin || R_ACHMIN_DEFAULT, 0, 0] // a target means nothing without a bank
  else if (refills) minimum = amts.target // the target changes only when asked for
  const f: Record<string, string | number | boolean> = {
    refill: connect && refills, cashoutW: connect && co && input.cashout === 1, cashoutM: connect && co && input.cashout === 2, minimum, achMin, saveWeekly
  }
  const newBank = !(r.hasBank && connect) // PHP rewrites the bank fields (and has the bank verified again) unless the bank stays
  if (newBank) Object.assign(f, connect ? { bankAccount: (r.us ? `USkk${route}` : '') + acct, last4bank: acct.slice(-4) } : { bankAccount: '', last4bank: '' })

  const was = await autopays(a.uid)
  await inTx(async c => {
    if (newBank) await updateAcct(a.uid, { bankOk: false }, by, c)
    await updateAcct(a.uid, f, by, c)
    for (const p of was) if (p.auto !== input.autopay.includes(p.uid)) await setRelBit(p.uid, a.uid, 'autopay', !p.auto, c)
    await stepDone(a.uid, 'fund', c)
  })
  return true
}

/** The fund fields from a request body (missing ones empty). */
export function fundInput(b: Record<string, unknown>): FundInput {
  const s = (k: string) => typeof b[k] === 'string' ? b[k] as string : typeof b[k] === 'number' ? String(b[k]) : ''
  return {
    op: b.op === 'clear' || b.op === 'remove' ? b.op : 'save', connect: b.connect === true,
    routingNumber: s('routingNumber'), bankAccount: s('bankAccount'), refills: b.refills === true,
    target: s('target'), achMin: s('achMin'), saveWeekly: s('saveWeekly'), cashout: Number(b.cashout) || 0,
    autopay: Array.isArray(b.autopay) ? b.autopay.map(Number).filter(Number.isFinite) : []
  }
}
