// The donate step: a member's gift to Common Good, as PHP's pay form makes it (forms/pay.inc, formPay_submit).
// node writes the recurring gift (tx_timed) and the honor note (r_honors) itself. The payment, and ending an earlier
// recurring gift with its unpaid invoices, go through PHP (php-gift.ts), because they need PHP's transaction engine.

import type { RowDataPacket } from 'mysql2/promise'
import pool from './db'
import { B_GIFT, COMPANY_GIFT, GIFT_LEVELS, INDIVIDUAL_GIFT, PERIODLY, PERIODS, STATEMENT_GIFT, hasBit } from '../cg-defs'
import { amount } from '../fund-validation'
import { unserialize } from './phpser'
import { inTx, stepDone, type Acct } from './acct-data'
import { phpGift } from './php-gift'
import { StepError, progress } from './steps'

const q = async (sql: string, args: unknown[] = []) => (await pool.query<RowDataPacket[]>(sql, args))[0]
const HONORS = { honor: 'in honor of', memory: 'in memory of' } as const
const now = () => Math.floor(Date.now() / 1000)

/** Common Good's own account (PHP's CGID, the cgf_uid variable). */
export async function cgId() {
  const [r] = await q("SELECT value FROM variable WHERE name = 'cgf_uid'")
  const id = Number(r ? unserialize(r.value as Buffer) : 0)
  if (!id) throw new Error('no cgf_uid variable')
  return id
}

const RUNNING = "FROM tx_timed WHERE action = 'pay' AND `from` = ? AND `to` = ? AND end IS NULL"

// The member's recurring gift to Common Good still running, if any, besides the one for printed statements (PHP's memberGift)
async function recurring(uid: number, cg: number) {
  const [r] = await q(`SELECT id, period, amount ${RUNNING} AND purpose <> ? ORDER BY id LIMIT 1`, [uid, cg, STATEMENT_GIFT])
  return r ? { id: Number(r.id), period: String(r.period), amount: Number(r.amount) } : null
}

/** Whether the account's monthly donation for its printed statements is running (PHP's statementRule). */
export const statementGiftOn = async (uid: number) => (await q(`SELECT id ${RUNNING} AND purpose = ? LIMIT 1`, [uid, await cgId(), STATEMENT_GIFT])).length > 0

// The periods a gift may have: a one-time gift only for an active account that already has a recurring gift (PHP's memberGift)
const periods = (a: Acct, has: boolean) => PERIODS.map((k, i) => [k, PERIODLY[i]] as [string, string])
  .filter(([k]) => k !== 'forever' && (k !== 'once' || (a.activated && has))).reverse()

export async function giftView(a: Acct) {
  const was = await recurring(a.uid, await cgId()), co = hasBit(a.flags, 'co')
  return {
    co, levels: GIFT_LEVELS, honors: HONORS, periods: periods(a, !!was),
    amtChoice: co ? COMPANY_GIFT : INDIVIDUAL_GIFT, period: was?.period ?? 'year',
    was: was && { period: PERIODLY[PERIODS.indexOf(was.period)], amount: was.amount }, progress: progress(a, 'donate')
  }
}

export type GiftInput = { amtChoice: number, amount: string, period: string, honor: string, honored: string }
export const giftInput = (b: Record<string, unknown>): GiftInput => ({
  amtChoice: Number(b.amtChoice), amount: String(b.amount ?? ''), period: String(b.period ?? ''),
  honor: String(b.honor ?? ''), honored: String(b.honored ?? '').trim().slice(0, 255)
})

/**
 * Make the gift and mark the step done: the recurring gift rule here, then the payment through PHP (for an account
 * not active yet, an approved invoice paid when it has funds), then the honor note. A failed payment ends the new rule.
 * Returns PHP's message, for the dashboard when the member is not in setup.
 */
export async function saveGift(a: Acct, input: GiftInput) {
  const { amtChoice, period, honor, honored } = input
  if (!GIFT_LEVELS.some(([n]) => n === amtChoice)) throw new StepError('Choose an amount.')
  const [amt, err] = amtChoice === -1 ? amount(input.amount, true) : [amtChoice, null]
  if (err) throw new StepError(err)
  const cg = await cgId(), was = await recurring(a.uid, cg)
  if (amt && !periods(a, !!was).some(([k]) => k === period)) throw new StepError('Missing a required field: when')
  if (honored && !Object.hasOwn(HONORS, honor)) throw new StepError('Choose whether the gift is in honor or in memory.')
  const recurs = amt > 0 && period !== 'once'

  const id = recurs ? await inTx(async c => (await c.execute<{ insertId: number } & RowDataPacket[]>(
    "INSERT INTO tx_timed (action, `from`, `to`, amount, period, purpose, duration, flags, start) VALUES ('pay', ?, ?, ?, ?, 'donation', 'once', ?, ?)",
    [a.uid, cg, amt, period, 1 << B_GIFT, now()]))[0].insertId) : null

  let message = ''
  if (amt || (was && period !== 'once')) {
    const r = await phpGift({ uid: a.uid, amount: amt, period, recursId: id, honor: honored ? honor : '', honored })
    if (!r.ok) {
      if (id) await pool.execute('UPDATE tx_timed SET end = start WHERE id = ?', [id])
      throw new StepError(r.message || 'Your donation could not be made just now. Try again.')
    }
    message = r.message
  }
  if (amt && honored) await pool.execute('INSERT INTO r_honors (uid, honor, honored, created) VALUES (?, ?, ?, ?)', [a.uid, honor, honored, now()])
  await stepDone(a.uid, 'donate')
  return message
}
