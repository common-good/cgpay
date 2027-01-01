<script lang="ts">
  import { onMount } from 'svelte'
  import { goto } from '$app/navigation'
  import { env } from '$env/dynamic/public'
  import SigninForm from '$lib/components/SigninForm.svelte'
  import { appUrl, inApp } from '$lib/app-shell'

  // The store app signs in on its own screen, which gets it a token and knows the demo sign-in; this page would sign in only the website.
  onMount(() => { if (inApp()) location.replace(appUrl({ screen: 'signin' }, env.PUBLIC_APP_URL)) })
  const phpBase = (env.PUBLIC_PHP_BASE_URL ?? '').replace(/\/$/, '')

  /** Post to a sign-in step; on success go home signed in. */
  async function post(path: string, fields: object) {
    try {
      const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(fields) })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) return { error: body.message ?? `Sign in failed (${res.status})`, again: res.status === 410 } // 410: the handle is spent or expired
      if (body.mfa) return { mfa: body.mfa }
      // invalidateAll so the layout load reruns with the new SSO cookie (SvelteKit does not track cookies).
      await goto('/', { invalidateAll: true })
    } catch { return { error: 'Network error - please try again.' } }
  }
</script>

<main>
  <SigninForm signupHref={phpBase && phpBase + '/signup'} forgotHref="/reset"
    first={(identifier, password) => post('/api/login', { identifier, password })} second={(mfa, code, trust) => post('/api/login/confirm', { mfa, code, trust })} />
</main>

<style>
  main { flex: 1; display: flex; } /* the form fills the page */
</style>
