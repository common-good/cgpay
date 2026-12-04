<script lang="ts">
  import { onMount } from 'svelte'
  import { call, token } from './lib/auth'
  import { member } from './lib/accounts'

  let { oncancel }: { oncancel: () => void } = $props()
  let name = $state(''), sent = $state(false), err = $state(''), busy = $state(false)
  onMount(async () => { name = (await member())?.name ?? '' })

  async function send() {
    err = ''; busy = true
    try {
      const { status } = await call('close', { token: await token() })
      if (status === 200) sent = true; else err = 'Your request could not be sent. Try again later.'
    } catch { err = 'Asking to close your account needs a connection. Try again when you have a signal.' }
    busy = false
  }
</script>

<section class="page">
  <h1>Close my account</h1>
  {#if sent}
    <p data-testid="close-sent">Your request is on its way. We will email you within a few days.</p>
  {:else}
    <p>Closing your account{name ? ` (${name})` : ''}: we settle your balance and any pending payments, then close the account. This takes a few days; we will email you.</p>
    {#if err}<p class="err" role="alert" data-testid="close-error">{err}</p>{/if}
    <button class="danger" data-testid="btn-close-request" disabled={busy} onclick={send}>Request closing</button>
    <button data-testid="btn-close-cancel" onclick={oncancel}>Cancel</button>
  {/if}
</section>

<style>
  .page { display: flex; flex-direction: column; gap: 12px; }
  .danger { background: #b3261e; color: #fff; }
  .err { color: #b3261e; }
</style>
