<script lang="ts">
  import { letter, plain } from '$lib/democracy'
  import type { Result } from '$lib/server/vote-count'

  // The count of one question, best option first, with the voters' comments.
  type Props = { result: Result, options: { id: number, text: string, min: number, max: number }[], budget: number }
  let { result: r, options, budget }: Props = $props()

  const FUNDED = { funded: 'Funded', 'funded!': 'Funded in full', 'not enough': 'Below its minimum', vetoed: 'Vetoed', unfunded: 'Nothing' }
  const n = (x: number, digits = 0) => x.toLocaleString('en-US', { maximumFractionDigits: digits })
  const pct = (part: number, all: number) => `${n(all ? part / all * 100 : 0, 1)}%`
  const name = (id: number) => plain(options.find(o => o.id === id)?.text ?? '')
  const order = $derived((r.choice ?? r.budget ?? options).map(o => o.id)), named = $derived(!!(r.choice || r.budget))
  const comments = $derived(order.map(id => ({ id, l: r.comments[id] ?? [] })).filter(c => c.l.length))
</script>

<p class="muted" data-testid="voters">{r.direct} voted themselves{r.voters > r.direct ? `, and their votes counted for ${r.voters - r.direct} more who had chosen them as proxies` : ''}.</p>
{#if r.unread}<p class="alert alert-warn" data-testid="unread">{r.unread} {r.unread === 1 ? 'ballot' : 'ballots'} could not be read and did not count.</p>{/if}

{#if r.choice}
  <div class="scroll"><table data-testid="result">
    <thead><tr><th>Option</th><th>Average</th><th>Middle</th><th>Vetoes</th></tr></thead>
    <tbody>{#each r.choice as o, i (o.id)}<tr class:best={!i}><td>{name(o.id)}</td><td>{o.weight ? letter(o.avg) : '-'}</td><td>{o.median === null ? '-' : letter(o.median)}</td><td>{n(o.vetoes, 1)}</td></tr>{/each}</tbody>
  </table></div>
  <p class="muted">The first option is the one that does best when each option is compared with every other one: how many voters graded it higher, and how many lower.</p>
{:else if r.budget}
  <div class="scroll"><table data-testid="result">
    <thead><tr><th>Option</th><th>Result</th><th>Amount</th><th>Of the total</th><th>Average vote</th><th>Vetoes</th></tr></thead>
    <tbody>{#each r.budget as o (o.id)}<tr><td>{name(o.id)}</td><td>{FUNDED[o.result]}</td><td>{n(o.funds)}</td><td>{pct(o.funds, budget)}</td><td>{n(o.avg / 10, 1)}%</td><td>{n(o.vetoes, 1)}</td></tr>{/each}</tbody>
  </table></div>
{:else if r.range}
  <p data-testid="result"><b>{r.range.ranges.map(([a, b]) => a === b ? n(a) : `${n(a)} to ${n(b)}`).join(' or ')}</b> is acceptable to the most voters ({n(r.range.acceptance * 100, 1)}%).</p>
  <p class="muted">On average, the lowest amount chosen was {n(r.range.lowAvg)} and the highest {n(r.range.highAvg)}.{r.range.lowVeto === null ? '' : ` Amounts below ${n(r.range.lowVeto)} are vetoed.`}{r.range.highVeto === null ? '' : ` Amounts above ${n(r.range.highVeto)} are vetoed.`}</p>
{:else if r.yesNo}
  {@const all = r.yesNo.yes + r.yesNo.no}
  <p data-testid="result"><b>Yes {pct(r.yesNo.yes, all)}</b> ({r.yesNo.yes}), <b>no {pct(r.yesNo.no, all)}</b> ({r.yesNo.no})</p>
{/if}

{#if comments.length}
  <details open={r.type === 'E'}>
    <summary data-testid="btn-comments">{r.type === 'E' ? 'Answers' : 'Comments'} ({comments.reduce((s, c) => s + c.l.length, 0)})</summary>
    {#each comments as c (c.id)}
      {#if named}<h3>{name(c.id)}</h3>{/if}
      <ul data-testid="comments">{#each c.l as x, i (i)}<li>{#if x.veto}<b>Veto:</b> {/if}{x.text}</li>{/each}</ul>
    {/each}
  </details>
{/if}

<style>
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: var(--fs-sm); }
  th, td { padding: var(--sp-2) var(--sp-3); text-align: right; border-bottom: 1px solid var(--cg-border); }
  th:first-child, td:first-child { text-align: left; overflow-wrap: anywhere; min-width: 8em; }
  .best { font-weight: 600; }
  h3 { font-size: var(--fs-base); margin: var(--sp-3) 0 0; }
  li { white-space: pre-line; overflow-wrap: anywhere; }
</style>
