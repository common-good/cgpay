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
<section class="card stack pad">
  <p>Purchase: $<span data-testid="tip-amount">{money(amount)}</span></p>
  {#if custom}
    <form class="stack" onsubmit={pick}>
      {#if custom === '$'}<AmountPad bind:cents {off} />
      {:else}<label class="pct"><input data-testid="input-tip-pct" type="text" inputmode="decimal" bind:value={pct} use:focus /> %</label>{/if}
      <button class="btn btn-primary" data-testid="btn-tip-ok" type="submit">Add tip</button>
      <button class="btn btn-secondary" type="button" data-testid="btn-tip-back" onclick={() => custom = ''}>Back</button>
    </form>
  {:else}
    <div class="btns">
      {#each PCTS as p}<button class="btn btn-primary pick" data-testid="tip-{p}" onclick={() => onpick(of(p))}><big>{p}%</big><small>${money(of(p))}</small></button>{/each}
    </div>
    <div class="btns">
      <button class="btn btn-secondary" data-testid="tip-pct" onclick={() => custom = '%'}>Custom %</button>
      <button class="btn btn-secondary" data-testid="tip-dollars" onclick={() => custom = '$'}>Custom $</button>
    </div>
    <button class="btn btn-secondary" data-testid="tip-none" onclick={() => onpick(0)}>No tip</button>
  {/if}
</section>

<style>
  h1, p { text-align: center; }
  .pick { flex-direction: column; gap: 0; min-height: 64px; padding: 0; }
  big { font-size: var(--fs-xl); }
  .pct { display: flex; align-items: center; gap: var(--sp-2); font-size: var(--fs-xl); }
</style>
