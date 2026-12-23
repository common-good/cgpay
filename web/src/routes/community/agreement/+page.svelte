<script lang="ts">
  import StepShell from '$lib/components/StepShell.svelte'
  import { STEP_TITLES, goNext, saveStep } from '$lib/steps'
  import { validateAgreement } from '$lib/signup-validation'
  import { phpUrl } from '$lib/utils'

  let { data } = $props()
  const v = $state({ agreementAccepted: false })
  let error = $state<string | null>(null), saving = $state(false)

  async function submit(e: Event) {
    e.preventDefault()
    if ((error = validateAgreement(v.agreementAccepted))) return
    saving = true
    const r = await saveStep('agree', v)
    if ('next' in r) goNext(r.next)
    else [error, saving] = [r.error, false]
  }
</script>

<svelte:head><title>{STEP_TITLES.agree} - Common Good</title></svelte:head>

<StepShell title={STEP_TITLES.agree} progress={data.progress} {error} {saving} label="I agree" onsubmit={submit}>
  <p>In using the Common Good payment system, you agree to the terms of the <a href={phpUrl('community/agreement/read=1')} target="_blank" rel="noopener">Common Good Agreement</a>. Please read it.</p>
  <label class="check">
    <input type="checkbox" data-testid="agreementAccepted" bind:checked={v.agreementAccepted} />
    <span>{data.co ? `I commit ${data.name} to the Common Good Agreement.` : 'I agree to the Common Good Agreement.'}</span>
  </label>
</StepShell>

<style>
  .check { display: flex; gap: var(--sp-2); align-items: flex-start; }
</style>
