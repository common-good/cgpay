<script lang="ts">
  import type { Snippet } from 'svelte'
  import { fmtMoney } from '$lib/money'

  // One transaction in a list: its date, the other party and description, and the amount. signed: show + or - and say which way it went (Recent activity); else the bare amount (a pending list).
  // mark: a word after the description (reversed, refund requested, waiting ...), in the warning color if warn. tip: the tip included in the amount. end: what goes after the amount (the undo button).
  type Props = { created: number, counterparty: string, description: string, amount: number, tip?: number, signed?: boolean, mark?: string, warn?: boolean, end?: Snippet }
  let { created, counterparty, description, amount, tip = 0, signed = true, mark = '', warn = false, end }: Props = $props()
  const d = $derived(new Date(created * 1000))
  const old = $derived(created < Date.now() / 1000 - 365 * 86400)
</script>

<li class="tx" data-testid="tx">
  <time class="tx-date" datetime={d.toISOString().slice(0, 10)}>
    <span class="md">{d.toLocaleDateString('en-US', { month: 'short' })} {String(d.getDate()).padStart(2, '0')}</span>{#if old}<span class="yr">{d.getFullYear()}</span>{/if}
  </time>
  <span class="row-text">
    <span class="row-title">{#if signed}<span class="sr-only">{amount >= 0 ? 'Received from' : 'Paid to'}</span> {/if}{counterparty}</span>
    {#if description || mark || tip}<span class="row-sub">{description}{#if tip}<span data-testid="tx-tip">{description ? ' \u00b7 ' : ''}incl. {fmtMoney(tip)} tip</span>{/if}{#if mark}<span class:warn data-testid="tx-{mark.replaceAll(' ', '-')}">{description || tip ? ' \u00b7 ' : ''}{mark}</span>{/if}</span>{/if}
  </span>
  <span class="amt" class:in={amount >= 0}>{signed ? (amount >= 0 ? '+' : '-') : ''}{fmtMoney(Math.abs(amount))}</span>
  {@render end?.()}
</li>

<style>
  .tx { display: flex; align-items: flex-start; gap: var(--sp-3); padding: var(--sp-3) var(--sp-4); }
  :global(.sheet) .tx { padding: var(--sp-3) 0; }
  .tx-date, .tx .row-title, .amt { font-size: 15px; line-height: 1.35; }
  .tx-date { display: grid; justify-items: start; flex: 0 0 4.2em; color: var(--cg-text-muted); font-variant-numeric: tabular-nums; }
  .tx-date .md { font-weight: 600; color: var(--cg-text); }
  .tx-date .yr { font-size: 11px; line-height: 1.2; }
  .tx .row-title { font-weight: 500; }
  .tx .row-sub { font-size: 13px; }
  .row-text .row-title, .row-text .row-sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .amt { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .amt.in { color: var(--cg-green); }
  .warn { color: var(--cg-warn); font-weight: 600; }
</style>
