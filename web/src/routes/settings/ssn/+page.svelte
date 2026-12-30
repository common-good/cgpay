<script lang="ts">
  import StepShell from '$lib/components/StepShell.svelte'
  import { STEP_TITLES, goNext, saveStep } from '$lib/steps'
  import { cleanSsn, dobErr, ssnErr } from '$lib/verifyid-validation'
  import { validateFullName } from '$lib/signup-validation'

  let { data } = $props()
  const v = $state({ legalName: data.legalName, federalId: '', dob: '' })
  let error = $state<string | null>(null)
  let saving = $state(false)
  const title = $derived(data.mode === 'irs' ? 'Correct your name or SSN' : data.mode === 'dob' ? 'Confirm your birth date' : 'Confirm your SSN')

  async function submit(e: Event) {
    e.preventDefault()
    error = data.mode === 'dob' ? dobErr(v.dob) : ssnErr(v.federalId) ?? (data.mode === 'irs' ? validateFullName(v.legalName) : null)
    if (error) return
    saving = true
    const r = await saveStep('ssn', { ...v, federalId: cleanSsn(v.federalId) })
    if ('next' in r) goNext(r.next)
    else [error, saving] = [r.error, false]
  }
</script>

<svelte:head><title>{STEP_TITLES.ssn} - Common Good</title></svelte:head>

<StepShell {title} step="ssn" progress={data.progress} {error} {saving} label="Submit" onsubmit={submit}>
  {#if data.mode === 'irs'}
    <p data-testid="irs-notice">The IRS could not match the name and social security number you gave us, which we need for your tax forms. Please type your legal name exactly as it appears on your Social Security card, and your social security number.</p>
    <div class="field">
      <label for="legalName">Legal name</label>
      <input id="legalName" data-testid="legalName" autocomplete="name" bind:value={v.legalName} />
    </div>
  {:else}
    <p>We could not verify your {data.mode === 'dob' ? 'birth date' : 'social security number'} automatically. Please type it again (carefully), in case there was a typo.</p>
  {/if}

  {#if data.mode === 'dob'}
    <div class="field">
      <label for="dob">Birth date</label>
      <input id="dob" data-testid="dob" type="date" autocomplete="off" bind:value={v.dob} />
    </div>
  {:else}
    <div class="field">
      <label for="federalId">Social security number</label>
      <input id="federalId" data-testid="federalId" type="password" inputmode="numeric" autocomplete="off" bind:value={v.federalId} />
    </div>
  {/if}
</StepShell>
