<script lang="ts">
  import { onMount } from 'svelte'
  import { call, token } from './lib/auth'
  import { current } from './lib/accounts'
  import { noCardCode } from './lib/qr'
  import { closePlan, closeDone, canClose, needsBank, isDone, notDone, type CloseInfo } from '$lib/close-account'

  // Close my account (for the account in use, which may be a company the member manages): first what closing would do, then the password.
  // onleave: the account is gone or closed, so the app signs out; onlive: open a live page (to connect or change the bank account).
  let { oncancel, onleave, onlive }: { oncancel: () => void, onleave: () => void, onlive: (to: string) => void } = $props()
  let info = $state<CloseInfo | null>(null), done = $state<CloseInfo | null>(null), password = $state(''), err = $state(''), busy = $state(false)

  async function ask(body: Record<string, string | boolean>) {
    const actorId = noCardCode((await current())?.device?.accountId ?? '')
    return call('close', { token: await token(), actorId, ...body })
  }

  onMount(async () => {
    try {
      const { status, data } = await ask({ check: true })
      if (status === 200) info = data; else err = 'Closing is not possible just now. Try again later.'
    } catch { err = 'Closing your account needs a connection. Try again when you have a signal.' }
  })

  async function close(choice = '') {
    err = ''; busy = true
    try {
      const { status, data } = await ask({ password, choice })
      if (status === 200 && isDone(data.outcome)) done = data
      else if (status === 200) err = notDone(data.outcome)
      else err = data?.error === 'bad-password' ? 'That password is not right.' : data?.error === 'flooding' ? 'Too many tries. Try again later.' : 'Closing did not work just now. Try again later.'
    } catch { err = 'Closing your account needs a connection. Try again when you have a signal.' }
    busy = false
  }
</script>

<section class="page">
  <h1>Close my account</h1>
  {#if done}
    <p data-testid="close-done">{closeDone(done)}</p>
    {#if ['deleted', 'closed'].includes(done.outcome) && !done.co}<button data-testid="btn-close-leave" onclick={onleave}>OK</button>
    {:else}<button data-testid="btn-close-back" onclick={oncancel}>OK</button>{/if}
  {:else if info}
    <p><b>{info.name}</b> ({info.qid})</p>
    <p data-testid="close-plan">{closePlan(info)}</p>
    {#if needsBank(info.outcome)}<button data-testid="btn-close-bank" onclick={() => onlive('settings/fund')}>{info.last4 ? 'Change the bank account' : 'Connect a bank account'}</button>{/if}
    {#if canClose(info.outcome)}
      <label for="close-pw">Your password</label>
      <input id="close-pw" type="password" data-testid="input-close-password" autocomplete="current-password" bind:value={password} />
      {#if err}<p class="err" role="alert" data-testid="close-error">{err}</p>{/if}
      {#if info.outcome === 'nobank'}
        <button class="danger" data-testid="btn-close-donate" disabled={busy || !password} onclick={() => close('donate')}>Give the balance to Common Good and close</button>
      {:else if info.outcome === 'draw'}
        <button class="danger" data-testid="btn-close-draw" disabled={busy || !password} onclick={() => close('draw')}>The bank account is right: draw the money and close</button>
      {:else if info.outcome === 'onlymanager'}
        <button data-testid="btn-close-ask" disabled={busy || !password} onclick={() => close()}>Ask Common Good to close it</button>
      {:else}
        <button class="danger" data-testid="btn-close-confirm" disabled={busy || !password} onclick={() => close()}>{info.outcome === 'delete' ? 'Delete' : 'Close'} {info.co ? 'the company account' : 'my account'}</button>
      {/if}
    {/if}
    <button data-testid="btn-close-cancel" onclick={oncancel}>Cancel</button>
  {:else}
    {#if err}<p class="err" role="alert" data-testid="close-error">{err}</p>{:else}<p>Checking your account...</p>{/if}
    <button data-testid="btn-close-cancel" onclick={oncancel}>Cancel</button>
  {/if}
</section>

<style>
  .page { display: flex; flex-direction: column; gap: 12px; }
  .danger { background: #b3261e; color: #fff; }
  .err { color: #b3261e; }
  input { font: inherit; padding: 12px; border: 1px solid #9aa39d; border-radius: 8px; }
</style>
