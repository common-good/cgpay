// IRS TIN Matching of members' SSNs (irs.ts). A check waits in tin_checks (the SSN and legal name S-encrypted, only until the IRS
// answers) and is sent at once when the member types the SSN (signup, retype), or by the daily run (daily(): the ones the IRS did
// not answer, then the backfill of existing members, up to IRS_DAILY_MAX sends a day). Or it goes into a bulk file that staff
// upload by hand (bulkFile), and its answer comes back in the IRS's result file (bulkResult).
// The IRS's rules: never send the same name and SSN twice, and one SSN repeated 5 times in 24 hours locks out all our TIN Matching
// for 96 hours. So tin_log keeps a keyed hash (never the SSN) of each pair sent, and node sends one SSN, or for one member, at most
// PER_DAY times a day. The answer goes into ssnData.irs. By law (26 USC 3406(f), 26 CFR 31.3406(j)-1(c)) it serves only to get a
// correct SSN: the staff are told and the member is asked to correct it; no risk is set and nothing about the account changes.

import { createHmac } from 'node:crypto'
import type { RowDataPacket } from 'mysql2'
import { env } from '$env/dynamic/private'
import pool from './db'
import { insert, remove, update } from './data'
import { cry, decry } from './cry'
import { inTx, reopenStep, secureField, stepDone, updateAcct, type Data } from './acct-data'
import { IrsDown, irsOn, sorMessages, tinMatch } from './irs'
import { tellAdmin, tellMember } from './php-tell'

export type How = 'signup' | 'retype' | 'backfill'
export type Item = { uid: number, ssn: string, name: string }
type Row = { uid: number, pair: string, how: How, status: 'wait' | 'bulk', tries: number }

const DAY = 86400, PER_DAY = 2, TELL_AFTER = 5
const BACKOFF = [3600, DAY, DAY, 2 * DAY, 3 * DAY] // after each try the IRS did not answer
export const MATCH = [0, 6, 8], WRONG = [1, 2, 3, 7] // 4 and 5 are faults on our side
export const CODES = ['match', 'SSN missing or not 9 digits', 'SSN not issued', 'name and SSN do not match', 'invalid request', 'duplicate request', 'match', 'matched an EIN only', 'match']

const now = () => Math.floor(Date.now() / 1000)
const mac = (s: string) => createHmac('sha256', env.PHP_SSO_SECRET ?? '').update(`tin:${s}`).digest('hex')

// The name as the IRS takes it: letters, digits, spaces, hyphens and ampersands, at most 40 characters
export const irsName = (name: string) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9 &-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40)
export const pairHash = (ssn: string, name: string) => mac(`${ssn};${irsName(name).toUpperCase()}`)
const tinHash = (ssn: string) => mac(ssn)

const seal = (ssn: string, name: string) => cry('S', JSON.stringify({ ssn, name })).toString('base64')
const unseal = (pair: string) => JSON.parse(decry('S', Buffer.from(pair, 'base64')).toString()) as { ssn: string, name: string }

const rows = async <T>(sql: string, args: unknown[] = []) => (await pool.query<RowDataPacket[]>(sql, args))[0] as T[]
const one = async (sql: string, args: unknown[] = []) => Number(Object.values((await rows<Record<string, unknown>>(sql, args))[0] ?? {})[0] ?? 0)
const answered = async (h: string) => (await rows<{ code: number }>("SELECT code FROM tin_log WHERE kind='sent' AND hash=? AND code IS NOT NULL LIMIT 1", [h]))[0]?.code
const sentToday = (k: 'tinHash' | 'uid', v: string | number) => one(`SELECT COUNT(*) FROM tin_log WHERE kind='sent' AND \`${k}\`=? AND created>?`, [v, now() - DAY])

/** Put a check in the queue, in place of any the member has waiting (bulk: it is in a bulk file, for its result). */
export async function queueCheck(uid: number, ssn: string, name: string, how: How, status: Row['status'] = 'wait') {
  await remove('tin_checks', { uid })
  await insert('tin_checks', { uid, pair: seal(ssn, name), how, status, tries: 0, nextAt: now(), created: now() })
}

/** Queue a check and send it in the background (the member does not wait on the IRS). Nothing while TIN Matching is off. */
export async function checkSoon(uid: number, ssn: string, name: string, how: How = 'signup') {
  if (!irsOn()) return
  await queueCheck(uid, ssn, name, how)
  void sendDue(uid).catch(e => console.error('[tin-check]', e))
}

/**
 * Send the checks that are due, the member's (uid) or any (up to max, sign-ups before the backfill), stopping when the IRS
 * does not answer. Returns how many were sent, put off to tomorrow (a cap), found answered before, or not answered.
 */
export async function sendDue(uid?: number, max = 1) {
  const due = await rows<Row>(`SELECT * FROM tin_checks WHERE status='wait' AND nextAt<=? ${uid ? 'AND uid=?' : ''} ORDER BY how='backfill', nextAt LIMIT ?`, [now(), ...uid ? [uid] : [], max])
  const n = { sent: 0, later: 0, old: 0, down: 0 }
  for (const r of due) if (n[await sendOne(r)]++, n.down) break
  return n
}

async function sendOne(r: Row): Promise<'sent' | 'later' | 'old' | 'down'> {
  const { ssn, name } = unseal(r.pair), h = pairHash(ssn, name), th = tinHash(ssn)
  const old = await answered(h)
  if (old !== undefined) return await finish(r, old, name), 'old'
  if (await sentToday('tinHash', th) >= PER_DAY || await sentToday('uid', r.uid) >= PER_DAY) {
    await update('tin_checks', { nextAt: now() + DAY }, { uid: r.uid, pair: r.pair })
    return 'later'
  }
  const { insertId } = await insert('tin_log', { kind: 'sent', hash: h, tinHash: th, uid: r.uid, created: now() })
  let code: number
  try {
    code = await tinMatch(ssn, irsName(name))
  } catch (e) {
    if (!(e instanceof IrsDown)) throw e
    const tries = r.tries + 1
    await update('tin_checks', { tries, nextAt: now() + BACKOFF[Math.min(tries, BACKOFF.length) - 1] }, { uid: r.uid, pair: r.pair })
    if (tries === TELL_AFTER) await tellAdmin(`IRS TIN Matching has not answered after ${tries} tries (${e.message})`.slice(0, 200), 'verifyid', r.uid)
    return 'down'
  }
  await update('tin_log', { code }, { id: insertId })
  await finish(r, code, name)
  return 'sent'
}

async function finish(r: Row, code: number, name: string) {
  await record(r.uid, code, irsName(name), r.how)
  await remove('tin_checks', { uid: r.uid, pair: r.pair }) // unless the member typed another SSN meanwhile
}

/**
 * Record the IRS's answer in ssnData.irs. A match: the ssn step is done. No match, not issued or a bad SSN: the staff are
 * told, and the ssn step reopens with a notice to the member to correct the name or SSN. A fault on our side: the staff are told.
 */
export async function record(uid: number, code: number, name: string, how: How) {
  await inTx(async c => {
    const d = (await secureField(uid, 'ssnData', c) ?? {}) as Data
    await updateAcct(uid, { ssnData: { ...d, irs: { code, at: now(), name, how } } }, uid, c)
    if (MATCH.includes(code)) await stepDone(uid, 'ssn', c)
    if (WRONG.includes(code)) await reopenStep(uid, 'ssn', c)
  })
  if (MATCH.includes(code)) return
  await tellAdmin(`IRS TIN Matching: ${CODES[code]} (code ${code})${WRONG.includes(code) ? '; the member is asked to correct it' : ''}`, 'verifyid', uid)
  if (WRONG.includes(code)) await tellMember(uid, 'tin mismatch')
}

let running = false

/** The daily run: due checks (up to IRS_DAILY_MAX sends in 24 hours), then the IRS mailbox. One at a time. */
export async function daily() {
  if (!irsOn()) return { off: true }
  if (running) return { running: true }
  running = true
  try {
    const room = Number(env.IRS_DAILY_MAX || 500) - await one("SELECT COUNT(*) FROM tin_log WHERE kind='sent' AND created>?", [now() - DAY])
    return { ...room > 0 ? await sendDue(undefined, room) : { sent: 0, later: 0, old: 0, down: 0 }, sor: await sorRead() }
  } finally {
    running = false
  }
}

// Tell the staff about each new message in our SOR mailbox (once each), and record the results of a bulk file that came in one.
async function sorRead() {
  let ms
  try {
    ms = await sorMessages()
  } catch (e) {
    if (e instanceof IrsDown) return -1
    throw e
  }
  let n = 0
  for (const m of ms) {
    const h = mac(`sor:${m.id}`)
    if (await one("SELECT COUNT(*) FROM tin_log WHERE kind='sor' AND hash=?", [h])) continue
    await insert('tin_log', { kind: 'sor', hash: h, created: now() })
    const got = m.text ? await bulkResult(m.text) : null
    await tellAdmin(`New message in our IRS mailbox: ${m.subject}${got ? ` (bulk results: ${got.recorded} recorded, ${got.skipped} skipped)` : ''}`.slice(0, 200), 'verifyid', 0)
    n++
  }
  return n
}

/**
 * The text of a bulk TIN Matching file for these members (the IRS's format: TIN type;TIN;name;account number, our account
 * number being the uid), each queued as in a bulk file so the API leaves it alone. A pair the IRS has answered before is left out.
 */
export async function bulkFile(items: Item[]) {
  const lines = []
  for (const { uid, ssn, name } of items) {
    if (await answered(pairHash(ssn, name)) !== undefined) continue
    await queueCheck(uid, ssn, name, 'backfill', 'bulk')
    lines.push(`2;${ssn};${irsName(name)};${uid}`)
  }
  return lines.join('\r\n') // the IRS wants no line end after the last line
}

/** Record the IRS's bulk result file: each line as we sent it, plus the answer code. A line that fits no check in a bulk file is skipped. */
export async function bulkResult(text: string) {
  let recorded = 0, skipped = 0
  for (const line of text.split(/\r?\n/).map(s => s.trim()).filter(Boolean)) {
    const f = line.split(';').map(s => s.trim()), uid = Number(f[3]), code = f.at(-1) ?? ''
    const [r] = uid && f.length >= 5 && /^[0-8]$/.test(code) ? await rows<Row>("SELECT * FROM tin_checks WHERE uid=? AND status='bulk'", [uid]) : []
    const p = r && unseal(r.pair)
    if (!p || p.ssn !== f[1] || irsName(p.name).toUpperCase() !== f[2].toUpperCase()) { skipped++; continue }
    await insert('tin_log', { kind: 'sent', hash: pairHash(p.ssn, p.name), tinHash: tinHash(p.ssn), uid, code: Number(code), created: now() })
    await finish(r, Number(code), p.name)
    recorded++
  }
  return { recorded, skipped }
}

/** How the queue stands, for the admin page. */
export async function queueStatus() {
  const q = await rows<{ how: string, status: string, n: number }>('SELECT how, status, COUNT(*) n FROM tin_checks GROUP BY how, status')
  return { on: irsOn(), queued: q.map(r => ({ ...r, n: Number(r.n) })), sentToday: await one("SELECT COUNT(*) FROM tin_log WHERE kind='sent' AND created>?", [now() - DAY]) }
}
