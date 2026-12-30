<script lang="ts">
  import StepShell from '$lib/components/StepShell.svelte'
  import { STEP_TITLES, goNext, saveStep } from '$lib/steps'
  import { crumbsPct } from '$lib/share-validation'

  let { data } = $props()
  const v = $state({ crumbs: data.crumbs })
  let error = $state<string | null>(null), saving = $state(false)

  async function submit(e: Event) {
    e.preventDefault()
    if (data.co && !v.crumbs.trim()) { error = 'Please type a percentage (zero is fine).'; return }
    if ((error = crumbsPct(v.crumbs)[1])) return
    saving = true
    const r = await saveStep('crumbs', v)
    if ('next' in r) goNext(r.next)
    else [error, saving] = [r.error, false]
  }
</script>

<svelte:head><title>{STEP_TITLES.crumbs} - Common Good</title></svelte:head>

<StepShell title="Share When You Receive" step="crumbs" progress={data.progress} {error} {saving} onsubmit={submit}>
  <p>Contribute a small percentage of every payment you receive. For example, 1% means donate one penny of each dollar you receive. Smaller amounts such as 0.5% are also very welcome (the average amount people choose is about 1.1%).</p>
  <p>Your gift supports democratic community funding of whatever we decide together is important. PLUS if you accept credit cards, this gift even just in the short term allows Common Good to save you (and everyone else) about 2% on credit card fees in the long term. If you do not wish to contribute crumbs, type a zero.</p>

  <div class="field">
    <label for="crumbs">Contribution percentage</label>
    <span class="row"><input id="crumbs" data-testid="crumbs" inputmode="decimal" bind:value={v.crumbs} /> %</span>
    <small class="muted">Percentage to contribute on each payment you receive</small>
  </div>
</StepShell>

<style>
  .row { display: flex; gap: var(--sp-2); align-items: center; }
</style>
