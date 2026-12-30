<script lang="ts">
  import { onMount } from 'svelte'
  import { goto } from '$app/navigation'
  import { CO_TYPES, coInput, validateCo, type CoErrors, type CoInput } from '$lib/signup-co'
  import { phpUrl } from '$lib/utils'

  let { data } = $props()
  const v = $state({ coType: '', fullName: data.fullName, legalName: '', email: '', zip: '', phone: data.phone, selling: '', sellCG: true, founded: '', federalId: '', code: '', agreementAccepted: false })
  let errors = $state<CoErrors>({})
  let submitError = $state<string | null>(null)
  let submitting = $state(false)

  onMount(() => { v.code = new URLSearchParams(location.search).get('code') ?? '' })

  async function submit(e: Event) {
    e.preventDefault()
    submitError = null
    errors = validateCo(coInput(v))
    if (Object.keys(errors).length) return
    submitting = true
    try {
      const res = await fetch('/api/signup-co', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...v, signedIn: !!data.user }) })
      const r = await res.json().catch(() => ({}))
      if (r.url) { window.location.href = r.url; return }
      if (r.co) {
        sessionStorage.setItem('signupCo', JSON.stringify({ co: r.co, coName: r.coName })) // /signup sends these answers along
        await goto('/signup')
        return
      }
      errors = r.errors ?? {}
      submitError = errors.form ?? (r.errors ? null : r.message ?? `That did not work (${res.status}). Please try again.`)
    } catch {
      submitError = 'That did not work. Please check your connection and that your browser lets this site store data, then try again.'
    }
    submitting = false
  }
</script>

<svelte:head><title>Open a company account - Common Good</title></svelte:head>

{#snippet field(k: keyof CoInput, label: string, attrs: Record<string, unknown> = {}, help = '')}
  <div class="field">
    <label for={k}>{label}</label>
    <input id={k} data-testid={k} type="text" bind:value={v[k] as string} aria-invalid={!!errors[k]} {...attrs} />
    {#if help}<span class="muted">{help}</span>{/if}
    {#if errors[k]}<span class="field-err" role="alert">{errors[k]}</span>{/if}
  </div>
{/snippet}

<main class="auth">
  <div class="auth-card" role="region" aria-labelledby="co-h1">
    <div class="auth-head">
      <h1 id="co-h1">Open a company account</h1>
      {#if data.manager}
        <p data-testid="co-manager">The account is created right away, with {data.manager} as its manager. Then we guide you through a few short steps.</p>
      {:else}
        <p data-testid="co-visitor">After this form you open your own personal account, for signing in to the company account. The company account is created as soon as yours is ready, with you as its manager.</p>
        <p>Already have a personal account? <a class="link" href="/login">Sign in</a> first.</p>
      {/if}
    </div>

    <form class="stack" onsubmit={submit} novalidate>
      <div class="field">
        <label for="coType">Type of company</label>
        <select id="coType" data-testid="coType" bind:value={v.coType} aria-invalid={!!errors.coType}>
          <option value="">Choose...</option>
          {#each CO_TYPES as name, i (i)}{#if name}<option value={String(i)}>{name}</option>{/if}{/each}
        </select>
        {#if errors.coType}<span class="field-err" role="alert">{errors.coType}</span>{/if}
      </div>
      {@render field('fullName', 'Company name', { autocomplete: 'organization' })}
      {@render field('legalName', 'Legal name (if different)')}
      {@render field('email', 'Company email', { type: 'email' })}
      {@render field('zip', 'Postal code', { inputmode: 'numeric', autocomplete: 'postal-code' })}
      {@render field('phone', 'Company phone', { type: 'tel' })}
      {@render field('selling', 'Selling', {}, 'A VERY SHORT description (for example "food") of what customers pay you for. Both of you see it on each sale.')}
      {@render field('founded', 'Founded', { type: 'date' }, 'When did the company begin, approximately?')}
      {@render field('federalId', 'Federal ID', { autocomplete: 'off', inputmode: 'numeric' }, "The company's Employer ID Number (EIN).")}
      <div class="field">
        <label class="check"><input type="checkbox" data-testid="sellCG" bind:checked={v.sellCG} /> Accept customers' cash in exchange for your Common Good credit (recommended)</label>
      </div>
      <div class="field">
        <label class="check">
          <input type="checkbox" data-testid="agreementAccepted" bind:checked={v.agreementAccepted} />
          <span>I commit this company to the <a class="link" href={phpUrl('community/agreement')} target="_blank" rel="noopener">Common Good Agreement</a>.</span>
        </label>
        {#if errors.agreementAccepted}<span class="field-err" role="alert">{errors.agreementAccepted}</span>{/if}
      </div>

      {#if submitError}<p class="alert alert-error" role="alert">{submitError}</p>{/if}
      <button type="submit" class="btn btn-primary btn-block" data-testid="btn-save" disabled={submitting}>{submitting ? 'Saving...' : data.user ? 'Open the account' : 'Continue'}</button>
    </form>
  </div>
</main>
