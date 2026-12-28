import { describe, expect, it } from 'vitest'
import { BLANK, median, represent, tallyBudget, tallyChoice, tallyRange, tallyYesNo, weights, type Ballot, type Option } from '../../src/lib/tally'
import cases from './tally-php.json'

// tally-php.json: random votes with the results PHP's tallyResults gave for them. options [id, min, max, mandatory];
// ballots [voter, weight, [option, grade, gradeMax, veto][]]; the budget cases were counted with a veto limit of 5%.
type Case = { type: string, budget: number, options: number[][], ballots: [number, number, number[][]][], php: Record<string, any>[] }
const of = (type: string) => (cases as unknown as Case[]).filter(c => c.type === type).map(c => ({
  ...c, options: c.options.map(([id, min, max, m]): Option => ({ id, min, max, mandatory: !!m })),
  ballots: c.ballots.map(([voter, weight, v]): Ballot => ({ voter, weight, votes: v.map(([option, grade, gradeMax, veto]) => ({ option, grade, gradeMax, veto: !!veto })) })),
}))
const same = (mine: any, php: any, at: string) => {
  for (const [k, v] of Object.entries(php)) if (typeof v === 'number') expect(mine[k], `${at} ${k}`).toBeCloseTo(v, 3); else if (typeof v === 'object') same(mine[k], v, `${at} ${k}`); else expect(mine[k], `${at} ${k}`).toBe(v)
}
const ballot = (grades: number[], weight = 1, vetoes: number[] = []): Ballot => ({ voter: 0, weight, votes: grades.map((grade, i) => ({ option: i + 1, grade, veto: vetoes.includes(i + 1) })) })
const opts = (n: number): Option[] => Array.from({ length: n }, (_, i) => ({ id: i + 1 }))

describe('counts agree with PHP', () => {
  it('multiple choice: averages, vetoes and every head-to-head result', () => {
    expect(of('M').length).toBe(45)
    of('M').forEach((c, i) => {
      const mine = tallyChoice(c.options, c.ballots)
      for (const p of c.php) same(mine.find(o => o.id === p.id), p, `case ${i} option ${p.id}`)
      expect(mine[0].worst).toBeCloseTo(Math.max(...c.php.map(p => p.worst)), 5)
    })
  })
  it('budget: order, amounts and results', () => {
    expect(of('B').length).toBe(15)
    of('B').forEach((c, i) => {
      const mine = tallyBudget(c.options, c.ballots, c.budget, .05)
      expect(mine.map(o => o.id), `case ${i}`).toEqual(c.php.map(p => p.id))
      c.php.forEach((p, k) => same(mine[k], p, `case ${i} option ${p.id}`))
    })
  })
  it('range and yes/no, one vote each', () => {
    of('R').forEach((c, i) => { const { id: _, ...p } = c.php[0]; same(tallyRange(c.ballots, .05), p, `case ${i}`) })
    of('Y').forEach((c, i) => { const { id: _, ...p } = c.php[0]; same(tallyYesNo(c.ballots), p, `case ${i}`) })
  })
})

describe('proxies', () => {
  it('reach a voter through first choices, then alternates, any number of steps away', () => {
    const [A, B, D, E, F, G, H, I] = [1, 2, 4, 5, 6, 7, 8, 9]
    const by = represent([A], new Map([[A, [B, D]], [B, [A, E]], [D, [A, F]], [E, [D, B]], [F, [D, E]], [G, [H, I]], [H, [I, G]], [I, [G, F]]]))
    expect([...by.keys()].sort()).toEqual([A, B, D, E, F, G, H, I]) // G, H and I only through I's alternate
    expect(weights(by)).toEqual(new Map([[A, 8]]))
  })
  it('use the first choice when both lead to a voter, and leave out those neither does', () => {
    expect(represent([1, 2], new Map([[3, [4, 2]], [4, [1, 2]], [5, [6, 7]], [6, [5, 7]]]))).toEqual(new Map([[1, 1], [2, 2], [4, 1], [3, 1]]))
  })
})

describe('multiple choice', () => {
  it('breaks a tie by the fewest vetoes, then the higher average', () => {
    expect(tallyChoice(opts(2), [ballot([0, 9], 2, [1]), ballot([9, 3], 1)]).map(o => o.id)).toEqual([2, 1])
    const tied = [ballot([12, 9]), ballot([3, 6])]
    expect(tallyChoice(opts(2), tied).map(o => o.id)).toEqual([1, 2]) // all equal: the order of the options
    expect(tallyChoice(opts(2), [ballot([10, 9]), ballot([3, 6])]).map(o => o.id)).toEqual([2, 1])
  })
  it('takes the median by weight, without blanks and vetoes', () => {
    expect(median([ballot([12], 3), ballot([3]), ballot([BLANK], 5), ballot([-2], 5, [1])], 1)).toBe(12)
    expect(median([ballot([12]), ballot([3])], 1)).toBe(7.5)
    expect(median([ballot([BLANK])], 1)).toBeNull()
  })
  it('counts nobody', () => expect(tallyChoice(opts(2), []).map(o => [o.id, o.avg, o.worst])).toEqual([[1, 0, 0], [2, 0, 0]]))
})

describe('budget', () => {
  it('ignores vetoes below the limit', () => {
    const votes = [ballot([-2, 1000], 1, [1]), ballot([500, 500], 30)]
    expect(tallyBudget(opts(2), votes, 1000, .05).map(o => o.result)).toEqual(['funded', 'funded'])
    expect(tallyBudget(opts(2), votes, 1000, .01).find(o => o.id === 1)).toMatchObject({ result: 'vetoed', funds: 0 })
  })
})

describe('range', () => {
  const range = (low: number, high: number, weight = 1, veto = false): Ballot => ({ voter: 0, weight, votes: [{ option: 1, grade: low, gradeMax: high, veto }] })
  it('counts proxies, and gives separate ranges when what lies between is accepted by fewer', () => {
    expect(tallyRange([range(4, 10), range(8, 20, 2)], .05)).toMatchObject({ ranges: [[8, 10]], acceptance: 1, lowAvg: 20 / 3 })
    expect(tallyRange([range(1, 3), range(7, 9)], .05)).toMatchObject({ ranges: [[1, 3], [7, 9]], acceptance: .5, lowVeto: null, highVeto: null })
  })
  it('finds where vetoes reach the limit', () => expect(tallyRange([range(5, 10, 1, true), range(6, 8, 1, true), range(0, 20, 2)], .5)).toMatchObject({ lowVeto: 5, highVeto: 10 }))
})

it('yes/no counts proxies', () => expect(tallyYesNo([ballot([1], 3), ballot([0]), ballot([BLANK], 2)])).toEqual({ yes: 3, no: 1 }))
