import { describe, expect, it, vi } from 'vitest'
import { ballotId, listCode, seal, unseal, voterOrder } from '../../src/lib/server/sealed'
import { letter, gradeParts, isBlank, voteErr, voteText, type VoteIn } from '../../src/lib/democracy'

vi.mock('$env/dynamic/private', () => ({ env: { VOTE_SECRET: 's' } }))
vi.mock('../../src/lib/server/db', () => ({ default: {} }))
const { count } = await import('../../src/lib/server/vote-count')

describe('a sealed ballot', () => {
  const votes = [{ option: 7, grade: 13, text: 'Bea likes it' }], id = ballotId('s', 5, 101), sealed = seal('s', id, votes)
  it('opens again with the same secret', () => expect(unseal('s', id, sealed)).toEqual(votes))
  it('shows neither the voter nor the votes, and never looks the same twice', () => {
    expect(id).toMatch(/^[0-9a-f]{64}$/)
    expect(Buffer.from(sealed, 'base64').toString('latin1')).not.toContain('Bea')
    expect(seal('s', id, votes)).not.toBe(sealed)
  })
  it('has another code for another voter, question or secret', () => expect(new Set([id, ballotId('s', 5, 102), ballotId('s', 6, 101), ballotId('t', 5, 101)]).size).toBe(4))
  it('cannot be opened with another secret, moved to another voter, or changed', () => {
    const bad = Buffer.from(sealed, 'base64'); bad[bad.length - 1] ^= 1
    expect(() => unseal('t', id, sealed)).toThrow()
    expect(() => unseal('s', ballotId('s', 5, 102), sealed)).toThrow()
    expect(() => unseal('s', id, bad.toString('base64'))).toThrow()
  })
  it('is listed under another code than it is filed under', () => {
    expect(listCode('s', id)).toMatch(/^[0-9a-f]{12}$/)
    expect(id).not.toContain(listCode('s', id))
    expect(listCode('t', id)).not.toBe(listCode('s', id))
  })
  it('has the same length whatever the votes, up to a long comment', () => {
    const length = (text: string) => seal('s', id, [{ option: 7, grade: 13, text }]).length
    expect(new Set(['', 'x', 'It hurts the birds. '.repeat(40)].map(length)).size).toBe(1)
    expect(unseal('s', id, seal('s', id, [{ option: 7, grade: 1, text: '\u00e9'.repeat(1500) }]))[0].text).toHaveLength(1500)
  })
  it('needs a secret', () => expect(() => ballotId('', 5, 101)).toThrow('VOTE_SECRET'))
})

describe('the order of the options', () => {
  const options = [1, 2, 3, 4, 5, 6].map(id => ({ id })), ids = (how: string, voter: number) => voterOrder('s', how, 5, voter, options).map(o => o.id).join('')
  const orders = (how: string) => new Set(Array.from({ length: 40 }, (_, v) => ids(how, v)))
  it('is as listed, shuffled for each voter, or reversed for some', () => {
    expect([...orders('N')]).toEqual(['123456'])
    expect(orders('S').size).toBeGreaterThan(20)
    expect([...orders('Z')].sort()).toEqual(['123456', '654321'])
  })
  it('stays the same for a voter and keeps every option', () => {
    expect(ids('S', 9)).toBe(ids('S', 9))
    expect([...ids('S', 9)].sort().join('')).toBe('123456')
  })
})

describe('votes', () => {
  const v = (grade: number, more: Partial<VoteIn> = {}): VoteIn => ({ option: 1, grade, gradeMax: -1, veto: false, text: '', ...more }), range = { min: 10, max: 90 }
  it('are fine for each type of question', () => {
    const ok: [string, VoteIn[]][] = [['M', [v(13), v(0), v(-1), v(-1, { veto: true, text: 'no' })]], ['B', [v(333), v(667)]], ['B', [v(1000), v(-1, { veto: true, text: 'no' })]], ['B', [v(-1, { veto: true, text: 'no' })]],
      ['R', [v(10, { gradeMax: 90 })]], ['R', [v(20, { gradeMax: 20, veto: true, text: 'no' })]], ['Y', [v(0)]], ['E', [v(-1, { text: 'x'.repeat(10_000) })]]]
    for (const [type, l] of ok) expect(voteErr(type, l, range), type).toBeNull()
  })
  it('are refused with what is wrong', () => {
    const bad: [string, VoteIn[], string][] = [['M', [v(14)], 'grade'], ['M', [v(1.5)], 'grade'], ['M', [v(NaN)], 'grade'], ['M', [v(-2)], 'grade'], ['M', [v(-1, { veto: true })], 'reason'], ['M', [v(3, { text: 'x'.repeat(2001) })], 'under 2,000'],
      ['B', [v(500), v(400)], 'add up to 90'], ['B', [v(-1, { text: 'hm' })], 'add up to 0'], ['B', [v(1200), v(-200)], '0 to 100'], ['R', [v(9, { gradeMax: 50 })], 'lowest'], ['R', [v(50, { gradeMax: 40 })], 'lowest'], ['R', [v(50)], 'lowest'], ['R', [v(-1, { veto: true, text: 'no' })], 'lowest'],
      ['Y', [v(2)], 'yes or no'], ['Y', [v(1, { veto: true, text: 'no' })], 'veto'], ['E', [v(3)], 'no grades'], ['X', [v(1)], 'type']]
    for (const [type, l, msg] of bad) expect(voteErr(type, l, range), `${type} ${JSON.stringify(l).slice(0, 80)}`).toContain(msg)
  })
  it('are blank only when nothing at all is filled in', () => {
    expect(isBlank([v(-1), v(-1)])).toBe(true)
    for (const x of [v(0), v(-1, { veto: true }), v(-1, { text: 'a' })]) expect(isBlank([v(-1), x])).toBe(false)
  })
  it('read as letters, percentages and ranges', () => {
    expect(Array.from({ length: 14 }, (_, g) => letter(g)).join(' ')).toBe('E E+ D- D D+ C- C C+ B- B B+ A- A A+')
    for (let g = 0; g < 14; g++) { const { i, sign } = gradeParts(g); expect(i * 3 + sign).toBe(g) }
    expect([['M', v(11)], ['B', v(125)], ['R', v(5, { gradeMax: 1000 })], ['Y', v(0)], ['M', v(-2, { veto: true })], ['M', v(-1)]].map(([t, x]) => voteText(t as string, x as VoteIn))).toEqual(['A-', '12.5%', '5 to 1,000', 'no', 'veto', '-'])
  })
})

describe('the count of a question', () => {
  const said = (option: number, grade: number, text = '') => ({ option, grade, text, veto: false })
  it('weighs each ballot by the people it stands for, and keeps no names, weights or order of the ballots', () => {
    const r = count({ type: 'Y', budget: 0, minVeto: .05 }, [{ id: 1 }], [{ voter: 101, votes: [said(1, 1, 'zebra')] }, { voter: 102, votes: [said(1, 0, 'apple')] }], new Map([[103, [101, 102]], [104, [103, 0]]]), 1)
    expect(r).toEqual({ type: 'Y', voters: 4, direct: 2, unread: 1, comments: { 1: [{ text: 'apple', veto: false }, { text: 'zebra', veto: false }] }, yesNo: { yes: 3, no: 1 } })
    expect(JSON.stringify(r)).not.toMatch(/10[1-4]/)
  })
  it('of an essay is only its answers', () => expect(count({ type: 'E', budget: 0, minVeto: .05 }, [{ id: 1 }], [{ voter: 101, votes: [said(1, -1, 'Because')] }], new Map())).toEqual({ type: 'E', voters: 1, direct: 1, unread: 0, comments: { 1: [{ text: 'Because', veto: false }] } }))
})
