<script lang="ts">
  import AmountPad from './AmountPad.svelte'
  import { money } from './lib/tx'

  // The customer's tip after a charge (the cashier hands them the phone): none, a percent of the charge, or a percent or amount of their own.
  // onpick gets the tip in dollars (NaN for a percent that is not a number); the charge screen checks and confirms it.
  let { amount, off = false, onpick }: { amount: number, off?: boolean, onpick: (tip: number) => void } = $props()
  const PCTS = [15, 20, 25] // PHP's TIP_DFTS
  let custom = $state<'' | '%' | '$'>(''), cents = $state(0), pct = $state('')
  const of = (p: number) => Math.round(amount * p) / 100
  const focus = (n: HTMLElement) => n.focus()

  function pick(e: Event) { e.preventDefault(); onpick(custom === '$' ? cents / 100 : pct.trim() === '' ? NaN : of(+pct)) }
</script>

<h1 data-testid="tip-title">Add a tip?</h1>
<p>Purchase: $<span data-testid="tip-amount">{money(amount)}</span></p>
{#if custom}
  <form onsubmit={pick}>
    {#if custom === '$'}<AmountPad bind:cents {off} />
    {:else}<label class="pct"><input data-testid="input-tip-pct" type="text" inputmode="decimal" bind:value={pct} use:focus /> %</label>{/if}
    <button data-testid="btn-tip-ok" type="submit">Add tip</button>
    <button class="plain" type="button" data-testid="btn-tip-back" onclick={() => custom = ''}>Back</button>
  </form>
{:else}
  <div class="tips">
    {#each PCTS as p}<button data-testid="tip-{p}" onclick={() => onpick(of(p))}><big>{p}%</big><small>${money(of(p))}</small></button>{/each}
    <button class="plain" data-testid="tip-pct" onclick={() => custom = '%'}>Custom %</button>
    <button class="plain" data-testid="tip-dollars" onclick={() => custom = '$'}>Custom $</button>
  </div>
  <button class="plain" data-testid="tip-none" onclick={() => onpick(0)}>No tip</button>
{/if}

<style>
  h1, p { text-align: center; }
  form { display: flex; flex-direction: column; gap: 8px; }
  .tips { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 8px; }
  .tips button { display: flex; flex-direction: column; align-items: center; min-height: 64px; }
  .tips button.plain { grid-column: span 1; min-height: 48px; }
  big { font-size: 1.4rem; }
  .pct { display: flex; align-items: center; gap: 8px; font-size: 1.4rem; }
  .pct input { flex: 1; font: inherit; padding: 12px; border: 1px solid #9aa39d; border-radius: 8px; }
  button.plain { background: none; border: 1px solid #1e7a3a; color: #1e7a3a; }
  button { width: 100%; }
</style>
