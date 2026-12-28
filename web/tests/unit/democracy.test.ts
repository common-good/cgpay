import { describe, expect, it } from 'vitest'
import { dayStart, eventErr, questionErr, ymd, type EventIn, type OptionIn, type QuestionIn } from '../../src/lib/democracy'

describe('days in the site\'s time zone', () => {
  it('begin at midnight Eastern, in winter, summer and on the days the clocks change', () => {
    for (const [d, utc] of [['2026-01-15', '2026-01-15T05:00Z'], ['2026-07-04', '2026-07-04T04:00Z'], ['2026-03-08', '2026-03-08T05:00Z'], ['2026-11-01', '2026-11-01T04:00Z']]) {
      expect(dayStart(d), d).toBe(Date.parse(utc) / 1000)
      expect(ymd(dayStart(d))).toBe(d)
      expect(ymd(dayStart(d, 1) - 1), `last second of ${d}`).toBe(d)
    }
    expect(dayStart('2026-12-31', 1)).toBe(dayStart('2027-01-01'))
    expect(ymd(0)).toBe('')
  })
  it('are refused when there is no such day', () => { for (const s of ['', '2026-02-30', '1/2/2026', '2026-13-01']) expect(dayStart(s), s).toBeNaN() })
})

describe('an event', () => {
  const now = dayStart('2026-12-28') + 3600, e: EventIn = { id: 0, type: 'V', event: 'Vote', details: '', start: '2026-12-28', end: '2026-12-28' }
  it('needs a type, a name and possible days', () => {
    expect(eventErr(e, now)).toBeNull()
    const bad: [Partial<EventIn>, string][] = [[{ type: 'toString' }, 'type'], [{ event: '' }, 'name'], [{ event: 'x'.repeat(256) }, 'long'], [{ end: '' }, 'days'], [{ start: '2026-12-27' }, 'before today'], [{ start: '2026-12-30', end: '2026-12-29' }, 'before it starts'], [{ end: '2028-01-01' }, 'year']]
    for (const [k, msg] of bad) expect(eventErr({ ...e, ...k }, now), msg).toContain(msg)
  })
  it('that has started keeps its start', () => {
    expect(eventErr({ ...e, start: '2026-12-01' }, now, { start: '2026-12-01' })).toBeNull()
    expect(eventErr({ ...e, start: '2026-12-02' }, now, { start: '2026-12-01' })).toContain('before today')
    expect(eventErr({ ...e, start: '2026-12-01', end: '2026-12-27' }, now, { start: '2026-12-01' })).toContain('end before today')
  })
})

describe('a question', () => {
  const o = (text: string, more: Partial<OptionIn> = {}): OptionIn => ({ id: 0, text, detail: '', min: 0, max: 0, mandatory: false, ...more })
  const q = (type: string, options: OptionIn[], more: Partial<QuestionIn> = {}): QuestionIn => ({ id: 0, event: 1, type, text: 'What?', detail: '', linkDiscussion: '', budget: type === 'B' ? 1000 : 0, vetoPct: 5, optOrder: 'S', options, ...more })
  it('is fine as each type', () => {
    for (const x of [q('M', [o('a'), o('b')]), q('B', [o('a', { min: 400, mandatory: true }), o('b', { min: 5, max: 9 })]), q('R', [o('', { min: 1, max: 5 })]), q('Y', [o('')]), q('E', [o('')], { linkDiscussion: 'https://a.b/c' })]) expect(questionErr(x), x.type).toBeNull()
  })
  it('is refused with what is wrong', () => {
    const bad: [QuestionIn, string][] = [[q('X', []), 'type'], [q('Y', [], { text: '' }), 'write'], [q('Y', [], { linkDiscussion: 'javascript:alert(1)' }), 'http'], [q('B', [o('a'), o('b')], { budget: 0 }), 'how much'],
      [q('R', [o('', { min: 5, max: 5 })]), 'range'], [q('R', []), 'range'], [q('R', [o('', { min: 1, max: 5 })], { vetoPct: 0 }), 'veto limit'], [q('B', [o('a'), o('b')], { vetoPct: 101 }), 'veto limit'], [q('M', [o('a')]), 'two options'], [q('M', [o('a'), o('')]), 'needs a name'], [q('M', [o('a'), o('A')]), 'same name'], [q('M', [o('a'), o('b')], { optOrder: '' }), 'order'],
      [q('B', [o('a', { min: 9, max: 5 }), o('b')]), 'maximum'], [q('B', [o('a', { min: 1.5 }), o('b')]), 'whole'], [q('B', [o('a', { mandatory: true }), o('b')]), 'needs a minimum'], [q('B', [o('a', { min: 600, mandatory: true }), o('b', { min: 600, mandatory: true })]), 'more than the budget']]
    for (const [x, msg] of bad) expect(questionErr(x), msg).toContain(msg)
  })
})
