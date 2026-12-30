// The backing step (a promise to buy credit in a cash crunch) and the crumbs step (a share of each payment received).
// Mirrors cgmembers/rcredits/forms/backing.inc and forms/crumbs.inc.

import type { RowDataPacket } from 'mysql2'
import pool from './db'
import { stepDone, updateAcct, type Acct } from './acct-data'
import { tellAdmin } from './php-tell'
import { StepError, progress } from './steps'
import { hasBit } from '../cg-defs'
import { BACKING_LEVELS, backingAmt, crumbsPct } from '../share-validation'
import { nyMidnight } from '../verifyid-validation'

const RENEW_ADVANCE_SECS = 7 * 24 * 3600 // defs.inc RENEW_ADVANCE_DAYS
const ymd = (t: number) => new Date(t * 1000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
const usd = (n: number) => '$' + n.toLocaleString('en-US')

async function row(uid: number) {
  const [[r]] = await pool.query<RowDataPacket[]>('SELECT backing, backingDate, crumbs FROM accounts WHERE id = ?', [uid])
  return { backing: Number(r.backing), date: Number(r.backingDate), crumbs: Number(r.crumbs) }
}

/** When a promise made at this time (unix) comes up for renewal: a year later. */
export function renewal(date: number) {
  const [y, m, d] = ymd(date).split('-').map(Number)
  return nyMidnight(new Date(Date.UTC(y + 1, m - 1, d)).toISOString().slice(0, 10))!
}

export async function backingView(a: Acct) {
  const { backing } = await row(a.uid), dft = backing || 1
  return { levels: BACKING_LEVELS.includes(dft) ? BACKING_LEVELS : [...BACKING_LEVELS, dft], amtChoice: dft, progress: progress(a, 'backing') }
}

/** Save the promise. A lower one waits for the renewal date, when PHP's cron puts it in place. Returns what to tell the member. */
export async function saveBacking(a: Acct, by: number, b: Record<string, unknown>) {
  const [amt, err] = backingAmt(b.amtChoice, b.amount)
  if (err) throw new StepError(err)
  const was = await row(a.uid), now = Math.floor(Date.now() / 1000), renew = was.date ? renewal(was.date) : 0
  const later = amt < was.backing && now < renew - RENEW_ADVANCE_SECS
  await updateAcct(a.uid, later ? { backingNext: amt } : { backing: amt, backingDate: nyMidnight(ymd(now))!, backingNext: null }, by) // a raise replaces a lower amount that was waiting
  await stepDone(a.uid, 'backing')
  await tellAdmin(`${a.fullName} set backing to ${usd(amt)} (was ${usd(was.backing)})`, 'backing', a.uid)
  if (later) return `Your previous backing commitment will remain in effect through its end date (${new Date(renew * 1000).toLocaleDateString('en-US', { timeZone: 'America/New_York' })}). Then it will be replaced by this new amount.`
  return amt > 1 ? 'Thank you for backing your Common Good community!' : undefined
}

export async function crumbsView(a: Acct) {
  const { crumbs } = await row(a.uid)
  return { crumbs: crumbs ? String(+(crumbs * 100).toFixed(1)) : '', co: hasBit(a.flags, 'co'), progress: progress(a, 'crumbs') }
}

export async function saveCrumbs(a: Acct, by: number, b: Record<string, unknown>) {
  const [pct, err] = crumbsPct(b.crumbs)
  if (err) throw new StepError(err)
  await updateAcct(a.uid, { crumbs: +(pct / 100).toFixed(3) }, by)
  await stepDone(a.uid, 'crumbs')
}
