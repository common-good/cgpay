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
