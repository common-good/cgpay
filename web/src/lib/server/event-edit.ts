// A community's administrators add and edit its democratic events, with the questions of a vote and their options.
// Replaces cgmembers/rcredits/forms/event.inc, question.inc and option.inc. Everything is looked up within the administrator's
// own community, and once anyone has opened a ballot, what they are voting on stays as it is.

import type { RowDataPacket } from 'mysql2'
import pool from './db'
import { insert, remove, update } from './data'
import { adminCan, cttyOf, toEvent } from './democracy'
import { StepError } from './steps'
import type { Acct } from './acct-data'
import { bitMask, stepNum, taskSteps } from '../cg-defs'
import { VETO_PCT, dayStart, eventErr, hasOptions, hasVetoLimit, questionErr, ymd, type EventIn, type OptionIn, type QuestionIn } from '../democracy'

type Body = Record<string, unknown>
const now = () => Math.floor(Date.now() / 1000)
const str = (v: unknown) => typeof v === 'string' ? v.trim() : ''
const num = (v: unknown) => v === undefined || v === null || v === '' ? 0 : Number(v)

/** The community this administrator may edit events for, or null. */
async function editable(a: Acct, agent: number) {
  return await adminCan(a, agent, 'manageVote') ? await cttyOf(a.uid) : null
}

async function eventOf(ctty: number, eid: number) {
  const [[r]] = await pool.query<RowDataPacket[]>('SELECT * FROM r_events WHERE id = ? AND ctty = ?', [eid, ctty])
  return r ? toEvent(r) : null
}

const begun = async (eid: number) => (await pool.query<RowDataPacket[]>('SELECT 1 FROM r_ballots b JOIN r_questions q ON q.id = b.question WHERE q.event = ? LIMIT 1', [eid]))[0].length > 0

/** How many of a community's voting members voted themselves in an event, and the names of those who did not. */
async function turnout(eid: number, ctty: number) {
  const all = taskSteps('vote').reduce((m, k) => m | 1n << BigInt(stepNum(k)), 0n)
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT p.fullName, EXISTS(SELECT 1 FROM r_ballots b JOIN r_questions q ON q.id = b.question WHERE q.event = ? AND b.voter = a.id AND b.proxy = a.id) voted FROM accounts a JOIN upeople p ON p.id = a.id
     WHERE a.community = ? AND a.flags & ${bitMask('ok')} AND NOT a.flags & ${bitMask('co')} AND a.steps & ${all} = ${all} ORDER BY p.fullName`, [eid, ctty])
  return { voted: rows.filter(r => Number(r.voted)).length, not: rows.filter(r => !Number(r.voted)).map(r => String(r.fullName ?? '')) }
}

/** The event page: the event (null for a new one) and a vote's questions. undefined if there is no such event, null if it is not this person's to edit. */
export async function eventView(a: Acct, agent: number, eid: number) {
  const ctty = await editable(a, agent)
  if (!ctty) return null
  if (!eid) return { ctty: ctty.name, event: null, questions: [], fixed: false, over: false, voting: null }
  const e = await eventOf(ctty.id, eid)
  if (!e) return undefined
  const [qs] = await pool.query<RowDataPacket[]>('SELECT id, text, type FROM r_questions WHERE event = ? ORDER BY id', [eid])
  const { start, end, ...rest } = e
  return { ctty: ctty.name, event: { ...rest, start: ymd(start), end: ymd(end) }, questions: qs.map(q => ({ id: Number(q.id), text: String(q.text ?? ''), type: String(q.type) })), fixed: await begun(eid), over: end <= now(), voting: e.type === 'V' && start <= now() ? await turnout(eid, ctty.id) : null }
}

/** The question page: the question (null for a new one) with its options. undefined and null as for eventView. */
export async function questionView(a: Acct, agent: number, eid: number, qid: number) {
  const ctty = await editable(a, agent)
  if (!ctty) return null
  const e = await eventOf(ctty.id, eid)
  if (e?.type !== 'V') return undefined
  const base = { event: { id: eid, name: e.event }, fixed: await begun(eid) || e.end <= now() }
  if (!qid) return { ...base, question: null }
  const [[q]] = await pool.query<RowDataPacket[]>('SELECT * FROM r_questions WHERE id = ? AND event = ?', [qid, eid])
  if (!q) return undefined
  const [os] = await pool.query<RowDataPacket[]>('SELECT * FROM r_options WHERE question = ? ORDER BY displayOrder, id', [qid])
  const options = os.map((o): OptionIn => ({ id: Number(o.id), text: o.text ?? '', detail: o.detail ?? '', min: Number(o.minimum), max: Number(o.maximum), mandatory: !!o.mandatory }))
  return { ...base, question: { id: qid, event: eid, type: q.type, text: q.text ?? '', detail: q.detail ?? '', linkDiscussion: q.linkDiscussion ?? '', budget: Number(q.budget), vetoPct: q.minVeto === null ? VETO_PCT : Math.round(Number(q.minVeto) * 1000) / 10, optOrder: q.optOrder, options } as QuestionIn }
}

/** Add or change an event; returns its id. An event that is over stays as it was, and a vote people have begun keeps its type and start. */
export async function saveEvent(a: Acct, agent: number, b: Body) {
  const ctty = await editable(a, agent)
  if (!ctty) throw new StepError('You cannot edit events for this community.')
  const e: EventIn = { id: num(b.id), type: str(b.type), event: str(b.event), details: str(b.details), start: str(b.start), end: str(b.end) }
  const was = e.id ? await eventOf(ctty.id, e.id) : null
  if (e.id && !was) throw new StepError('There is no such event.')
  if (was && was.end <= now()) throw new StepError('This event is over, so it cannot be changed.')
  const err = eventErr(e, now(), was && { start: ymd(was.start) })
  if (err) throw new StepError(err)
  if (was && (e.type !== was.type || e.start !== ymd(was.start)) && await begun(e.id)) throw new StepError('People have begun to vote, so the type and the start cannot be changed.')
  const start = was && e.start === ymd(was.start) ? was.start : dayStart(e.start)
  const row = { type: e.type, event: e.event, details: e.details, start, end: dayStart(e.end, 1) - 1 } // through the last second of its last day
  if (was) await update('r_events', row, { id: e.id })
  return was ? e.id : (await insert('r_events', { ...row, ctty: ctty.id })).insertId
}

/** The event a question may be added to, changed in or removed from now. */
async function openEvent(a: Acct, agent: number, eid: number) {
  const ctty = await editable(a, agent), e = ctty && await eventOf(ctty.id, eid)
  if (!ctty) throw new StepError('You cannot edit events for this community.')
  if (e?.type !== 'V') throw new StepError('There is no such vote.')
  if (e.end <= now()) throw new StepError('This event is over, so it cannot be changed.')
  if (await begun(eid)) throw new StepError('People have begun to vote, so the questions cannot be changed.')
}

const optionIds = async (qid: number, eid: number) => {
  const [[q]] = await pool.query<RowDataPacket[]>('SELECT id FROM r_questions WHERE id = ? AND event = ?', [qid, eid])
  if (!q) throw new StepError('There is no such question.')
  return (await pool.query<RowDataPacket[]>('SELECT id FROM r_options WHERE question = ?', [qid]))[0].map(o => Number(o.id))
}

/** Add or change a question and its options, which replace the ones it had. */
export async function saveQuestion(a: Acct, agent: number, b: Body) {
  const type = str(b.type), given = Array.isArray(b.options) ? b.options as Body[] : []
  const options = (hasOptions(type) ? given : [given[0] ?? {}]).map((o): OptionIn => ({ id: num(o?.id), text: hasOptions(type) ? str(o?.text) : '', detail: str(o?.detail), min: 'BR'.includes(type) ? num(o?.min) : 0, max: 'BR'.includes(type) ? num(o?.max) : 0, mandatory: type === 'B' && o?.mandatory === true }))
  const q: QuestionIn = { id: num(b.id), event: num(b.event), type, text: str(b.text), detail: str(b.detail), linkDiscussion: str(b.linkDiscussion), budget: type === 'B' ? num(b.budget) : 0, vetoPct: num(b.vetoPct ?? VETO_PCT), optOrder: hasOptions(type) ? str(b.optOrder) : 'N', options }
  await openEvent(a, agent, q.event)
  const err = questionErr(q)
  if (err) throw new StepError(err)
  const had = q.id ? await optionIds(q.id, q.event) : [], kept = options.map(o => o.id).filter(Boolean)
  if (kept.some(id => !had.includes(id)) || new Set(kept).size < kept.length) throw new StepError('The options have changed since you opened this page. Please reload it.')

  const t = now(), row = { type, text: q.text, detail: q.detail, linkDiscussion: q.linkDiscussion, budget: q.budget, minVeto: hasVetoLimit(type) ? Math.round(q.vetoPct * 10) / 1000 : null, optOrder: q.optOrder }
  if (q.id) await update('r_questions', row, { id: q.id })
  const qid = q.id || (await insert('r_questions', { ...row, event: q.event, created: t })).insertId
  for (const id of had) if (!kept.includes(id)) await remove('r_options', { id })
  for (const [i, o] of options.entries()) {
    const opt = { text: o.text, detail: o.detail, displayOrder: i, minimum: o.min, maximum: o.max, mandatory: o.mandatory ? 1 : 0, modified: t }
    if (o.id) await update('r_options', opt, { id: o.id })
    else await insert('r_options', { ...opt, question: qid, created: t })
  }
}

export async function removeQuestion(a: Acct, agent: number, b: Body) {
  const qid = num(b.id), eid = num(b.event)
  await openEvent(a, agent, eid)
  await optionIds(qid, eid) // the question is this event's
  await remove('r_options', { question: qid })
  await remove('r_questions', { id: qid })
}
