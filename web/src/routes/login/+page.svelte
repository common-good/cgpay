<script lang="ts">
  import { onMount } from 'svelte'
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { env } from '$env/dynamic/public'
  import SigninForm from '$lib/components/SigninForm.svelte'
  import { inApp } from '$lib/app-shell'

  let app = $state(false) // in the store app the top bar is hidden on this page (see +layout.svelte)
  onMount(() => { app = inApp() })
  const phpBase = (env.PUBLIC_PHP_BASE_URL ?? '').replace(/\/$/, '')

  /** The page to go on to: ?to= if it is one of ours, else home. */
  function to() {
    const url = new URL(page.url.searchParams.get('to') || '/', page.url)
    return url.origin === page.url.origin ? url.pathname + url.search : '/'
  }

  /** Post to a sign-in step; on success go on signed in. */
  async function post(path: string, fields: object) {
    try {
      const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(fields) })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) return { error: body.message ?? `Sign in failed (${res.status})`, again: res.status === 410 } // 410: the handle is spent or expired
      if (body.mfa) return { mfa: body.mfa }
      // invalidateAll so the layout load reruns with the new SSO cookie (SvelteKit does not track cookies).
      await goto(to(), { invalidateAll: true })
    } catch { return { error: 'Network error - please try again.' } }
  }
</script>

<main>
  <SigninForm {app} signupHref={phpBase && phpBase + '/signup'} forgotHref="/reset"
    first={(identifier, password) => post('/api/login', { identifier, password })} second={(mfa, code, trust) => post('/api/login/confirm', { mfa, code, trust })} />
</main>

<style>
  main { flex: 1; display: flex; } /* the form fills the page */
</style>
