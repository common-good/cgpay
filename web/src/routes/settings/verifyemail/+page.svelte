<script lang="ts">
  import StepShell from '$lib/components/StepShell.svelte'
  import { STEP_TITLES, saveStep } from '$lib/steps'

  let { data } = $props()
  const v = $state({ email: data.email })
  let sentTo = $state<string | null>(null), error = $state<string | null>(null), saving = $state(false)

  async function submit(e: Event) {
    e.preventDefault()
    error = sentTo = null
    saving = true
    const r = await saveStep('verifyemail', v)
    if ('next' in r) sentTo = v.email.trim()
    else error = r.error
    saving = false
  }
</script>

<svelte:head><title>{STEP_TITLES.verifyemail} - Common Good</title></svelte:head>

<StepShell title={STEP_TITLES.verifyemail} step="verifyemail" progress={data.progress} {error} {saving} label="Send the link again" onsubmit={submit}>
  <p>We sent a confirmation link to <b>{sentTo ?? data.email}</b>. Click it to continue. If it does not show up right away, check your Spam folder.</p>
  {#if sentTo}<p class="alert alert-info" role="status" data-testid="sent">Email sent.</p>{/if}
  <div class="field">
    <label for="email">Not there, or the wrong address? Correct it here and send the link again.</label>
    <input id="email" type="email" data-testid="email" autocomplete="email" bind:value={v.email} />
  </div>
</StepShell>
