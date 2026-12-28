// Counting a vote once it has ended, and showing the result. Replaces cgmembers rvote/rvote-results.inc: each question is counted once,
// with the proxies as they are then, and the result is kept in r_questions.result as JSON (PHP's older results are HTML, shown as they are).

import type { RowDataPacket } from 'mysql2'
import pool from './db'
import { update } from './data'
import { ballotId, unseal, type Said } from './sealed'
import { secret } from './ballots'
import { cttyOf, isVoter, toEvent } from './democracy'
import type { Acct } from './acct-data'
import { bitMask } from '../cg-defs'
import { VETO_PCT } from '../democracy'
import { BLANK, represent, tallyBudget, tallyChoice, tallyRange, tallyYesNo, weights, type Ballot, type Option } from '../tally'

type Comment = { text: string, veto: boolean }
/** voters: everyone counted, direct: those who voted themselves, unread: ballots that could not be read. The last fields depend on the type of question. */
export type Result = {
  type: string, voters: number, direct: number, unread: number, comments: Record<number, Comment[]>
  choice?: ReturnType<typeof tallyChoice>, budget?: ReturnType<typeof tallyBudget>, range?: ReturnType<typeof tallyRange>, yesNo?: ReturnType<typeof tallyYesNo>
}

/** Each person's choice of proxy and alternate, in a community. */
async function proxyChoices(ctty: number) {
  const [rows] = await pool.query<RowDataPacket[]>(`SELECT p.person, p.proxy, p.priority FROM r_proxies p JOIN accounts a ON a.id = p.person WHERE a.community = ? AND a.flags & ${bitMask('ok')} AND NOT a.flags & ${bitMask('co')} AND p.priority IN (1, 2)`, [ctty])
  const choices = new Map<number, number[]>()
  for (const r of rows) {
    const c = choices.get(Number(r.person)) ?? [0, 0]
    c[Number(r.priority) - 1] = Number(r.proxy)
    choices.set(Number(r.person), c)
  }
  return choices
}

/** Everyone's own ballot on a question that can be found and read, and how many cannot (voters whose account number changed since, or another secret). */
async function ballotsOn(question: number) {
  const [who] = await pool.query<RowDataPacket[]>('SELECT DISTINCT voter FROM r_ballots WHERE question = ? AND proxy = voter', [question])
  const [sealed] = await pool.query<RowDataPacket[]>('SELECT id, votes FROM r_sealed_ballots WHERE question = ?', [question])
  const by = new Map(sealed.map(r => [String(r.id), String(r.votes)])), res: { id: string, voter: number, votes: Said[] }[] = []
  for (const { voter } of who) {
    const id = ballotId(secret(), question, Number(voter)), votes = by.get(id)
    try { if (votes) res.push({ id, voter: Number(voter), votes: unseal(secret(), id, votes) }) } catch { /* it stays out of res */ }
  }
  return { ballots: res.sort((a, b) => a.id < b.id ? -1 : 1), unread: who.length - res.length } // by code, which says nothing about who or when
}

/** Count one question. choices: from proxyChoices. */
export function count(q: { type: string, budget: number, minVeto: number }, options: Option[], cast: { voter: number, votes: Said[] }[], choices: Map<number, number[]>, unread = 0): Result {
  const by = represent(cast.map(b => b.voter), choices), w = weights(by)
  const ballots = cast.map((b): Ballot => ({ voter: b.voter, weight: w.get(b.voter)!, votes: b.votes }))
  const comments = Object.fromEntries(options.map(o => [o.id, cast.flatMap(b => b.votes.filter(v => v.option === o.id && v.text).map(v => ({ text: v.text!, veto: !!v.veto }))).sort((a, b) => a.text < b.text ? -1 : 1)])) // not in the order of the ballots
  const more = q.type === 'M' ? { choice: tallyChoice(options, ballots) } : q.type === 'B' ? { budget: tallyBudget(options, ballots, q.budget, q.minVeto) }
    : q.type === 'R' ? { range: tallyRange(ballots, q.minVeto) } : q.type === 'Y' ? { yesNo: tallyYesNo(ballots) } : {}
  return { type: q.type, voters: by.size, direct: cast.length, unread, comments, ...more }
}

/** Count one question of a vote that has ended and keep the result, unless someone else just did. */
async function countQuestion(q: RowDataPacket) {
  const [os] = await pool.query<RowDataPacket[]>('SELECT * FROM r_options WHERE question = ? ORDER BY displayOrder, id', [q.id])
  const options = os.map((o): Option => ({ id: Number(o.id), min: Number(o.minimum), max: Number(o.maximum), mandatory: !!o.mandatory }))
  const { ballots, unread } = await ballotsOn(Number(q.id))
  if (!ballots.length) throw new Error('none of the ballots can be read: is VOTE_SECRET the one they were cast with?')
  const res = count({ type: q.type, budget: Number(q.budget), minVeto: q.minVeto === null ? VETO_PCT / 100 : Number(q.minVeto) }, options, ballots, await proxyChoices(Number(q.ctty)), unread)
  await update('r_questions', { result: JSON.stringify(res) }, { id: Number(q.id), result: null })
}

/** Count every question of the votes that have ended (in one community, or all) and have ballots but no result yet. Returns how many were counted and how many could not be. */
export async function closeVotes(ctty?: number) {
  const [qs] = await pool.query<RowDataPacket[]>(
    `SELECT q.id, q.type, q.budget, q.minVeto, e.ctty FROM r_questions q JOIN r_events e ON e.id = q.event
     WHERE e.type = 'V' AND e.end <= ? AND q.result IS NULL AND q.id IN (SELECT question FROM r_sealed_ballots) ${ctty ? 'AND e.ctty = ?' : ''}`, [Math.floor(Date.now() / 1000), ...ctty ? [ctty] : []])
  let failed = 0
  for (const q of qs) await countQuestion(q).catch(e => { failed++; console.error(`[vote-count] question ${q.id}`, e) })
  return { counted: qs.length - failed, failed }
}

const CODE = 12 // characters of a ballot's code to show

/** The code by which a voter finds their own ballot in the list, or null if they did not vote on this question. */
export async function myCode(question: number, uid: number) {
  const id = ballotId(secret(), question, uid), [[r]] = await pool.query<RowDataPacket[]>('SELECT 1 FROM r_sealed_ballots WHERE id = ?', [id])
  return r ? id.slice(0, CODE) : null
}

/** A past vote of the account's own community, or null if there is none. */
async function pastVote(a: Acct, eid: number) {
  if (!isVoter(a)) return null
  const ctty = await cttyOf(a.uid)
  const [[r]] = await pool.query<RowDataPacket[]>("SELECT * FROM r_events WHERE id = ? AND ctty = ? AND type = 'V' AND end <= ?", [eid, ctty.id, Math.floor(Date.now() / 1000)])
  return r ? { ctty, event: toEvent(r) } : null
}

const optionsOf = async (question: number) => (await pool.query<RowDataPacket[]>('SELECT id, text, minimum, maximum FROM r_options WHERE question = ? ORDER BY displayOrder, id', [question]))[0]
  .map(o => ({ id: Number(o.id), text: String(o.text ?? ''), min: Number(o.minimum), max: Number(o.maximum) }))

/** The results of a past vote. Each question has its count (result), or what PHP stored (html); cast says there are votes that were not counted. */
export async function resultsView(a: Acct, eid: number) {
  const v = await pastVote(a, eid)
  if (!v) return null
  await closeVotes(v.ctty.id)
  const [qs] = await pool.query<RowDataPacket[]>('SELECT q.*, EXISTS(SELECT 1 FROM r_ballots b WHERE b.question = q.id) cast, EXISTS(SELECT 1 FROM r_sealed_ballots s WHERE s.question = q.id) sealed FROM r_questions q WHERE event = ? ORDER BY id', [eid])
  const questions = await Promise.all(qs.map(async q => {
    const stored = String(q.result ?? ''), result = stored.startsWith('{') ? JSON.parse(stored) as Result : null, id = Number(q.id)
    return { id, text: String(q.text ?? ''), budget: Number(q.budget), options: await optionsOf(id), result, html: result ? '' : stored, cast: !!Number(q.cast), sealed: !!Number(q.sealed), code: result ? await myCode(id, a.uid) : null }
  }))
  return { ctty: v.ctty.name, event: v.event, questions }
}

/** Every ballot on a counted question, by code. How many people each one voted for stays out, because it could tell whose it is. */
export async function ballotsView(a: Acct, eid: number, qid: number) {
  const v = await pastVote(a, eid)
  const [[q]] = v ? await pool.query<RowDataPacket[]>("SELECT text, type FROM r_questions WHERE id = ? AND event = ? AND result LIKE '{%'", [qid, eid]) : [[]]
  if (!v || !q) return null
  const ballots = (await ballotsOn(qid)).ballots.map(b => ({ code: b.id.slice(0, CODE), votes: b.votes.map(({ option, grade, gradeMax, veto }) => ({ option, grade, gradeMax: gradeMax ?? BLANK, veto: !!veto })) }))
  return { event: v.event, question: { id: qid, text: String(q.text ?? ''), type: String(q.type) }, options: await optionsOf(qid), ballots, code: await myCode(qid, a.uid) }
}
