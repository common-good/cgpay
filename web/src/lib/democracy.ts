import { BLANK } from './tally'

const day = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' })

/** A unix time as a date, like Mar 12, 2022. */
export const fmtDay = (t: number) => day.format(t * 1000)

/** Text that may hold HTML (written by a community admin in PHP's forms) as plain text. */
export const plain = (s: string) => s.replace(/<(br|\/p|\/div|\/li)\b[^>]*>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').trim()

const hour = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })

/** A unix time's day in the site's time zone, as YYYY-MM-DD ('' for 0). */
export const ymd = (t: number) => t ? hour.format(t * 1000).slice(0, 10) : ''

/** The unix time a day (YYYY-MM-DD) begins in the site's time zone, or NaN for no such day. add: this many days later. */
export function dayStart(s: string, add = 0) {
  const [, y, m, d] = (/^(\d{4})-(\d\d)-(\d\d)$/.exec(s) ?? []).map(Number), utc = Date.UTC(y, m - 1, d + add) / 1000
  if (isNaN(utc) || (!add && new Date(utc * 1000).toISOString().slice(0, 10) !== s)) return NaN
  return utc + [4, 5].find(h => hour.format((utc + h * 3600) * 1000).endsWith('00'))! * 3600
}

export const EVENT_TYPES = { V: 'Vote', G: 'Grading', P: 'Call for proposals', I: 'In person' }
export const QUESTION_TYPES = { M: 'Multiple choice', B: 'Budget', R: 'Range', Y: 'Yes or no', E: 'Essay' }
export const OPT_ORDERS = { N: 'As listed', S: 'Shuffled for each voter', Z: 'Reversed for some voters' }
export type OptionIn = { id: number, text: string, detail: string, min: number, max: number, mandatory: boolean }
export type EventIn = { id: number, type: string, event: string, details: string, start: string, end: string }
export type QuestionIn = { id: number, event: number, type: string, text: string, detail: string, linkDiscussion: string, budget: number, vetoPct: number, optOrder: string, options: OptionIn[] }

/** A question of this type has options of its own (a range, yes/no or essay question has just one, unnamed). */
export const hasOptions = (type: string) => type === 'M' || type === 'B'

/** In a question of this type, vetoes by this percentage of the voters rule something out: an option of a budget, an end of a range. */
export const hasVetoLimit = (type: string) => type === 'B' || type === 'R'
export const VETO_PCT = 5 // unless the question says otherwise

const YEAR = 366 * 86400

/** What is wrong with this event, in the browser and again on the server. was: the event before, whose start may stay in the past. */
export function eventErr(e: EventIn, now: number, was: { start: string } | null = null): string | null {
  const today = dayStart(ymd(now)), start = dayStart(e.start), end = dayStart(e.end)
  if (!Object.hasOwn(EVENT_TYPES, e.type)) return 'Please choose the type of event.'
  if (!e.event) return 'Please give the event a name.'
  if (e.event.length > 255) return 'The name is too long.'
  if (isNaN(start) || isNaN(end)) return 'Please choose the days the event starts and ends.'
  if (start < today && e.start !== was?.start) return 'The event cannot start before today.'
  if (end < start) return 'The event cannot end before it starts.'
  if (end < today) return 'The event cannot end before today.'
  return Math.max(start, end) > today + YEAR ? 'The event has to start and end within a year.' : null
}

const whole = (n: number) => Number.isSafeInteger(n) && n >= 0

/** What is wrong with this question or its options, in the browser and again on the server. */
export function questionErr(q: QuestionIn): string | null {
  if (!Object.hasOwn(QUESTION_TYPES, q.type)) return 'Please choose the type of question.'
  if (!q.text) return 'Please write the question.'
  if (q.linkDiscussion && !/^https?:\/\/\S+$/i.test(q.linkDiscussion)) return 'The discussion link has to start with http:// or https://.'
  if (q.type === 'B' && !(whole(q.budget) && q.budget > 0)) return 'Please say how much there is to budget.'
  if (q.type === 'R' && !(q.options.length === 1 && whole(q.options[0].min) && whole(q.options[0].max) && q.options[0].min < q.options[0].max)) return 'Please give the range a minimum and a higher maximum, in whole numbers.'
  if (hasVetoLimit(q.type) && !(q.vetoPct >= 0.1 && q.vetoPct <= 100)) return 'The veto limit has to be from 0.1 to 100 percent of the voters.'
  if (!hasOptions(q.type)) return null
  if (!Object.hasOwn(OPT_ORDERS, q.optOrder)) return 'Please choose the order of the options.'
  if (q.options.length < 2) return 'Please give at least two options.'
  if (q.options.length > 50) return 'That is too many options.'
  if (q.options.some(o => !o.text)) return 'Every option needs a name.'
  if (new Set(q.options.map(o => o.text.toLowerCase())).size < q.options.length) return 'Two options have the same name.'
  if (q.type === 'M') return null
  if (q.options.some(o => !whole(o.min) || !whole(o.max) || (o.max && o.max < o.min))) return 'An option\'s minimum and maximum have to be whole numbers, the maximum no less than the minimum.'
  if (q.options.some(o => o.mandatory && !o.min)) return 'An option that must be funded needs a minimum.'
  return q.options.reduce((s, o) => s + (o.mandatory ? o.min : 0), 0) > q.budget ? 'The options that must be funded need more than the budget.' : null
}

/** A ballot as the voter fills it in, one entry per option. grade: for a multiple choice question 0 (E) to 13 (A+), for a budget the percent times 10, for a range the lowest amount (gradeMax the highest), for yes or no 1 or 0. */
export type VoteIn = { option: number, grade: number, gradeMax: number, veto: boolean, text: string }

export const canVeto = (type: string) => 'MBR'.includes(type)
const COMMENT_MAX = 2000, ESSAY_MAX = 10_000

/** Nothing is filled in: the voter leaves this question to a proxy. */
export const isBlank = (votes: VoteIn[]) => votes.every(v => v.grade === BLANK && !v.veto && !v.text)

/** What is wrong with these votes on a question of this type, in the browser and again on the server. range: the options' minimum and maximum. */
export function voteErr(type: string, votes: VoteIn[], range: { min: number, max: number }): string | null {
  if (votes.some(v => v.text.length > (type === 'E' ? ESSAY_MAX : COMMENT_MAX))) return `Please keep each ${type === 'E' ? 'essay' : 'comment'} under ${(type === 'E' ? ESSAY_MAX : COMMENT_MAX).toLocaleString('en-US')} characters.`
  if (votes.some(v => v.veto && !canVeto(type))) return 'You cannot veto on this question.'
  if (votes.some(v => v.veto && !v.text)) return 'Please give your reason for each veto.'
  const graded = votes.filter(v => v.grade !== BLANK && !(v.veto && type !== 'R')), ok = (max: number, min = 0) => graded.every(v => Number.isInteger(v.grade) && v.grade >= min && v.grade <= max)
  switch (type) {
    case 'M': return ok(13) ? null : 'Please choose a grade from the list.'
    case 'Y': return ok(1) ? null : 'Please choose yes or no.'
    case 'E': return graded.length ? 'An essay question has no grades.' : null
    case 'B': {
      if (!ok(1000)) return 'Please give each option from 0 to 100 percent.'
      const total = graded.reduce((s, v) => s + v.grade, 0)
      return total === 1000 || votes.every(v => v.veto) ? null : `Your percentages have to add up to 100. They add up to ${total / 10}.`
    }
    case 'R': return ok(range.max, range.min) && graded.length && graded.every(v => Number.isInteger(v.gradeMax) && v.gradeMax >= v.grade && v.gradeMax <= range.max) ? null : `Please choose a lowest and a highest amount, from ${range.min.toLocaleString('en-US')} to ${range.max.toLocaleString('en-US')}.`
  }
  return 'There is no such type of question.'
}

/** The parts of a stored grade: the letter's place (0 is E, 4 is A) and -1, 0 or 1 for a minus, nothing or a plus. */
export const gradeParts = (grade: number) => { const i = Math.min(4, Math.round(grade / 3)); return { i, sign: grade - i * 3 } }

/** One vote as text, as the list of all ballots shows it. */
export function voteText(type: string, v: { grade: number, gradeMax: number, veto: boolean }) {
  const n = (x: number) => x.toLocaleString('en-US'), range = `${n(v.grade)} to ${n(v.gradeMax)}`
  if (v.veto) return type === 'R' && v.grade !== BLANK ? `veto beyond ${range}` : 'veto'
  if (v.grade === BLANK) return '-'
  return type === 'M' ? letter(v.grade) : type === 'B' ? `${v.grade / 10}%` : type === 'R' ? range : v.grade ? 'yes' : 'no'
}

/** A grade from 0 to 13 as a letter: 0 is E, 13 is A+. Averages are rounded to the nearest. */
export function letter(grade: number) {
  const { i, sign } = gradeParts(Math.round(grade))
  return 'EDCBA'[i] + ['-', '', '+'][sign + 1]
}
