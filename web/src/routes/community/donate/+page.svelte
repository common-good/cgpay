<script lang="ts">
  import StepShell from '$lib/components/StepShell.svelte'
  import { STEP_TITLES, goNext, saveStep } from '$lib/steps'
  import { phpUrl } from '$lib/utils'

  let { data } = $props()
  const v = $state({ amtChoice: data.amtChoice, amount: '', period: data.period, honor: 'honor', honored: '' })
  let honoring = $state(false), error = $state<string | null>(null), saving = $state(false)
  const usd = (n: number) => '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 })

  async function submit(e: Event) {
    e.preventDefault()
    error = null
    saving = true
    const r = await saveStep('donate', { ...v, honored: honoring ? v.honored : '' })
    if ('next' in r) goNext(r.next)
    else [error, saving] = [r.error, false]
  }
</script>

<svelte:head><title>{STEP_TITLES.donate} - Common Good</title></svelte:head>

<StepShell title="Donate to Common Good" step="donate" progress={data.progress} {error} {saving} label="Donate" onsubmit={submit}>
  <p>Thank you for partnering with us to create a Common Good Economy and thank you for considering a tax-deductible donation.</p>
  <p data-testid="gift-tip">
    {#if data.periods.some(([k]) => k === 'once')}Most members choose to donate.{:else}Most members choose to donate: monthly, quarterly, or yearly -- think of it as an optional membership fee while we are scaling up.{/if}
    {#if data.was}<span data-testid="gift-was">If you choose a new recurring donation, it will replace your existing {data.was.period} donation of {usd(data.was.amount)}.</span>{/if}
    {#if !data.co}The most common amounts chosen are $50 and $25.{/if}
  </p>
  <p>To donate an amount not listed (including ZERO), choose "Water" (and fill in the amount).</p>
  <p><b>NOTE: This is a donation, not a deposit.</b> Thank you for your support!</p>

  <div class="field">
    <label for="amtChoice">Donation</label>
    <select id="amtChoice" data-testid="amtChoice" bind:value={v.amtChoice}>
      {#each data.levels as [n, label] (n)}<option value={n}>{label}</option>{/each}
    </select>
  </div>
  {#if v.amtChoice === -1}
    <div class="field">
      <label for="amount">Amount</label>
      <input id="amount" data-testid="amount" inputmode="decimal" bind:value={v.amount} />
    </div>
  {/if}
  <div class="field">
    <label for="period">When</label>
    <select id="period" data-testid="period" bind:value={v.period}>
      {#each data.periods as [k, label] (k)}<option value={k}>{label}</option>{/each}
    </select>
    <small class="muted">If you choose a recurring donation, you can stop it at any time.</small>
  </div>
  {#if honoring}
    <div class="field">
      <label for="honor">Honoring</label>
      <span class="row">
        <select id="honor" data-testid="honor" bind:value={v.honor}>
          {#each Object.entries(data.honors) as [k, label] (k)}<option value={k}>{label}</option>{/each}
        </select>
        <input data-testid="honored" aria-label="Whom or what" placeholder="whom or what" bind:value={v.honored} />
      </span>
    </div>
  {:else}
    <button type="button" class="btn btn-ghost" data-testid="btn-honor" onclick={() => (honoring = true)}>In honor or memory of someone</button>
  {/if}
  {#if !data.periods.some(([k]) => k === 'once')}
    <p><small><a href={phpUrl('help/why-no-one-time-option')} target="_blank" rel="noopener" data-testid="why-no-once">Why no option for a one-time donation?</a></small></p>
  {/if}
</StepShell>

<style>
  .row { display: flex; flex-wrap: wrap; gap: var(--sp-2); align-items: center; }
</style>
