// The community's democratic events and their results, read only. Voting, grading and event editing are still PHP's
// (cgmembers/rcredits/forms/events.inc). Mirrors formEvents there: who may look, which event is current, whose history shows.

import type { RowDataPacket } from 'mysql2'
import pool from './db'
import { stepIsDone } from './steps'
import type { Acct } from './acct-data'
import { A_LIST, hasBit, taskSteps } from '../cg-defs'

const UID_SUPER = 1 // defs.inc: has every admin permission

export type EventType = 'I' | 'V' | 'G' | 'P' // in person, vote, grade proposals, request for proposals
export type CtEvent = { id: number, type: EventType, event: string, details: string, start: number, end: number }

export const toEvent = (r: RowDataPacket): CtEvent => ({ id: Number(r.id), type: r.type, event: r.event ?? '', details: r.details ?? '', start: Number(r.start), end: Number(r.end) })
const now = () => Math.floor(Date.now() / 1000)

/** PHP's $mya->vote: the account is ok and every step of the "vote" task is done. */
export const isVoter = (a: Acct) => hasBit(a.flags, 'ok') && taskSteps('vote').every(k => stepIsDone(a, k))

export async function cttyOf(uid: number) {
  const [[r]] = await pool.query<RowDataPacket[]>('SELECT a.community id, p.fullName FROM accounts a LEFT JOIN upeople p ON p.id = a.community WHERE a.id = ?', [uid])
  return { id: Number(r?.id ?? 0), name: String(r?.fullName ?? '') }
}

/** The agent holds this admin permission, while acting for an admin account (PHP's adminCan). */
export async function adminCan(a: Acct, agent: number, k: string) {
  if (!hasBit(a.flags, 'admin')) return false
  if (agent === UID_SUPER) return true
  const [[r]] = await pool.query<RowDataPacket[]>('SELECT CAST(can AS CHAR) can FROM admins WHERE uid = ?', [agent])
  return (BigInt(r?.can ?? 0) >> BigInt(A_LIST.indexOf(k)) & 1n) === 1n
}

/** What the democracy page shows. why says why this account cannot vote or grade in the open event ('' if it can). */
export async function eventsView(a: Acct, agent: number) {
  const ctty = await cttyOf(a.uid)
  if (!isVoter(a)) return { ctty: ctty.name, voter: false as const }
  const [rows] = await pool.query<RowDataPacket[]>('SELECT * FROM r_events WHERE ctty = ? ORDER BY end DESC, id DESC', [ctty.id])
  const all = rows.map(toEvent), t = now(), coming = all.filter(e => e.end > t).reverse()
  const why = hasBit(a.flags, 'co') ? 'co' : a.uid !== agent ? 'other' : ''
  return { ctty: ctty.name, voter: true as const, now: t, current: coming[0] ?? null, coming: coming.slice(1), past: all.filter(e => e.end <= t), why, agent, admin: await adminCan(a, agent, 'manageVote') }
}

/** A past vote of the account's own community, with each question's result as PHP stored it (HTML; '' if never tallied); null if there is none. */
export async function resultsView(a: Acct, eid: number) {
  if (!isVoter(a)) return null
  const ctty = await cttyOf(a.uid)
  const [[r]] = await pool.query<RowDataPacket[]>("SELECT * FROM r_events WHERE id = ? AND ctty = ? AND type = 'V' AND end <= ?", [eid, ctty.id, now()])
  if (!r) return null
  const [qs] = await pool.query<RowDataPacket[]>('SELECT text, result FROM r_questions WHERE event = ? ORDER BY id', [eid])
  return { ctty: ctty.name, event: toEvent(r), questions: qs.map(q => ({ text: String(q.text ?? ''), result: String(q.result ?? '') })) }
}
