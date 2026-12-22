<script lang="ts">
  import StepShell from '$lib/components/StepShell.svelte'
  import { STEP_TITLES, goNext, saveStep } from '$lib/steps'
  import { backingAmt } from '$lib/share-validation'
  import { phpUrl } from '$lib/utils'

  let { data } = $props()
  const v = $state({ amtChoice: data.amtChoice, amount: '' })
  let error = $state<string | null>(null), saving = $state(false)

  async function submit(e: Event) {
    e.preventDefault()
    if ((error = backingAmt(v.amtChoice, v.amount)[1])) return
    saving = true
    const r = await saveStep('backing', v)
    if ('next' in r) goNext(r.next)
    else [error, saving] = [r.error, false]
  }
</script>

<svelte:head><title>{STEP_TITLES.backing} - Common Good</title></svelte:head>

<StepShell title="Backing Promise" step="backing" progress={data.progress} {error} {saving} label="Promise" onsubmit={submit}>
  <p>Backing makes it possible for your community and region to make investments, loans, and grants. Whereas bank investments are backed (partially) by the FDIC, Common Good investments, loans, and grants are backed by the members.</p>
  <p>In the event of a cash crunch within one year of today, you agree to increase your balance, within 7 days, by the backing amount you chose and to bring your balance up to that new target at least once a week until the cash crunch ends. If your Common Good Community <i>ends</i> instead of recovering, the amount you chose to back becomes a donation (from you to your Common Good Community and Region, for all the great things it funded) [<a href={phpUrl('help/backing-example')}>example</a>].</p>
  <details>
    <summary>More</summary>
    <p>Please choose a dollar amount you will back, for 12 months. This limited promise we all make to each other assures that any <i>other</i> credit in your account is 100% backed -- by Dollars and/or collateral and/or Backing Promises. This promise comes into play only if there is a <a href={phpUrl('help/cashflow')}>cash crunch</a>.</p>
    <p>When you receive a reminder message a week ahead of a year from now, you can renew, decrease, or increase your backing amount. If you take no action before the renewal date, your backing promise is automatically renewed unchanged for another 12 months.</p>
  </details>
  <p>"If there is a cash crunch within the next 12 months, I promise to buy this amount of Common Good credit to back the system as described above."</p>

  <div class="field">
    <label for="amtChoice">Amount</label>
    <select id="amtChoice" data-testid="amtChoice" bind:value={v.amtChoice}>
      {#each data.levels as n (n)}<option value={n}>${n.toLocaleString('en-US')}</option>{/each}
      <option value={-1}>Other</option>
    </select>
  </div>
  {#if v.amtChoice === -1}
    <div class="field">
      <label for="amount">Amount to back (minimum $1)</label>
      <input id="amount" data-testid="amount" inputmode="numeric" bind:value={v.amount} />
    </div>
  {/if}
  <p><small><b>Note:</b> Every year you will be invited to make another backing promise for the next 12 months.</small></p>
</StepShell>
