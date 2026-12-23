<script lang="ts">
  import { enhance } from '$app/forms'
  import { onMount } from 'svelte'
  import { env } from '$env/dynamic/public'
  import { appUrl, inApp } from '$lib/app-shell'
  import { phpUrl } from '$lib/utils'
  import { closePlan, closeDone, canClose, needsBank } from '$lib/close-account'

  let { data, form } = $props()
  let busy = $state(false), app = $state(false)
  onMount(() => { app = inApp() })
  const info = $derived(data.info)
  const gone = $derived(!!form?.done && ['deleted', 'closed'].includes(form.done.outcome) && !form.done.co) // the member's own account: the store app forgets it
  const submit = () => { busy = true; return async ({ update }: { update: () => Promise<void> }) => { await update(); busy = false } }
</script>

<svelte:head><title>Close your CGPay account - Common Good</title></svelte:head>

<main class="auth">
  <div class="auth-card stack" role="region" aria-labelledby="close-h1">
    <div class="auth-head">
      <h1 id="close-h1">Close your account</h1>
      <p>Your CGPay app account is your Common Good account. You can close it here{app ? '' : ', or in the CGPay app (This device, then Close my account)'}.</p>
    </div>

    {#if form?.done}
      <p class="alert alert-info" data-testid="close-done">{closeDone(form.done)}</p>
      {#if app}<a class="btn btn-primary btn-block" data-testid="btn-close-leave" href={gone ? appUrl({ screen: 'signout' }, env.PUBLIC_APP_URL) : '/'}>OK</a>{/if}
    {:else if info}
      <p><b>{info.name}</b> ({info.qid})</p>
      <p data-testid="close-plan">{closePlan(info)}</p>
      {#if needsBank(info.outcome)}
        <a class="link" data-testid="link-bank" href={phpUrl('settings/fund')}>{info.last4 ? 'Change the bank account' : 'Connect a bank account'}</a>
      {/if}
      {#if canClose(info.outcome)}
        <form class="stack" method="POST" action="?/close" use:enhance={submit}>
          <input type="hidden" name="code" value={data.code} />
          {#if !data.code}
            <div class="field">
              <label for="password">Your password</label>
              <input id="password" name="password" type="password" data-testid="input-password" autocomplete="current-password" required />
            </div>
          {/if}
          {#if form?.closeErr}<p class="alert alert-error" role="alert" data-testid="close-error">{form.closeErr}</p>{/if}
          {#if info.outcome === 'nobank'}
            <button class="btn btn-danger btn-block" name="choice" value="donate" data-testid="btn-close-donate" disabled={busy}>Give the balance to Common Good and close</button>
          {:else if info.outcome === 'draw'}
            <button class="btn btn-danger btn-block" name="choice" value="draw" data-testid="btn-close-draw" disabled={busy}>The bank account is right: draw the money and close</button>
          {:else if info.outcome === 'onlymanager'}
            <button class="btn btn-secondary btn-block" data-testid="btn-close-ask" disabled={busy}>Ask Common Good to close it</button>
          {:else}
            <button class="btn btn-danger btn-block" data-testid="btn-close" disabled={busy}>{info.outcome === 'delete' ? 'Delete' : 'Close'} {info.co ? 'the company account' : 'my account'}</button>
          {/if}
        </form>
      {/if}
    {:else}
      <p>An account with no transactions is deleted: its information is erased within 30 days. An account with transactions is closed instead, because the law requires Common Good to keep the records of its transactions (at least 5 years): no one can pay or charge it, and it can no longer sign in to CGPay, but you can still sign in on the Common Good website to see its history. A positive balance goes back to your bank account; a negative one must be brought up to zero first.</p>
      {#if data.err}<p class="alert alert-error" role="alert" data-testid="close-error">{data.err}</p>{/if}
      {#if form?.sent}
        <p class="alert alert-info" data-testid="link-sent">If that account exists, we emailed a link to its email address. Open it within 24 hours to close the account.</p>
      {:else}
        <p><a class="link" href="/login">Sign in</a> to close your account now, or have us email a link to the account's email address:</p>
        <form class="stack" method="POST" action="?/link" use:enhance={submit}>
          <div class="field">
            <label for="identifier">Email address or account ID</label>
            <input id="identifier" name="identifier" type="text" data-testid="input-identifier" autocomplete="username" required />
          </div>
          {#if form?.linkErr}<p class="alert alert-error" role="alert" data-testid="link-error">{form.linkErr}</p>{/if}
          <button class="btn btn-primary btn-block" data-testid="btn-send-link" disabled={busy}>Email me a link</button>
        </form>
      {/if}
      <p>Questions? Write to us through the <a class="link" href="https://commongood.earth/about-us/contact-us">contact form</a>.</p>
    {/if}
  </div>
</main>

<style>
  .btn-danger { background: var(--cg-error); color: #fff; }
</style>
