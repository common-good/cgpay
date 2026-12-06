<script lang="ts">
  import { phpUrl } from '$lib/utils'
  import type { FullAutoFill } from 'svelte/elements'
  import StepShell from '$lib/components/StepShell.svelte'
  import { STEP_TITLES, saveStep } from '$lib/steps'

  let { data } = $props()
  const v = $state({ ...data.values, pass: '', years: '', months: '' })
  let changing = $state(!data.step0) // name, email and phone were given at signup; on a later visit they are what people come to change
  let error = $state<string | null>(null)
  let saving = $state(false)
  const emailChanged = $derived(v.email.trim().toLowerCase() !== data.values.email && !data.admin)

  async function submit(e: Event) {
    e.preventDefault()
    error = null
    if (v.owns === null) { error = 'Say whether you own or rent.'; return }
    saving = true
    const r = await saveStep('contact', v)
    if ('next' in r) window.location.href = phpUrl(r.next)
    else [error, saving] = [r.error, false]
  }
</script>

<svelte:head><title>{STEP_TITLES.contact} - Common Good</title></svelte:head>

{#snippet text(id: keyof typeof v, label: string, auto: FullAutoFill | '' = '', type = 'text')}
  <div class="field">
    <label for={id}>{label}</label>
    <input {id} data-testid={id} {type} autocomplete={auto || undefined} bind:value={v[id] as string} />
  </div>
{/snippet}

{#snippet state(id: 'state' | 'state2')}
  <div class="field">
    <label for={id}>State</label>
    <select {id} data-testid={id} bind:value={v[id]}>
      <option value={0}>Choose a state</option>
      {#each data.states as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
    </select>
  </div>
{/snippet}

<StepShell title={STEP_TITLES.contact} step="contact" progress={data.progress} {error} {saving} onsubmit={submit}>
  {#if changing}
    {@render text('fullName', data.co ? 'Company name' : 'Your name', 'name')}
    {@render text('email', 'Email', 'email', 'email')}
    {#if emailChanged}{@render text('pass', 'Your password (to change the email address)', 'current-password', 'password')}{/if}
    {@render text('phone', 'Phone', 'tel', 'tel')}
  {:else}
    <p class="who" data-testid="who"><span>{v.fullName}</span> <span>{v.email}</span> <span>{v.phone}</span>
      <button type="button" class="btn btn-link" data-testid="btn-change" onclick={() => (changing = true)}>Change</button></p>
  {/if}

  <fieldset class="stack">
    <legend>{data.co ? 'Where the company is' : 'Where you live'}</legend>
    {@render text('address', 'Street address', 'street-address')}
    {@render text('city', 'City', 'address-level2')}
    {@render state('state')}
    {@render text('zip', 'ZIP code', 'postal-code')}
  </fieldset>

  <label><input type="checkbox" data-testid="same" bind:checked={v.same} /> My mailing address is the same</label>
  {#if !v.same}
    <fieldset class="stack">
      <legend>Mailing address</legend>
      {@render text('address2', 'Street address or PO box')}
      {@render text('city2', 'City')}
      {@render state('state2')}
      {@render text('zip2', 'ZIP code')}
    </fieldset>
  {/if}

  {#if data.step0}
    <fieldset class="field">
      <legend>How long have you been at this address (roughly)?</legend>
      <span class="row"><input id="years" data-testid="years" inputmode="numeric" bind:value={v.years} aria-label="Years" /> years
        <input id="months" data-testid="months" inputmode="numeric" bind:value={v.months} aria-label="Months" /> months</span>
    </fieldset>
  {/if}

  <fieldset class="field">
    <legend>Do you own or rent this address?</legend>
    <label><input type="radio" name="owns" data-testid="owns-own" checked={v.owns === true} onchange={() => (v.owns = true)} /> Own</label>
    <label><input type="radio" name="owns" data-testid="owns-rent" checked={v.owns === false} onchange={() => (v.owns = false)} /> Rent</label>
  </fieldset>
</StepShell>

<style>
  .who { display: flex; flex-wrap: wrap; gap: var(--sp-2); align-items: baseline; margin: 0; }
  .row { display: flex; gap: var(--sp-2); align-items: center; }
  .row input { width: 5em; }
  fieldset { border: 0; padding: 0; margin: 0; }
  legend { font-weight: 600; margin-bottom: var(--sp-2); }
</style>
