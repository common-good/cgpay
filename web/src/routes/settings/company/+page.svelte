<script lang="ts">
  import StepShell from '$lib/components/StepShell.svelte'
  import { STEP_TITLES, goNext, saveStep } from '$lib/steps'
  import { SHORT_DESC_MAX, companyErr } from '$lib/company-validation'

  let { data } = $props()
  const v = $state({
    shortDesc: data.shortDesc, selling: data.selling, employees: data.employees, gross: data.gross, founded: data.founded, website: data.website,
    staleNudge: data.staleNudge, logo: '', description: data.description, giftThanks: data.giftThanks, private: data.private, tips: data.tips, cats: data.cats
  })
  let advanced = $state(false)
  let error = $state<string | null>(null)
  let saving = $state(false)

  async function submit(e: Event) {
    e.preventDefault()
    error = companyErr(v)
    if (error) return
    saving = true
    const r = await saveStep('company', { ...v, cats: [...v.cats] })
    if ('next' in r) goNext(r.next)
    else [error, saving] = [r.error, false]
  }
</script>

<svelte:head><title>{STEP_TITLES.company} - Common Good</title></svelte:head>

<StepShell title={STEP_TITLES.company} step="company" progress={data.progress} {error} {saving} onsubmit={submit}>
  <p>Tell us about {data.name}.</p>
  <div class="field">
    <label for="shortDesc">Short description</label>
    <input id="shortDesc" data-testid="shortDesc" maxlength={SHORT_DESC_MAX} bind:value={v.shortDesc} />
    <span>The company's products and services, all lowercase (at most {SHORT_DESC_MAX} characters).</span>
  </div>
  <div class="field">
    <label for="selling">Selling</label>
    <textarea id="selling" data-testid="selling" rows="3" bind:value={v.selling}></textarea>
    <span>One or more VERY SHORT descriptions (for example "food"), one per line, for what customers pay you for.</span>
  </div>
  <div class="field">
    <label for="cats">Categories</label>
    <select id="cats" data-testid="cats" multiple size="8" bind:value={v.cats}>
      {#each data.allCats as c (c.iid)}<option value={c.iid}>{c.sub ? '-- ' + c.name : c.name.toUpperCase()}</option>{/each}
    </select>
    <span>Hold down the Ctrl key to choose more than one.</span>
  </div>
  <div class="field">
    <label for="employees">Employees</label>
    <input id="employees" data-testid="employees" inputmode="numeric" bind:value={v.employees} />
  </div>
  <div class="field">
    <label for="gross">Annual gross</label>
    <input id="gross" data-testid="gross" inputmode="decimal" bind:value={v.gross} />
    <span>Approximate annual gross income.</span>
  </div>
  <div class="field">
    <label for="founded">Founded</label>
    <input id="founded" data-testid="founded" type="date" bind:value={v.founded} />
    <span>When did the company begin, approximately?</span>
  </div>
  <div class="field">
    <label for="website">Website</label>
    <input id="website" data-testid="website" autocomplete="url" bind:value={v.website} />
    <span>Especially if you want to accept payments on your website.</span>
  </div>
  <div class="field">
    <label><input type="checkbox" data-testid="private" bind:checked={v.private} /> Private</label>
    <span>Hide this company from the public (leave it out of public listings).</span>
  </div>
  <div class="field">
    <label><input type="checkbox" data-testid="tips" bind:checked={v.tips} /> Tips</label>
    <span>After each charge in the CGPay app, offer the customer a tip.</span>
  </div>

  {#if advanced}
    <div class="field">
      <label for="logo">Logo URL</label>
      <input id="logo" data-testid="logo" autocomplete="off" bind:value={v.logo} />
      <span>The web address of your logo, if you want it on your Common Good web page.</span>
    </div>
    <div class="field">
      <label for="description">Description</label>
      <textarea id="description" data-testid="description" rows="5" bind:value={v.description}></textarea>
      <span>What the company does, for your Common Good web page, in markdown (optional).</span>
    </div>
    <div class="field">
      <label for="staleNudge">Nudge every (days)</label>
      <input id="staleNudge" data-testid="staleNudge" inputmode="numeric" bind:value={v.staleNudge} />
      <span>Days to wait before reminding a customer to pay an invoice you sent (0 means never).</span>
    </div>
    <div class="field">
      <label for="giftThanks">Gift thanks</label>
      <textarea id="giftThanks" data-testid="giftThanks" rows="3" bind:value={v.giftThanks}></textarea>
      <span>More text at the bottom of the emails thanking your donors, in markdown (optional).</span>
    </div>
  {:else}
    <button type="button" class="link-button" data-testid="btn-advanced" onclick={() => advanced = true}>Advanced settings</button>
  {/if}
</StepShell>

<style>
  .link { justify-self: start; border: 0; padding: 0; background: none; color: var(--cg-link, inherit); text-decoration: underline; cursor: pointer; }
</style>
