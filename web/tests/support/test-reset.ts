import mysql from 'mysql2/promise'
import { uidOf } from './accounts'
import { R_REGION_MAX, uidRegion } from '../../src/lib/server/acct-ids'
import { accountRows } from './test-accounts'
import { phpDb } from './raw-db'
import { unserialize } from '../../src/lib/server/phpser'
export { cgConfigPath } from './raw-db'

// The "initialize" test op done from node: puts the standard test accounts back to their starting state before every scenario,
// as resetTestAccts() in cgmembers rcredits/forms/api.inc does, from the rows makeTestAccounts() makes (test-accounts.ts).
// It writes many tables, so it signs in as PHP's own DB user (config.json of the cgmembers-frame checkout beside this one, or CG_CONFIG_PATH), not the app's.
type Rows = Record<string, unknown>[]
export type Q = (sql: string, args?: unknown[]) => Promise<Rows & mysql.ResultSetHeader>
const IN = `BETWEEN ${uidOf('Abe')} AND ${uidOf('Ida')}`
export const DEMO_CTTY = -2 // the community the test accounts belong to (defs.inc)
export const EVENT_IDS = [900001, 900099] // ids for the events scenarios set up; those made in the pages come after
const B_UP = 1 // a community's flag bit: running (defs.inc)
const OURS = `uid ${IN} OR uid=${DEMO_CTTY}`
export const OWN: Record<string, string> = { users: OURS, u_photo: OURS, u_company: OURS, admins: OURS, u_relations: `main ${IN} OR other ${IN}` }
const MORE = 'r_boxes sessions r_ips grants reset_codes app_tokens app_codes tx_disputes app_migrations device_trust signin_codes tin_checks tin_log'.split(' ') // all keyed by uid

let copy: Record<string, Rows> | undefined

const query = (c: mysql.Pool | mysql.PoolConnection): Q => async (sql, args = []) => (await c.query(sql, args))[0] as Rows & mysql.ResultSetHeader

/** Queries as PHP's DB user. */
export const phpQ = () => query(phpDb())

export const cgUid = async (q: Q) => { const [r] = await q("SELECT value FROM variable WHERE name = 'cgf_uid'"); return r ? String(unserialize(String(r.value))) : '0' } // PHP's CGID

/**
 * Reset the test accounts. One transaction, so a request left over from the last scenario cannot slip a row in between the deletes and the inserts;
 * tried again if it collides with one.
 */
export async function reset() {
  const db = phpDb()
  copy ??= accountRows()
  for (let i = 1; ; i++) {
    const c = await db.getConnection()
    try {
      await c.beginTransaction()
      await resetIn(query(c), copy)
      await c.commit()
      return
    } catch (er) {
      await c.rollback()
      if (i >= 3) throw er
    } finally { c.release() }
  }
}

/**
 * What resetTestAccts() does once it has its copy: delete the test accounts' transactions (soft first, as db\del does, then for good),
 * invoices (soft), txs2 rows (kept in x_txs2), every row of theirs in OWN and MORE and the changes logged for them, forget the staff alerts sent, then put the copy back, keep Common Good's community running and turn demo off.
 */
async function resetIn(q: Q, rows: Record<string, Rows>) {
  const now = Math.floor(Date.now() / 1000)
  const xids = (await q(`SELECT xid FROM txs WHERE uid1 ${IN} OR uid2 ${IN} UNION SELECT xid FROM txs2 WHERE payee ${IN} AND xid`)).map(r => r.xid)
  if (xids.length) for (const t of ['tx_entries_all', 'tx_hdrs_all']) await q(`UPDATE ${t} SET deleted=? WHERE (deleted IS NULL OR deleted=0) AND xid IN (?)`, [now, xids])
  await q(`INSERT INTO x_txs2 SELECT ? AS deleted, a.* FROM txs2 a WHERE payee ${IN}`, [now])
  await q(`DELETE FROM txs2 WHERE payee ${IN}`)
  await q(`UPDATE tx_requests_all SET deleted=? WHERE (deleted IS NULL OR deleted=0) AND (payee ${IN} OR payer ${IN})`, [now])
  await q(`DELETE h,e FROM tx_hdrs_all h INNER JOIN tx_entries_all e USING (xid) WHERE uid ${IN}`)
  for (const [t, where] of Object.entries(OWN)) await q(`DELETE FROM ${t} WHERE ${where}`)
  for (const t of MORE) await q(`DELETE FROM ${t} WHERE uid ${IN}`)
  await q(`DELETE FROM changes WHERE \`table\`='users' AND rid ${IN}`) // what the accounts' updates logged
  await q(`DELETE FROM tx_timed WHERE \`from\` ${IN} OR \`to\` ${IN}`) // recurring gifts and payments a scenario set up (not in PHP's reset)
  await q(`DELETE FROM r_honors WHERE uid ${IN}`)
  await q(`DELETE FROM r_user_industries WHERE uid ${IN}`)
  await q(`DELETE FROM r_invites WHERE inviter ${IN}`)
  await q(`DELETE FROM r_proxies WHERE person ${IN}`)
  for (const t of ['r_options', 'r_ballots', 'r_sealed_ballots']) await q(`DELETE t FROM ${t} t JOIN r_questions q ON q.id = t.question WHERE q.event >= ?`, [EVENT_IDS[0]])
  await q('DELETE FROM r_questions WHERE event >= ?', [EVENT_IDS[0]])
  await q('DELETE FROM r_events WHERE id >= ?', [EVENT_IDS[0]])
  await q(`DELETE FROM flood WHERE event LIKE 'failed_login_attempt_%' OR event = 'cgpay_tell'`) // the test database only: failed sign-ins (by address, and by account from an address) and node's notices to the staff (5 an hour) would otherwise pile up across scenarios
  await q('DELETE FROM staff_alerts') // the test database only: PHP emails a staff alert only once in 2 days, so a scenario run again would find no email

  for (const [t, ts] of Object.entries(rows)) for (const { ...row } of ts) {
    if (t === 'admins') delete row.id // a counter only, and a row outside the test accounts may hold it by now
    if (t === 'u_relations' && (await q('SELECT 1 FROM u_relations WHERE reid = ?', [row.reid])).length) row.reid = await firstUnused(q, -uidRegion(Number(row.main))) // as PHP: keep the regional id unless another row took it
    await q(`INSERT INTO ${t} SET ?`, [row])
  }
  // cgmembers-frame's feature tests leave accounts of their own (NEWZZB, ...) with the same addresses (b@example.com), and the contact page refuses an address another account has
  const region = -uidRegion(uidOf('Abe')), emails = rows.users.map(r => r.email).filter(Boolean)
  await q(`UPDATE users SET email = NULL WHERE email IN (?) AND uid BETWEEN ? AND ? AND NOT (uid ${IN})`, [emails, region, region + R_REGION_MAX - 1])
  // PHP's setupBasicAccounts() (when it remakes a test DB outside its own test reset) leaves Common Good's community not running, and PHP then refuses every payment and invoice to Common Good
  await q(`UPDATE users c JOIN users g ON g.community = c.uid SET c.flags = c.flags | ${1 << B_UP} WHERE g.uid = ?`, [await cgUid(q)])
  await setVar(q, 'testDemo', 0)
}

/** Set a PHP variable to a whole number, as setV() does (the variable table, and PHP's cached copy of it dropped). */
export async function setVar(q: Q, name: string, v: number) {
  await q('INSERT INTO variable (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)', [name, `i:${v};`])
  await q(`DELETE FROM cache_bootstrap WHERE cid='variables'`)
}

/** Run f in one transaction as PHP's DB user (for the app's own writers, such as acct-data's updateAcct, that take a connection). */
export async function phpTx<T>(f: (c: mysql.PoolConnection) => Promise<T>): Promise<T> {
  const c = await phpDb().getConnection()
  try {
    await c.beginTransaction()
    const r = await f(c)
    await c.commit()
    return r
  } catch (er) {
    await c.rollback()
    throw er
  } finally { c.release() }
}

// PHP's u\firstUnusedId for u_relations.reid: the start of the range if free, else the first free id after a used one.
export async function firstUnused(q: Q, start: number, end = start + R_REGION_MAX - 1) {
  if (!(await q('SELECT 1 FROM u_relations WHERE reid = ?', [start])).length) return start
  const [r] = await q('SELECT t1.reid + 1 AS id FROM u_relations t1 LEFT JOIN u_relations t2 ON t2.reid = t1.reid + 1 WHERE t1.reid BETWEEN ? AND ? AND t2.reid IS NULL ORDER BY t1.reid LIMIT 1', [start, end])
  return r.id
}
