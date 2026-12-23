<script lang="ts">
  import { onMount } from 'svelte'
  import Brand from './Brand.svelte'

  // The sign-in form, for the website's sign-in page and the store app's own (part of the app, so it shows with no connection too).
  // first and second do the two steps. Each answers with nothing (signed in), with mfa, a handle (the emailed passcode is needed),
  // or with an error (again: the handle is spent, so start over). app: inside the store app, where the form fills the screen and shows the brand.
  type Step = { mfa?: string, error?: string, again?: boolean } | void
  type Props = { app?: boolean, msg?: string, signupHref: string, forgotHref: string, first: (identifier: string, password: string) => Promise<Step>, second: (mfa: string, code: string, trust: boolean) => Promise<Step> }
  let { app = false, msg = '', signupHref, forgotHref, first, second }: Props = $props()

  let idBox: HTMLInputElement, codeBox = $state<HTMLInputElement>()
  let identifier = $state(''), password = $state(''), code = $state(''), trust = $state(false)
  let mfa = $state(''), error = $state(''), submitting = $state(false)
  onMount(() => { error = msg; idBox.focus() })
  $effect(() => { if (mfa) codeBox?.focus() })

  async function go(e: Event, step: () => Promise<Step>) {
    e.preventDefault(); error = ''; submitting = true
    try {
      const r = await step()
      if (r?.mfa) mfa = r.mfa
      if (r?.error) error = r.error
      if (r?.again) mfa = code = ''
    } finally { submitting = false }
  }
</script>

<div class="auth" class:app>
  <div class="auth-card" role="region" aria-labelledby="signin-h1">
    {#if app}<Brand size={40} />{/if}
    <div class="auth-head">
      <h1 id="signin-h1">Sign in</h1>
      <p>Welcome back. Sign in to access your account.</p>
    </div>

    {#if mfa}
    <form class="passcode" onsubmit={e => go(e, () => second(mfa, code.trim(), trust))} novalidate>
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
      {#if app}<button type="button" class="btn btn-secondary btn-block" data-testid="btn-cancel" onclick={() => mfa = code = error = ''}>Back to sign in</button>{/if}<!-- the app has no reload to start over with -->
    </form>
    {:else}
    <!-- The reset link comes last in the markup so that it is the last tab stop; the grid shows it by the password label. -->
    <form class="signin" onsubmit={e => go(e, () => first(identifier.trim(), password))} novalidate>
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
      <a class="forgot" data-testid="lnk-reset" href={forgotHref}>Reset password</a>
    </form>
    {/if}
  </div>
</div>

<style>
  .signin { display: grid; grid-template-columns: 1fr auto; gap: var(--sp-4) var(--sp-3); }
  .signin > * { grid-column: 1 / -1; }
  .pw-label { grid-area: 2 / 1; align-self: center; font-size: var(--fs-sm); font-weight: 600; }
  .forgot { grid-area: 2 / 2; font-size: var(--fs-sm); font-weight: 500; padding: var(--sp-2) 0; margin: calc(-1 * var(--sp-2)) 0; }
  .pw { margin-top: calc(6px - var(--sp-4)); }
  .passcode { display: grid; gap: var(--sp-4); }
  .check { display: flex; gap: var(--sp-2); align-items: center; font-size: var(--fs-sm); }
  .auth-foot { margin-top: calc(var(--sp-5) - var(--sp-4)); }
  .auth.app { background: var(--cg-surface); padding-top: max(var(--sp-6), env(safe-area-inset-top)); }
  .auth.app .auth-card { border: 0; box-shadow: none; padding: 0; }
</style>
