import mysql from 'mysql2/promise'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { uidOf } from './accounts'

// The "initialize" test op done from node: puts the standard test accounts back to their starting state before every scenario,
// as resetTestAccts() in cgmembers rcredits/forms/api.inc does. Making the accounts (makeTestAccounts(): encryption, password,
// photo) stays in PHP: the first reset of a test run asks PHP to initialize, then keeps a copy of the accounts' rows to put back later.
// It writes many tables, so it signs in as PHP's own DB user (config.json, the sibling cgmembers-frame checkout or CG_CONFIG_PATH), not the app's.
type Rows = Record<string, unknown>[]
const [MIN, MAX] = [uidOf('Abe'), uidOf('Ida')]
const IN = `BETWEEN ${MIN} AND ${MAX}`
const DEMO_CTTY = -2 // the community the test accounts belong to (defs.inc)
const OURS = `uid ${IN} OR uid=${DEMO_CTTY}`
const OWN: Record<string, string> = { users: OURS, u_photo: OURS, u_company: OURS, admins: OURS, u_relations: `main ${IN} OR other ${IN}` } // what makeTestAccounts() makes
const MORE = 'r_boxes sessions r_ips grants reset_codes app_tokens app_codes'.split(' ') // what scenarios add (all keyed by uid)

let pool: mysql.Pool | undefined | null
let copy: Record<string, Rows> | undefined

/** PHP's DB connection, or null when its config.json is not where we look (then the tests use PHP's initialize). */
function phpDb() {
  if (pool !== undefined) return pool
  const path = process.env.CG_CONFIG_PATH ?? resolve(process.cwd(), '../../cg/config/config.json')
  let c
  try { c = JSON.parse(readFileSync(path, 'utf8')).db } catch { return pool = null }
  if (process.env.DB_NAME && c.name !== process.env.DB_NAME) throw new Error(`${path} uses database ${c.name}, but DB_NAME is ${process.env.DB_NAME}`)
  return pool = mysql.createPool({ host: process.env.DB_HOST ?? '127.0.0.1', port: Number(c.port ?? 3306), user: c.user, password: c.pass, database: c.name,
    dateStrings: true, supportBigNumbers: true, bigNumberStrings: true, multipleStatements: false })
}

type Q = (sql: string, args?: unknown[]) => Promise<Rows & mysql.ResultSetHeader>
const query = (c: mysql.Pool | mysql.PoolConnection): Q => async (sql, args = []) => (await c.query(sql, args))[0] as Rows & mysql.ResultSetHeader

/**
 * Reset the test accounts from node. Returns false when node cannot (no PHP config, no copy yet, or a relation id is taken): the caller asks PHP.
 * One transaction, so a request left over from the last scenario cannot slip a row in between the deletes and the inserts; tried again if it collides with one.
 */
export async function reset(): Promise<boolean> {
  if (!phpDb() || !copy) return false
  if ((await query(pool!)(`SELECT 1 FROM u_relations WHERE reid IN (?) AND NOT (${OWN.u_relations})`, [copy.u_relations.map(r => r.reid).concat(0)])).length) return false
  for (let i = 1; ; i++) {
    const c = await pool!.getConnection()
    try {
      await c.beginTransaction()
      await resetIn(query(c), copy)
      await c.commit()
      return true
    } catch (er) {
      await c.rollback()
      if (i >= 3) throw er
    } finally { c.release() }
  }
}

async function resetIn(q: Q, copy: Record<string, Rows>) {
  const now = Math.floor(Date.now() / 1000)
  const xids = (await q(`SELECT xid FROM txs WHERE uid1 ${IN} OR uid2 ${IN} UNION SELECT xid FROM txs2 WHERE payee ${IN} AND xid`)).map(r => r.xid)
  if (xids.length) for (const t of ['tx_entries_all', 'tx_hdrs_all']) await q(`UPDATE ${t} SET deleted=? WHERE (deleted IS NULL OR deleted=0) AND xid IN (?)`, [now, xids])
  await q(`INSERT INTO x_txs2 SELECT ? AS deleted, a.* FROM txs2 a WHERE payee ${IN}`, [now])
  await q(`DELETE FROM txs2 WHERE payee ${IN}`)
  await q(`UPDATE tx_requests_all SET deleted=? WHERE (deleted IS NULL OR deleted=0) AND (payee ${IN} OR payer ${IN})`, [now])
  await q(`DELETE h,e FROM tx_hdrs_all h INNER JOIN tx_entries_all e USING (xid) WHERE uid ${IN}`)
  for (const [t, where] of Object.entries(OWN)) await q(`DELETE FROM ${t} WHERE ${where}`)
  for (const t of MORE) await q(`DELETE FROM ${t} WHERE uid ${IN}`)

  for (const [t, rows] of Object.entries(copy)) for (const { ...row } of rows) {
    if (t === 'admins') delete row.id // a counter only, and a row outside the test accounts may hold it by now
    await q(`INSERT INTO ${t} SET ?`, [row])
  }
  if ((await q(`UPDATE variable SET value='i:0;' WHERE name='testDemo' AND value<>'i:0;'`)).affectedRows) await q(`DELETE FROM cache_bootstrap WHERE cid='variables'`)
}

/** Keep a copy of the accounts' rows, just after PHP has put them back (so node can do it from then on). */
export async function keepCopy() {
  if (!phpDb()) return
  copy = {}
  for (const [t, where] of Object.entries(OWN)) copy[t] = await query(pool!)(`SELECT * FROM ${t} WHERE ${where}`)
}
