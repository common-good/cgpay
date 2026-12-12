// The dashboard's data for one account (see InfoResponse), as GET /api/me/info gives it to the web app and POST /api/app/info to the store app.
// Mirrors the shape of cgmembers/rcredits/forms/api.inc info().
import { error } from '@sveltejs/kit'
import type { RowDataPacket } from 'mysql2'
import pool from './db'
import type { BankInfo, InfoResponse, InfoSummary, InfoTx } from '$lib/info'

// Drupal/CG constants from cgmembers/rcredits/defs.inc
const TX_PENDING = -1
const TX_DENIED = -2 // a request its payer declined
const E_PRIME = 1
const E_AUX = 2 // a tip is one, between the same two accounts, described "tip ..."
const BANKS = [255, 256] // UID_OUTER (transfers with nonmembers) and UID_BANK

const WEEK = 7 * 86400
const MAX_KEPT = 500 // the most transactions of the past week the store app keeps

// ---- Row shapes ----

type UserRow = RowDataPacket & { balance: string | null; fullName: string | null; name: string }
type PendingRow = RowDataPacket & {
  amount: string
  other_uid: number
  description: string | null
  created: number
}
type TxRow = RowDataPacket & {
  xid: number
  amount: string
  other_uid: number
  description: string | null
  created: number
  actorId: number
  reversesXid: number | null
  tip: string // signed like amount
  reversed: number
  refundAsked: number
  disputed: number
}
type PendingSumRow = RowDataPacket & { pay: string | null; receive: string | null; payN: string | null; receiveN: string | null }
type NameRow = RowDataPacket & { uid: number; fullName: string | null; name: string }

/**
 * The dashboard's data for the account: its balance, the newest `limit` pending requests each way and completed transactions, and the bank info PHP gave (if any).
 * week: list at least every completed transaction of the past week (the store app keeps them for when it is offline).
 */
export async function dashInfo(uid: number, bank: BankInfo | undefined, limit: number, week = false): Promise<InfoResponse> {
  if (week) {
    const [[n]] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM txs WHERE (uid1 = ? OR uid2 = ?) AND type = ? AND created >= ?', [uid, uid, E_PRIME, Math.floor(Date.now() / 1000) - WEEK])
    limit = Math.min(MAX_KEPT, Math.max(limit, Number(n.n)))
  }

  // 1) Balance + bestName for the user.
  const [userRows] = await pool.query<UserRow[]>(
    'SELECT a.balance, p.fullName, p.name FROM accounts a JOIN upeople p ON p.id = a.id WHERE a.id = ? LIMIT 1',
    [uid]
  )
  if (!userRows[0]) throw error(404, 'user not found')
  const balance = userRows[0].balance === null ? 0 : Number(userRows[0].balance)
  const loginName = userRows[0].name
  const bestName = userRows[0].fullName || userRows[0].name

  // Sponsored-status lookup - separate query so a missing SELECT grant on u_company
  // (as on the old read-only user) doesn't 500 the whole dashboard.
  // sponsored = u_company.coFlags bit 2 (CO_SPONSORED); persons have no u_company row -> false.
  let sponsored = false
  try {
    const [coRows] = await pool.query<RowDataPacket[]>(
      'SELECT (coFlags & 4) > 0 AS sponsored FROM u_company WHERE uid = ? LIMIT 1',
      [uid]
    )
    sponsored = Number(coRows[0]?.sponsored ?? 0) === 1
  } catch {
    // u_company inaccessible (permission or absent) - default to non-sponsored.
    // UI will simply hide Grants nav + Report Expected Grant tile for this user.
  }

  // 2) Pending invoices (from tx_requests): the newest `limit` each way, so neither way crowds out the other.
  // amount is signed: positive when we'd receive, negative when we'd pay
  const pendingSql = (mine: string, other: string, sign: string) =>
    `(SELECT ${sign}amount AS amount, ${other} AS other_uid, purpose AS description, created
      FROM tx_requests WHERE ${mine} = ? AND status = ? ORDER BY created DESC LIMIT ?)`
  const [pendingRows] = await pool.query<PendingRow[]>(
    pendingSql('payee', 'payer', '') + ' UNION ALL ' + pendingSql('payer', 'payee', '-'),
    [uid, TX_PENDING, limit, uid, TX_PENDING, limit]
  )

  // The totals count every pending invoice, not just the ones listed.
  const [[sums]] = await pool.query<PendingSumRow[]>(
    `SELECT SUM(IF(payer = ?, amount, 0)) AS pay, SUM(IF(payee = ?, amount, 0)) AS receive, SUM(payer = ?) AS payN, SUM(payee = ?) AS receiveN
     FROM tx_requests WHERE (payer = ? OR payee = ?) AND status = ?`,
    [uid, uid, uid, uid, uid, uid, TX_PENDING]
  )

  // 3) Recent completed transactions (from txs), main pair only (type = E_PRIME), with its tip if any (the store app's tip step adds one to the same transaction).
  // description is for2 when receiving (uid2 = me), for1 when paying, as PHP info() does. The rest says whether and how it can be undone.
  const [txRows] = await pool.query<TxRow[]>(
    `SELECT
       xid,
       CASE WHEN uid2 = ? THEN amt ELSE -amt END AS amount,
       CASE WHEN uid2 = ? THEN 1 ELSE -1 END * (SELECT COALESCE(SUM(a.amt), 0) FROM txs a WHERE a.xid = txs.xid AND a.type = ? AND a.uid1 = txs.uid1 AND a.uid2 = txs.uid2 AND a.for2 LIKE 'tip%') AS tip,
       CASE WHEN uid2 = ? THEN uid1 ELSE uid2 END AS other_uid,
       CASE WHEN uid2 = ? THEN for2 ELSE for1 END AS description,
       created, actorId, reversesXid,
       EXISTS (SELECT 1 FROM tx_hdrs r WHERE r.reversesXid = txs.xid) AS reversed,
       EXISTS (SELECT 1 FROM tx_requests q WHERE q.reversesXid = txs.xid AND q.status <> ?) AS refundAsked,
       EXISTS (SELECT 1 FROM tx_disputes d WHERE d.xid = txs.xid AND NOT COALESCE(d.deleted, 0)) AS disputed
     FROM txs
     WHERE (uid1 = ? OR uid2 = ?) AND type = ?
     ORDER BY created DESC
     LIMIT ?`,
    [uid, uid, E_AUX, uid, uid, TX_DENIED, uid, uid, E_PRIME, limit]
  )

  // 4) Look up counterparty names in one query
  const otherUids = Array.from(new Set([
    ...pendingRows.map(r => r.other_uid),
    ...txRows.map(r => r.other_uid)
  ])).filter(u => u != null)

  let names = new Map<number, string>()
  if (otherUids.length > 0) {
    const placeholders = otherUids.map(() => '?').join(',')
    const [nameRows] = await pool.query<NameRow[]>(
      `SELECT id AS uid, fullName, name FROM upeople WHERE id IN (${placeholders})`,
      otherUids
    )
    names = new Map(nameRows.map(r => [r.uid, r.fullName || r.name || `Member ${r.uid}`]))
  }

  // 5) Merge + shape
  // txs can now hold up to three times the limit (the newest pending each way, plus the newest completed)
  const txs: InfoTx[] = [
    ...pendingRows.map(r => ({
      xid: 0,
      pending: true,
      amount: Number(r.amount),
      counterparty: names.get(r.other_uid) ?? `Member ${r.other_uid}`,
      description: r.description ?? '',
      created: r.created
    })),
    ...txRows.map(r => ({
      xid: r.xid,
      pending: false,
      amount: Number(r.amount) + Number(r.tip),
      ...(Number(r.tip) ? { tip: Math.abs(Number(r.tip)) } : {}),
      counterparty: names.get(r.other_uid) ?? `Member ${r.other_uid}`,
      description: r.description ?? '',
      created: r.created,
      byMe: r.actorId === uid,
      reversal: !!r.reversesXid,
      reversed: !!Number(r.reversed),
      refundAsked: !!Number(r.refundAsked),
      disputed: !!Number(r.disputed),
      bank: BANKS.includes(r.other_uid)
    }))
  ].sort((a, b) => b.created - a.created)

  const summary: InfoSummary = {
    pendingPay: Number(sums?.pay ?? 0),
    pendingReceive: Number(sums?.receive ?? 0),
    pendingPayCount: Number(sums?.payN ?? 0),
    pendingReceiveCount: Number(sums?.receiveN ?? 0),
    pendingTransferIn: bank ? bank.pendingIn + bank.pendingOther : 0, // as PHP counts them for the Transfer sheet
    pendingTransferOut: bank?.pendingOut ?? 0
  }

  return {
    uid: uid,
    name: bestName,
    loginName,
    balance,
    sponsored,
    summary,
    txs,
    asOf: Math.floor(Date.now() / 1000),
    bank
  }

}
