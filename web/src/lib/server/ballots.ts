// Voting in a community's open vote. Replaces the voting half of cgmembers rvote/rvote-ballot.inc. Only the member votes, for
// themselves; how they voted is kept secret (sealed.ts), also from the staff. A question left blank is their proxy's to vote on.

import { createHash } from 'node:crypto'
import type { RowDataPacket } from 'mysql2'
import { env } from '$env/dynamic/private'
import pool from './db'
import { insert, remove, update } from './data'
import { cttyOf, isVoter, toEvent } from './democracy'
import { ballotId, seal, unseal, voterOrder, type Said } from './sealed'
import { StepError } from './steps'
import type { Acct } from './acct-data'
import { hasBit } from '../cg-defs'
import { canVeto, isBlank, voteErr, type VoteIn } from '../democracy'
import { BLANK } from '../tally'

const VETOED = -2 // the grade of a vetoed option, as PHP stores it
const now = () => Math.floor(Date.now() / 1000)
export const secret = () => env.VOTE_SECRET ?? ''

type Option = { id: number, text: string, detail: string, min: number, max: number }
type Question = { id: number, type: string, text: string, detail: string, linkDiscussion: string, budget: number, optOrder: string }

/** The vote now open in this member's community, or null. PHP's current event is the first to end, whatever its type. */
async function openVote(a: Acct) {
  const ctty = await cttyOf(a.uid)
  const [[r]] = await pool.query<RowDataPacket[]>('SELECT * FROM r_events WHERE ctty = ? AND end > ? ORDER BY end, id LIMIT 1', [ctty.id, now()])
  const e = r && toEvent(r)
  return e?.type === 'V' && e.start <= now() ? { ...e, ctty: ctty.name } : null
}

/** Why this account cannot vote ('' if it can): voting steps left, a company, or signed in for someone else. */
const whyNot = (a: Acct, agent: number) => !isVoter(a) ? 'steps' : hasBit(a.flags, 'co') ? 'co' : a.uid !== agent ? 'other' : ''

async function questionsOf(eid: number, uid: number) {
  const [qs] = await pool.query<RowDataPacket[]>('SELECT q.id, q.text, q.type, EXISTS(SELECT 1 FROM r_ballots b WHERE b.question = q.id AND b.voter = ?) voted FROM r_questions q WHERE q.event = ? ORDER BY q.id', [uid, eid])
  return qs.map(q => ({ id: Number(q.id), text: String(q.text ?? ''), type: String(q.type), voted: !!Number(q.voted) }))
}

/** The voting page: the open vote (null if none) and its questions, saying which this member voted on. */
export async function voteView(a: Acct, agent: number) {
  const e = await openVote(a), why = whyNot(a, agent)
  return { why, agent, event: e && { name: e.event, end: e.end, ctty: e.ctty }, questions: e && !why ? await questionsOf(e.id, a.uid) : [] }
}

async function questionOf(eid: number, qid: number) {
  const [[q]] = await pool.query<RowDataPacket[]>('SELECT * FROM r_questions WHERE id = ? AND event = ?', [qid, eid])
  if (!q) return null
  const [os] = await pool.query<RowDataPacket[]>('SELECT * FROM r_options WHERE question = ? ORDER BY displayOrder, id', [qid])
  const question: Question = { id: qid, type: q.type, text: q.text ?? '', detail: q.detail ?? '', linkDiscussion: /^https?:\/\//i.test(q.linkDiscussion ?? '') ? q.linkDiscussion : '', budget: Number(q.budget), optOrder: q.optOrder }
  const options = os.map((o): Option => ({ id: Number(o.id), text: o.text ?? '', detail: o.detail ?? '', min: Number(o.minimum), max: Number(o.maximum) }))
  return { question, options, asked: createHash('sha256').update(JSON.stringify([question, options])).digest('hex').slice(0, 16) } // asked: what the voter was asked, so an edit meanwhile is noticed
}

/** A member's own votes on a question (null if none): only for them, and for those they share them with (proxies.ts). */
export async function myVotes(uid: number, qid: number): Promise<Said[] | null> {
  const id = ballotId(secret(), qid, uid)
  const [[r]] = await pool.query<RowDataPacket[]>('SELECT votes FROM r_sealed_ballots WHERE id = ?', [id])
  return r ? unseal(secret(), id, r.votes) : null
}

/** One question of the open vote, with the options in this voter's order and the votes so far; null if there is no such question to vote on. */
export async function ballotView(a: Acct, agent: number, qid: number) {
  const e = await openVote(a)
  if (!e || whyNot(a, agent)) return null
  const q = await questionOf(e.id, qid)
  if (!q) return null
  const all = await questionsOf(e.id, a.uid), n = all.findIndex(x => x.id === qid), votes = await myVotes(a.uid, qid)
  const options = voterOrder(secret(), q.question.optOrder, qid, a.uid, q.options)
  const vote = (o: Option): VoteIn => { const v = votes?.find(v => v.option === o.id); return { option: o.id, grade: !v || v.grade === VETOED ? BLANK : v.grade, gradeMax: v?.gradeMax ?? BLANK, veto: !!v?.veto, text: v?.text ?? '' } }
  return { event: { name: e.event, end: e.end }, question: q.question, asked: q.asked, options, votes: options.map(vote), voted: !!votes, n: n + 1, of: all.length, prev: all[n - 1]?.id ?? null }
}

/** Record a member's votes on one question, or with everything blank take their ballot back. Returns the next question's id, or null after the last. */
export async function saveBallot(a: Acct, agent: number, b: Record<string, unknown>) {
  const e = await openVote(a), qid = Number(b.question), given = Array.isArray(b.votes) ? b.votes as Record<string, unknown>[] : []
  if (!e) throw new StepError('There is no vote open in your community now.')
  if (whyNot(a, agent)) throw new StepError('This account cannot vote.')
  const q = await questionOf(e.id, qid)
  if (!q) throw new StepError('There is no such question.')
  if (b.asked !== q.asked) throw new StepError('This question was changed since you opened it. Please reload the page and look at it again.')
  const type = q.question.type
  const votes = q.options.map((o): VoteIn => {
    const v = given.find(v => Number(v?.option) === o.id), grade = type === 'E' ? BLANK : Number(v?.grade ?? BLANK)
    return { option: o.id, grade, gradeMax: type === 'R' ? Number(v?.gradeMax ?? BLANK) : BLANK, veto: v?.veto === true, text: typeof v?.text === 'string' ? v.text.trim() : '' }
  })
  const blank = isBlank(votes), err = blank ? null : voteErr(type, votes, q.options[0])
  if (err) throw new StepError(err)

  const id = ballotId(secret(), qid, a.uid), who = { question: qid, voter: a.uid }
  if (blank) {
    await remove('r_ballots', who)
    await remove('r_sealed_ballots', { id })
  } else {
    const row = { votes: seal(secret(), id, votes.map(v => ({ ...v, grade: v.veto && canVeto(type) && type !== 'R' ? VETOED : v.grade }))) }
    if (!(await update('r_sealed_ballots', row, { id })).affectedRows) await insert('r_sealed_ballots', { ...row, id, question: qid })
    if (!(await questionsOf(e.id, a.uid)).find(x => x.id === qid)?.voted) await insert('r_ballots', { ...who, proxy: a.uid, created: now() })
  }
  const all = await questionsOf(e.id, a.uid)
  return all[all.findIndex(x => x.id === qid) + 1]?.id ?? null
}
