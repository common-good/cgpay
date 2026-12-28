// Counting votes: pure functions, the same for the official result and for anyone who recounts it.
// Ported from cgmembers rvote/rvote-results.inc; tests/unit/tally.test.ts checks them against PHP's own counts.
// Proxy weights apply everywhere, in every type of question.

export const BLANK = -1 // the voter did nothing with this option
export type Vote = { option: number, grade: number, gradeMax?: number, veto?: boolean }
export type Ballot = { voter: number, weight: number, votes: Vote[] } // weight: the voter plus everyone they vote for as proxy
export type Option = { id: number, min?: number, max?: number, mandatory?: boolean } // min to mandatory: for a budget

const sum = (l: number[]) => l.reduce((a, b) => a + b, 0)
const totalWeight = (ballots: Ballot[]) => sum(ballots.map(b => b.weight))

/**
 * Who votes for each person: themselves if they voted, else whoever votes for their first choice of proxy, else for their alternate.
 * First choices are followed as far as they go before any alternate is used. Someone neither choice leads to a voter for is left out.
 * choices: each person's [proxy, alternate].
 */
export function represent(voters: number[], choices: Map<number, number[]>) {
  const by = new Map(voters.map(v => [v, v]))
  const round = (i: number) => {
    const found = [...choices].filter(([p, c]) => !by.has(p) && by.has(c[i])).map(([p, c]) => [p, by.get(c[i])!] as const)
    for (const [p, v] of found) by.set(p, v)
    return found.length > 0
  }
  while (round(0) || round(1));
  return by
}

/** Each voter's weight, from represent(). */
export function weights(by: Map<number, number>) {
  const w = new Map<number, number>()
  for (const v of by.values()) w.set(v, (w.get(v) ?? 0) + 1)
  return w
}

/** One veto per voter, split among the options they veto; the rest of their ballot loses weight in proportion. */
function split({ weight, votes }: Ballot) {
  const n = votes.filter(v => v.veto).length
  return { veto: n ? weight / n : 0, rest: votes.length ? weight * (1 - n / votes.length) : 0 }
}

/** The average grade (a vetoed option gets nothing from that ballot) and the vetoes of one option. blank: what an ungraded option counts as (null: not at all). */
function average(ballots: Ballot[], id: number, blank: number | null) {
  let weight = 0, total = 0, vetoes = 0
  for (const b of ballots) {
    const v = b.votes.find(v => v.option === id), { veto, rest } = split(b)
    if (!v || (v.grade === BLANK && !v.veto && blank === null)) continue
    weight += rest
    if (v.veto) vetoes += veto
    else total += rest * (v.grade === BLANK ? blank! : v.grade)
  }
  return { weight, avg: weight ? total / weight : 0, vetoes }
}

/** The middle grade by weight, leaving out blanks and vetoes; halfway between the two middle ones if they differ. */
export function median(ballots: Ballot[], id: number) {
  const l = ballots.flatMap(b => b.votes.filter(v => v.option === id && !v.veto && v.grade !== BLANK).map(v => ({ grade: v.grade, w: b.weight }))).sort((a, b) => a.grade - b.grade)
  const half = sum(l.map(x => x.w)) / 2
  let seen = 0
  for (const [i, x] of l.entries()) {
    seen += x.w
    if (seen > half) return x.grade
    if (seen === half) return (x.grade + l[i + 1].grade) / 2
  }
  return null
}

/** How much weight prefers option i to option j. A vetoed option is below every graded one; blanks express no preference. */
function prefer(ballots: Ballot[], i: number, j: number) {
  return sum(ballots.map(b => {
    const [x, y] = [i, j].map(id => b.votes.find(v => v.option === id)).map(v => !v ? BLANK : v.veto ? -2 : v.grade)
    return x !== BLANK && y !== BLANK && x > y ? split(b).rest : 0
  }))
}

const EPS = 1e-9 // sums of split weights are not exact

/**
 * Multiple choice, best option first: the option whose worst head-to-head result is best.
 * Ties go to the fewest vetoes, then the highest average grade, then the greatest total of net preferences, then the order of the options.
 */
export function tallyChoice(options: Option[], ballots: Ballot[]) {
  const ids = options.map(o => o.id)
  const res = ids.map(id => {
    const others = ids.filter(j => j !== id)
    const over = Object.fromEntries(others.map(j => [j, prefer(ballots, id, j)])) as Record<number, number>
    const net = others.map(j => over[j] - prefer(ballots, j, id))
    return { id, ...average(ballots, id, null), median: median(ballots, id), over, worst: Math.min(0, ...net), net: sum(net) }
  })
  const by = [(x: typeof res[0]) => x.worst, (x: typeof res[0]) => -x.vetoes, (x: typeof res[0]) => x.avg, (x: typeof res[0]) => x.net]
  return res.sort((a, b) => by.map(f => f(b) - f(a)).find(d => Math.abs(d) > EPS) ?? 0)
}

export type Funded = { id: number, avg: number, vetoes: number, result: 'funded' | 'funded!' | 'not enough' | 'vetoed' | 'unfunded', funds: number }

/**
 * Budget: funds in proportion to the average share each option gets (grades are tenths of a percent), best first.
 * One option at a time is settled and set aside, and the rest is divided again: first a vetoed one (vetoes reach minVeto, a fraction
 * of all voters), then one over its maximum, a mandatory one under its minimum, and the one furthest below its minimum.
 */
export function tallyBudget(options: Option[], ballots: Ballot[], budget: number, minVeto: number): Funded[] {
  const avgs = options.map(o => average(ballots, o.id, 0)), all = sum(avgs.map(a => a.avg)), voters = totalWeight(ballots)
  const scored = options.map(({ id, min = 0, max = 0, mandatory }, i) => {
    const { avg, vetoes } = avgs[i], share = options.length === 1 ? 1 : all ? avg / all : 0, funds = share * budget
    const is = (score: number, result: Funded['result'], funds: number) => ({ score, id, avg, vetoes, result, funds })
    if (vetoes && vetoes >= voters * minVeto - EPS) return is(-4, 'vetoed', 0)
    if (max && funds > max) return is(-3, 'funded!', max)
    if (funds < min) return mandatory ? is(-2, 'funded', min) : is(funds / min - 1, 'not enough', 0)
    return is(share, funds ? 'funded' : 'unfunded', funds)
  }).sort((a, b) => b.score - a.score)
  const clean = scored.map(({ score: _, ...r }): Funded => r), last = clean[clean.length - 1]
  if (scored.length < 2 || scored[scored.length - 1].score >= 0) return clean
  const rest = ballots.map(b => ({ ...b, votes: b.votes.filter(v => v.option !== last.id) }))
  const again = tallyBudget(options.filter(o => o.id !== last.id), rest, budget - last.funds, minVeto)
  return [...again.map(r => ({ ...r, avg: clean.find(c => c.id === r.id)!.avg })), last]
}

/**
 * Range: the amounts the most voters accept, as one or more [low, high], and the share of voters who accept them.
 * lowVeto and highVeto: below the one and above the other, vetoes reach minVeto (a fraction of all voters).
 */
export function tallyRange(ballots: Ballot[], minVeto: number) {
  const l = ballots.flatMap(b => b.votes.filter(v => v.grade !== BLANK).map(v => ({ low: v.grade, high: v.gradeMax ?? v.grade, w: b.weight, veto: v.veto })))
  const voters = totalWeight(ballots), accept = (x: number) => sum(l.filter(v => v.low <= x && x <= v.high).map(v => v.w))
  const ends = [...new Set(l.flatMap(v => [v.low, v.high]))].sort((a, b) => a - b), best = Math.max(0, ...ends.map(accept))
  const ranges: [number, number][] = []
  ends.forEach((x, i) => {
    if (accept(x) < best) return
    if (i && ranges.length && ranges[ranges.length - 1][1] === ends[i - 1] && accept((ends[i - 1] + x) / 2) === best) ranges[ranges.length - 1][1] = x
    else ranges.push([x, x])
  })
  const avg = (k: 'low' | 'high') => l.length ? sum(l.map(v => v[k] * v.w)) / sum(l.map(v => v.w)) : 0
  const vetoed = (hit: (v: typeof l[0], x: number) => boolean) => (x: number) => sum(l.filter(v => v.veto && hit(v, x)).map(v => v.w)) >= Math.max(voters * minVeto, EPS)
  return {
    ranges, acceptance: voters ? best / voters : 0, lowAvg: avg('low'), highAvg: avg('high'),
    lowVeto: ends.filter(vetoed((v, x) => v.low >= x)).at(-1) ?? null, highVeto: ends.find(vetoed((v, x) => v.high <= x)) ?? null,
  }
}

/** Yes or no: how much weight for each. */
export function tallyYesNo(ballots: Ballot[]) {
  const [yes, no] = [1, 0].map(g => sum(ballots.filter(b => b.votes[0]?.grade === g).map(b => b.weight)))
  return { yes, no }
}
