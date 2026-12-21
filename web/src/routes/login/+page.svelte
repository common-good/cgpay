<script lang="ts">
  import { goto } from '$app/navigation'
  import { env } from '$env/dynamic/public'
  import Brand from '$lib/components/Brand.svelte'
  import { onMount } from 'svelte'
  import { inApp } from '$lib/app-shell'

  let app = $state(false)
  let idBox: HTMLInputElement
  onMount(() => { app = inApp(); idBox.focus() })
  let identifier = $state('')
  let password = $state('')
  let error = $state<string | null>(null)
  let submitting = $state(false)

  const phpBase = (env.PUBLIC_PHP_BASE_URL ?? '').replace(/\/$/, '')
  const signupHref = phpBase ? phpBase + '/signup' : ''
  const forgotHref = '/reset'

  let mfa = $state<string | null>(null) // the handle from the first step, while the emailed passcode is asked for
  let code = $state('')
  let trust = $state(false)
  let codeBox = $state<HTMLInputElement>()
  $effect(() => { if (mfa) codeBox?.focus() })

  /** Post to a sign-in step; on success go home signed in, or (first step) on to the passcode. */
  async function post(path: string, fields: object) {
    error = null
    submitting = true
    try {
      const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(fields) })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        error = body.message ?? `Sign in failed (${res.status})`
        if (res.status === 410) { mfa = null; code = '' } // the handle is spent or expired: start again
        return
      }
      if (body.mfa) { mfa = body.mfa; return }
      // invalidateAll so the layout load reruns with the new SSO cookie (SvelteKit does not track cookies).
      await goto('/', { invalidateAll: true })
    } catch {
      error = 'Network error - please try again.'
    } finally {
      submitting = false
    }
  }

  const submit = (e: Event) => { e.preventDefault(); post('/api/login', { identifier, password }) }
  const submitCode = (e: Event) => { e.preventDefault(); post('/api/login/confirm', { mfa, code, trust }) }
</script>

<main class="auth" class:app>
  <div class="auth-card" role="region" aria-labelledby="signin-h1">
    {#if app}<Brand size={40} />{/if}
    <div class="auth-head">
      <h1 id="signin-h1">Sign in</h1>
      <p>Welcome back. Sign in to access your account.</p>
    </div>

    {#if mfa}
    <form class="passcode" onsubmit={submitCode} novalidate>
      <p>We emailed you a passcode. Type it here to finish signing in.</p>
      <div class="field">
        <label for="code">Passcode</label>
        <input id="code" data-testid="code" type="text" inputmode="numeric" autocomplete="one-time-code" bind:this={codeBox} bind:value={code} required />
      </div>
      <label class="check"><input type="checkbox" data-testid="trust" bind:checked={trust} /> Trust this device</label>
      {#if error}<p class="alert alert-error" role="alert">{error}</p>{/if}
      <button type="submit" class="btn btn-primary btn-block" data-testid="btn-confirm" disabled={submitting}>
        {submitting ? 'Checking...' : 'Submit'}
      </button>
    </form>
    {:else}
    <!-- The reset link comes last in the markup so that it is the last tab stop; the grid shows it by the password label. -->
    <form class="signin" onsubmit={submit} novalidate>
      <div class="field">
        <label for="identifier">Account ID</label>
        <input id="identifier" data-testid="identifier" type="text" bind:this={idBox} bind:value={identifier} autocomplete="username"
          autocapitalize="none" spellcheck="false" placeholder="Account code, name, email or phone" required />
      </div>

      <label class="pw-label" for="password">Password</label>
      <input id="password" class="pw" data-testid="password" type="password" bind:value={password} autocomplete="current-password" required />

      {#if error}<p class="alert alert-error" role="alert">{error}</p>{/if}

      <button type="submit" class="btn btn-primary btn-block" data-testid="btn-signin" disabled={submitting}>
        {submitting ? 'Signing in...' : 'Sign in'}
      </button>

      {#if signupHref}
        <div class="auth-foot"><p>New to Common Good? <a class="link" data-testid="lnk-signup" href={signupHref}>Create an account</a></p></div>
      {/if}
      {#if forgotHref}<a class="forgot" data-testid="lnk-reset" href={forgotHref}>Reset password</a>{/if}
    </form>
    {/if}
  </div>
</main>

<style>
  .signin { display: grid; grid-template-columns: 1fr auto; gap: var(--sp-4) var(--sp-3); }
  .signin > * { grid-column: 1 / -1; }
  .pw-label { grid-area: 2 / 1; align-self: center; font-size: var(--fs-sm); font-weight: 600; }
  .forgot { grid-area: 2 / 2; font-size: var(--fs-sm); font-weight: 500; padding: var(--sp-2) 0; margin: calc(-1 * var(--sp-2)) 0; }
  .pw { margin-top: calc(6px - var(--sp-4)); }
  .passcode { display: grid; gap: var(--sp-4); }
  .check { display: flex; gap: var(--sp-2); align-items: center; font-size: var(--fs-sm); }
  .auth-foot { margin-top: calc(var(--sp-5) - var(--sp-4)); }
  /* In the store app the top bar is hidden on this page (see +layout.svelte), so the card shows the brand and fills the screen. */
  .auth.app { background: var(--cg-surface); padding-top: max(var(--sp-6), env(safe-area-inset-top)); }
  .auth.app .auth-card { border: 0; box-shadow: none; padding: 0; }
</style>
