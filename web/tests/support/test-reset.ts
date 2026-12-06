import mysql from 'mysql2/promise'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { uidOf } from './accounts'
import { accountRows } from './test-accounts'

// The "initialize" test op done from node: puts the standard test accounts back to their starting state before every scenario,
// as resetTestAccts() in cgmembers rcredits/forms/api.inc does, from the rows makeTestAccounts() makes (test-accounts.ts).
// It writes many tables, so it signs in as PHP's own DB user (config.json of the cgmembers-frame checkout beside this one, or CG_CONFIG_PATH), not the app's.
type Rows = Record<string, unknown>[]
export type Q = (sql: string, args?: unknown[]) => Promise<Rows & mysql.ResultSetHeader>
const IN = `BETWEEN ${uidOf('Abe')} AND ${uidOf('Ida')}`
const DEMO_CTTY = -2 // the community the test accounts belong to (defs.inc)
const OURS = `uid ${IN} OR uid=${DEMO_CTTY}`
export const OWN: Record<string, string> = { users: OURS, u_photo: OURS, u_company: OURS, admins: OURS, u_relations: `main ${IN} OR other ${IN}` }
const MORE = 'r_boxes sessions r_ips grants reset_codes app_tokens app_codes tx_disputes app_migrations device_trust'.split(' ') // all keyed by uid

let pool: mysql.Pool | undefined | null
let copy: Record<string, Rows> | undefined

// null when PHP's config.json is not there: then PHP does every reset.
/** cgmembers-frame's config.json: CG_CONFIG_PATH, or the checkout beside this one. */
export const cgConfigPath = () => process.env.CG_CONFIG_PATH ?? resolve(process.cwd(), '../../cg/config/config.json')

function phpDb() {
  if (pool !== undefined) return pool
  const path = cgConfigPath()
  let c: Record<string, string>
  try { c = JSON.parse(readFileSync(path, 'utf8')).db } catch { return pool = null }
  if (process.env.DB_NAME && c.name !== process.env.DB_NAME) throw new Error(`${path} uses database ${c.name}, but DB_NAME is ${process.env.DB_NAME}`)
  const host = c.host === 'localhost' ? '127.0.0.1' : c.host // node may take localhost as ::1, where MariaDB often does not listen
  return pool = mysql.createPool({ host, port: Number(c.port ?? 3306), user: c.user, password: c.pass, database: c.name, dateStrings: true, supportBigNumbers: true, bigNumberStrings: true })
}

const query = (c: mysql.Pool | mysql.PoolConnection): Q => async (sql, args = []) => (await c.query(sql, args))[0] as Rows & mysql.ResultSetHeader

/** Queries as PHP's DB user, or null when node cannot (no config.json, or TEST_OPS=php): then the tests ask PHP's test endpoint. */
export const phpQ = () => { const db = process.env.TEST_OPS === 'php' ? null : phpDb(); return db && query(db) }

/**
 * Reset the test accounts from node. Returns false when node cannot (no PHP config, TEST_OPS=php, or a relation id is taken): the caller asks PHP.
 * One transaction, so a request left over from the last scenario cannot slip a row in between the deletes and the inserts; tried again if it collides with one.
 */
export async function reset(): Promise<boolean> {
  const db = process.env.TEST_OPS === 'php' ? null : phpDb()
  if (!db) return false
  copy ??= accountRows()
  const reids = copy.u_relations.map(r => r.reid).concat(0)
  if ((await query(db)(`SELECT 1 FROM u_relations WHERE reid IN (?) AND NOT (${OWN.u_relations})`, [reids])).length) return false
  for (let i = 1; ; i++) {
    const c = await db.getConnection()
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

/**
 * What resetTestAccts() does once it has its copy: delete the test accounts' transactions (soft first, as db\del does, then for good),
 * invoices (soft), txs2 rows (kept in x_txs2), every row of theirs in OWN and MORE and the changes logged for them, then put the copy back and turn demo off.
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

  for (const [t, ts] of Object.entries(rows)) for (const { ...row } of ts) {
    if (t === 'admins') delete row.id // a counter only, and a row outside the test accounts may hold it by now
    await q(`INSERT INTO ${t} SET ?`, [row])
  }
  await setVar(q, 'testDemo', 0)
}

/** Set a PHP variable to a whole number, as setV() does (the variable table, and PHP's cached copy of it dropped). */
export async function setVar(q: Q, name: string, v: number) {
  await q('INSERT INTO variable (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)', [name, `i:${v};`])
  await q(`DELETE FROM cache_bootstrap WHERE cid='variables'`)
}

/** Run f in one transaction as PHP's DB user (for the app's own writers, such as acct-data's updateAcct, that take a connection). */
export async function phpTx<T>(f: (c: mysql.PoolConnection) => Promise<T>): Promise<T> {
  const c = await phpDb()!.getConnection()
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

/** Forget the copy kept from PHP's accounts: the next reset builds them from the spec (test-accounts.ts). */
export const forgetCopy = () => { copy = undefined }

export async function keepCopy() {
  const db = phpDb()
  if (!db) return
  copy = {}
  for (const [t, where] of Object.entries(OWN)) copy[t] = await query(db)(`SELECT * FROM ${t} WHERE ${where}`)
}
