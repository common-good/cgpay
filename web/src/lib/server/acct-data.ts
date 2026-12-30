// The node writer of a member's account record (users). Typed functions that mirror what PHP's Acct::update1 and
// Acct::stepDone do for the same fields (cgmembers/rcredits/classes/acct.class), so PHP and node leave the same data.
// See ~/docs/acct-data-design.md. Writes exactly: users.flags, users.steps, users.risks, users.data, users.secure,
// users.vsecure, the users columns in COLS, and new rows in changes (tests/unit/acct-data.test.ts lists them, so the DB grants can be derived and reviewed).
// Every write runs in a transaction with the row locked (SELECT ... FOR UPDATE); a caller can pass its own connection (inTx)
// to compose several writes in one transaction. Flags, steps and risks change with SQL bit operations.
// Not ported: other fields (they throw), the end of a task (task, member bit and activation stay with PHP, see go-on.ts).

import type { PoolConnection, RowDataPacket } from 'mysql2/promise'
import pool from './db'
import { BITS, DATA_FLDS, MASTER_FLDS, PSECURE_FLDS, REL_FLAGS, R_HIDE_CHANGES, SECURE_FLDS, STEPS, VSECURE_FLDS, bitMask, hasBit, riskNum, stepNum } from '../cg-defs'
import { cry, cryType, decry } from './cry'
import { serialize, serializeBytes, unserialize, type PhpVal } from './phpser'

export class AcctError extends Error {}
export type Conn = PoolConnection
export type Data = { [k: string]: PhpVal }
export type Acct = { uid: number; flags: bigint; steps: bigint; risks: bigint; floor: number; activated: number; state: string; fullName: string; data: Data }

/** Run f in a transaction (commit when it returns, roll back when it throws). */
export async function inTx<T>(f: (c: Conn) => Promise<T>): Promise<T> {
  const c = await pool.getConnection()
  try {
    await c.beginTransaction()
    const r = await f(c)
    await c.commit()
    return r
  } catch (e) {
    await c.rollback()
    throw e
  } finally {
    c.release()
  }
}

const withConn = <T>(c: Conn | undefined, f: (c: Conn) => Promise<T>) => c ? f(c) : inTx(f)

// The plain users columns node writes so far (more join as steps are ported), and the P-encrypted ones.
const COLS = ['fullName', 'name', 'zip', 'state', 'city', 'country', 'latitude', 'longitude', 'source', 'minimum', 'saveWeekly', 'backing', 'backingDate', 'backingNext', 'crumbs', 'signed', 'signedBy', ...PSECURE_FLDS]

// The serialized arrays in users: data is plain, secure and vsecure are S-encrypted. Their fields, as Acct::update1 routes them.
const BLOBS = { data: DATA_FLDS, secure: SECURE_FLDS, vsecure: VSECURE_FLDS }
type Blob = keyof typeof BLOBS
const blobOf = (k: string) => (Object.keys(BLOBS) as Blob[]).find(b => BLOBS[b].includes(k))

export function parseData(s: string | Buffer | null, k: Blob = 'data'): Data {
  if (!s?.length) return {}
  const v = unserialize(k === 'data' ? s : decry('S', s))
  if (Array.isArray(v) && !v.length) return {}
  if (v === null || typeof v !== 'object' || Array.isArray(v) || Buffer.isBuffer(v)) throw new AcctError(`users.${k} is not an array`)
  return v as Data
}

/** The account as the views show it (no lock); undefined if there is none. */
export async function getAcct(uid: number): Promise<Acct | undefined> {
  const [[r]] = await pool.query<RowDataPacket[]>(
    `SELECT CAST(a.flags AS CHAR) flags, CAST(a.steps AS CHAR) steps, CAST(a.risks AS CHAR) risks, a.floor, a.activated, a.data, s.abbreviation state, p.fullName
     FROM accounts a LEFT JOIN upeople p ON p.id = a.id LEFT JOIN r_states s ON s.id = p.state WHERE a.id = ?`, [uid])
  return r && { uid, flags: BigInt(r.flags), steps: BigInt(r.steps), risks: BigInt(r.risks), floor: Number(r.floor), activated: Number(r.activated), state: r.state ?? '', fullName: r.fullName ?? '', data: parseData(r.data) }
}

// secure, vsecure, email and phone are decrypted only when asked for: decrypting needs the keys in config.json.
async function lock(c: Conn, uid: number, blobs: Blob[] = [], want: string[] = []) {
  const [[r]] = await c.query<RowDataPacket[]>(`SELECT CAST(flags AS CHAR) flags, CAST(steps AS CHAR) steps, activated, data, secure, vsecure, ${COLS.map(k => `\`${k}\``).join(', ')} FROM \`users\` WHERE uid = ? FOR UPDATE`, [uid])
  if (!r) throw new AcctError(`no account ${uid}`)
  const blob = (k: 'secure' | 'vsecure') => blobs.includes(k) ? parseData(r[k], k) : {}
  const cols: Data = Object.fromEntries(COLS.map(k => [k, PSECURE_FLDS.includes(k) && r[k] && want.includes(k) ? decry('P', r[k]) : r[k]]))
  return { flags: BigInt(r.flags), steps: BigInt(r.steps), activated: Number(r.activated), data: parseData(r.data), secure: blob('secure'), vsecure: blob('vsecure'), cols }
}

export const secureField = (uid: number, k: string, c?: Conn) => withConn(c, async c => (await lock(c, uid, ['secure'])).secure[k])
export const vsecureField = (uid: number, k: string, c?: Conn) => withConn(c, async c => (await lock(c, uid, ['vsecure'])).vsecure[k]) // still V-encrypted once the account is activated

// What PHP's recordChanges compares and stores: loose numeric equality, and the old and new values as strings,
// an email or phone P-encrypted, a secure field's S-encrypted and a vsecure field's V-encrypted (cryIf). A vsecure field is always logged: PHP compares
// the new value with "(encrypted)" unless an admin holding the V key is signed in, which node never is.
type Val = PhpVal | undefined
type Change = [string, Val, Val, ('P' | 'S' | 'V')?]
const num = (x: Val) => x == null || x === '' || x === false ? 0 : Buffer.isBuffer(x) ? NaN : Number(x)
const same = (a: Val, b: Val) => a === b || (Buffer.isBuffer(a) && Buffer.isBuffer(b) ? a.equals(b) : !Number.isNaN(num(a)) && !Number.isNaN(num(b)) && num(a) === num(b))
const str = (x: Val) => x == null || x === false ? '' : x === true ? '1' : Buffer.isBuffer(x) ? x : String(x)
const truthy = (x: Val) => !(x == null || x === false || x === '' || x === '0' || x === 0) // PHP's (bool)

async function logChanges(c: Conn, uid: number, by: number, rows: Change[]) {
  for (const [field, was, now, t] of rows) {
    if (t !== 'V' && same(was, now)) continue
    const out = (x: Val) => { const v = str(x); return !t || !v.length || cryType(v) === t ? v : cry(t as 'S', v) }
    await c.execute('INSERT INTO `changes` (`table`, rid, created, field, oldValue, newValue, changedBy) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ['users', uid, Math.floor(Date.now() / 1000), field, out(was), out(now), by])
  }
}

/**
 * Change fields of the account, as Acct::update does. For a joint account, the fields kept only in the master (MASTER_FLDS)
 * go to the master (the one with the lower uid), and the slave's are zeroed, except its achMin. The rest go through update1.
 */
export function updateAcct(uid: number, fields: Record<string, Val>, by: number, c?: Conn) {
  return withConn(c, async c => {
    const [[j]] = await c.query<RowDataPacket[]>('SELECT jid, CAST(flags AS CHAR) flags FROM `users` WHERE uid = ?', [uid])
    if ('dob' in fields && j && !hasBit(BigInt(j.flags), 'co')) fields = withDob(fields)
    const jid = Number(j?.jid) || 0, ks = Object.keys(fields).filter(k => MASTER_FLDS.includes(k))
    if (!jid || !ks.length) return update1(uid, fields, by, c)
    const [master, slave] = [Math.min(uid, jid), Math.max(uid, jid)]
    await update1(slave, Object.fromEntries(ks.filter(k => k !== 'achMin').map(k => [k, 0])), by, c)
    const r = await update1(master, Object.fromEntries(ks.map(k => [k, fields[k]])), by, c)
    const rest = Object.fromEntries(Object.entries(fields).filter(([k]) => !ks.includes(k)))
    return Object.keys(rest).length ? update1(uid, rest, by, c) : r
  })
}

const MATURITY = 21, YEAR_SECS = Math.round(12 * 30.4368 * 24 * 3600)

// A person's birth date also sets the birth year (unless given) and the underage bit, as Acct::update1 does. dob: unix time.
function withDob(fields: Record<string, Val>): Record<string, Val> {
  const dob = Number(fields.dob)
  if (!dob) return fields
  const yob = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric' }).format(dob * 1000))
  return { yob, ...fields, underage: Date.now() / 1000 - dob < MATURITY * YEAR_SECS }
}

/**
 * Change fields of the account, as Acct::update1 does: a flag bit name (B_LIST) sets or clears that bit; a data, secure
 * or vsecure field (DATA_FLDS, SECURE_FLDS, VSECURE_FLDS) goes into that serialized array; a column in COLS is written
 * as is (email and phone P-encrypted: give them normalized); anything else throws.
 * Once the account is activated, each vsecure value not yet V-encrypted is (public key only), and setting bankAccount sets
 * the hasBank risk. When the account is ok or activated (or altId is set), each changed field that is not in
 * R_HIDE_CHANGES also gets a row in changes, made by `by` (the signed-in agent's uid).
 */
async function update1(uid: number, fields: Record<string, Val>, by: number, c: Conn) {
  const bits: Record<string, boolean> = {}, blobs: Record<Blob, Data> = { data: {}, secure: {}, vsecure: {} }, cols: Data = {}
  for (const [k, v] of Object.entries(fields)) {
    const b = blobOf(k)
    if (BITS.includes(k)) bits[k] = !!v
    else if (b) blobs[b][k] = v ?? null
    else if (COLS.includes(k)) cols[k] = v ?? null
    else throw new AcctError(`field not supported: ${k}`)
  }
  const r = await lock(c, uid, (Object.keys(blobs) as Blob[]).filter(b => Object.keys(blobs[b]).length), Object.keys(cols))
  const open = hasBit(r.flags, 'ok') || r.activated > 0 || 'altId' in fields
  const log: Change[] = []

  const on = bitMask(...Object.keys(bits).filter(k => bits[k])), off = bitMask(...Object.keys(bits).filter(k => !bits[k]))
  const flags = (r.flags | on) & ~off
  if (flags !== r.flags) {
    await c.execute('UPDATE `users` SET flags = (flags | CAST(? AS UNSIGNED)) & ~CAST(? AS UNSIGNED) WHERE uid = ?', [String(on), String(off), uid])
    log.push(['flags', String(r.flags), String(flags)])
  }
  for (const [k, v] of Object.entries(fields)) { // in the caller's order, as PHP logs them
    const b = blobOf(k)
    if (R_HIDE_CHANGES.includes(k) || BITS.includes(k)) continue
    log.push(b ? [k, r[b][k], v, b === 'data' ? undefined : b === 'secure' ? 'S' : 'V'] : [k, r.cols[k], v, PSECURE_FLDS.includes(k) ? 'P' : undefined])
  }
  const ks = Object.keys(cols)
  if (ks.length) await c.execute(`UPDATE \`users\` SET ${ks.map(k => `\`${k}\` = ?`).join(', ')} WHERE uid = ?`,
    [...ks.map(k => PSECURE_FLDS.includes(k) && cols[k] ? cry('P', str(cols[k])) : cols[k] as string | number | null), uid])
  for (const b of Object.keys(BLOBS) as Blob[]) {
    const now = blobs[b]
    if (!Object.keys(now).length) continue
    const all = { ...now, ...Object.fromEntries(Object.entries(r[b]).filter(([k]) => !(k in now))) } // as PHP: the new values first
    if (b === 'vsecure' && r.activated) for (const [k, v] of Object.entries(all)) if (v !== '' && v != null && cryType(v) !== 'V') all[k] = cry('V', str(v))
    await c.execute(`UPDATE \`users\` SET ${b} = ? WHERE uid = ?`, [b === 'data' ? serialize(all) : cry('S', serializeBytes(all)), uid])
    if (b === 'vsecure' && 'bankAccount' in all) await setRisk(c, uid, 'hasBank', truthy(all.bankAccount))
  }
  if (open) await logChanges(c, uid, by, log)
  return { flags }
}

export const setRisk = (c: Conn, uid: number, k: string, on: boolean) => // risks is not logged in changes (R_HIDE_CHANGES)
  c.execute(`UPDATE \`users\` SET risks = ${on ? 'risks | CAST(? AS UNSIGNED)' : 'risks & ~CAST(? AS UNSIGNED)'} WHERE uid = ?`, [String(1n << BigInt(riskNum(k))), uid])

export const setBit = (uid: number, k: string, on: boolean, by: number, c?: Conn) => updateAcct(uid, { [k]: on }, by, c)

/**
 * Mark a step done forever (its bit in users.steps) and take it out of data.stepsLeft, as Acct::stepDone does.
 * Returns the next step to do (undefined if none). It does not end the task or activate: PHP does that.
 */
export function stepDone(uid: number, step: string, c?: Conn) {
  return withConn(c, async c => {
    const bit = 1n << BigInt(stepNum(step))
    const r = await lock(c, uid)
    const steps = r.steps | bit
    const done = (k: string) => k === step || (STEPS.includes(k) && (steps >> BigInt(stepNum(k)) & 1n) === 1n)
    const left = (Array.isArray(r.data.stepsLeft) ? r.data.stepsLeft : []).filter(k => typeof k === 'string' && !done(k))
    const rest = Object.fromEntries(Object.entries(r.data).filter(([k]) => k !== 'stepsLeft'))
    await c.execute('UPDATE `users` SET steps = steps | CAST(? AS UNSIGNED), data = ? WHERE uid = ?', [String(bit), serialize({ stepsLeft: left, ...rest }), uid])
    return left[0] as string | undefined
  })
}

export function addStep(uid: number, step: string, c?: Conn) {
  return withConn(c, async c => {
    const r = await lock(c, uid)
    const left = (Array.isArray(r.data.stepsLeft) ? r.data.stepsLeft : []).filter((k): k is string => typeof k === 'string')
    if (left.includes(step) || (r.steps >> BigInt(stepNum(step)) & 1n)) return // as PHP's skipStep with a substitute step
    await c.execute('UPDATE `users` SET data = ? WHERE uid = ?', [serialize({ ...r.data, stepsLeft: [...left, step] }), uid])
  })
}

// Undo a step: its done bit cleared and the step put back at the end of data.stepsLeft, so the member does it again
export function reopenStep(uid: number, step: string, c?: Conn) {
  return withConn(c, async c => {
    const r = await lock(c, uid), bit = 1n << BigInt(stepNum(step))
    const left = (Array.isArray(r.data.stepsLeft) ? r.data.stepsLeft : []).filter((k): k is string => typeof k === 'string')
    await c.execute('UPDATE `users` SET steps = steps & ~CAST(? AS UNSIGNED), data = ? WHERE uid = ?', [String(bit), serialize({ ...r.data, stepsLeft: left.includes(step) ? left : [...left, step] }), uid])
  })
}

/**
 * Put a step left to do at the end of data.stepsLeft, as PHP's skipStep does ("Skip for now"), or with drop take it out
 * without doing it, as skipStepLonger does. Never the last step left (AcctError): something must finish the task. Returns the step to do next.
 */
export function skipStep(uid: number, step: string, drop = false, c?: Conn) {
  return withConn(c, async c => {
    const r = await lock(c, uid)
    const left = (Array.isArray(r.data.stepsLeft) ? r.data.stepsLeft : []).filter((k): k is string => typeof k === 'string')
    if (!left.includes(step)) return left[0]
    if (left.length < 2) throw new AcctError('The last step left cannot be skipped: it finishes your account setup.')
    const now = [...left.filter(k => k !== step), ...drop ? [] : [step]]
    await c.execute('UPDATE `users` SET data = ? WHERE uid = ?', [serialize({ ...r.data, stepsLeft: now }), uid])
    return now[0]
  })
}

/** Set or clear a bit (autopay, ...) of an existing relation's flags, as Acct::setRel does. PHP logs no change for it either. */
export function setRelBit(main: number, other: number, k: string, on: boolean, c?: Conn) {
  const i = REL_FLAGS.indexOf(k)
  if (i < 0) throw new AcctError(`no relation bit ${k}`)
  return withConn(c, c => c.execute(`UPDATE u_relations SET flags = ${on ? 'flags | ?' : 'flags & ~?'} WHERE main = ? AND other = ?`, [1 << i, main, other]))
}
