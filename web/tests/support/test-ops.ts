import { uidOf } from './accounts'
import { uidRegion } from '../../src/lib/server/acct-ids'
import { setVar, type Q } from './test-reset'

// Test ops done from node instead of PHP's test endpoint (testops() in cgmembers rcredits/forms/api.inc), as PHP does them.
type Rows = Record<string, unknown>[]
const [MIN, MAX] = [uidOf('Abe'), uidOf('Ida')]
const IN = `BETWEEN ${MIN} AND ${MAX}`
const B_MFA = 13, B_CO = 6 // defs.inc
const SIGNUPS = `uid BETWEEN ${-uidRegion(MIN)} AND ${MIN - 1} AND NOT (flags & ${1 << B_CO}) <> 0` // new personal accounts get the first free uids of the test accounts' region
const WHERES: Record<string, string> = {
  txs: `uid1 ${IN} AND uid2 ${IN} ORDER BY xid`, grants: `uid ${IN} ORDER BY id`, tx_requests: `payer ${IN} AND payee ${IN} ORDER BY nvid`,
  app_tokens: `uid ${IN} ORDER BY id`, app_migrations: `uid ${IN} ORDER BY id`, users: `uid ${IN} ORDER BY uid`, txs2: `payee ${IN} ORDER BY txid`, tx_disputes: `uid ${IN} ORDER BY id`,
  changes: `\`table\`='users' AND rid ${IN} ORDER BY id`
}

const FIELDS: Record<string, string> = { txs2: 'txid,amount,payee,created,completed,deposit,channel,xid', users: 'uid,name,fullName,flags,steps,data,activated,tickle,floor,balance' } // not the encrypted columns: they are not JSON-safe

/** The test accounts' records in a table, as PHP's "rows" op gives them: txs calls actorId actorUid, and txs2 and users leave out their encrypted columns. */
export async function rows(q: Q, table: string): Promise<Rows> {
  if (!WHERES[table]) throw new Error(`test op rows: no table "${table}". Can read: ${Object.keys(WHERES).join(', ')}.`)
  const fields = FIELDS[table] ?? '*'
  const rs = await q(`SELECT ${fields} FROM ${table} WHERE ${WHERES[table]}`)
  return table === 'txs' ? rs.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k === 'actorId' ? 'actorUid' : k, v]))) : rs
}

export async function clearSignups(q: Q) {
  const uids = (await q(`SELECT uid FROM users WHERE ${SIGNUPS}`)).map(r => r.uid)
  if (!uids.length) return
  for (const t of 'sessions r_boxes app_tokens app_codes app_migrations device_trust users'.split(' ')) await q(`DELETE FROM ${t} WHERE uid IN (?)`, [uids])
  await q('DELETE FROM u_relations WHERE main IN (?) OR other IN (?)', [uids, uids])
}

export async function mfaOn(q: Q, uid: number) {
  if (!(uid >= MIN && uid <= MAX)) throw new Error(`test op mfaOn: ${uid} is not a test account`)
  await q('UPDATE users SET flags = flags | ? WHERE uid = ?', [1 << B_MFA, uid])
}

export const demo = (q: Q, on: boolean) => setVar(q, 'testDemo', on ? 1 : 0)
