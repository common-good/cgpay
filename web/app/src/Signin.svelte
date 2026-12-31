<script lang="ts">
  import SigninForm from '$lib/components/SigninForm.svelte'
  import { signIn, confirmCode, demoSignIn, type Reply, type Signed } from './lib/auth'
  import { live } from './lib/env'

  // The store app's sign-in: the website's form, but it gets a token (kept on the phone) instead of a cookie, and it shows with no connection too.
  // msg: why the screen is here instead of what the member expected (a legacy app's link that did not work).
  let { onsignedin, ondemo, msg = '' }: { onsignedin: (s: Signed) => void, ondemo: (s: Signed) => void, msg?: string } = $props()

  const MESSAGES: Record<string, string> = {
    'bad-login': 'Invalid account ID or password.',
    flooding: 'Too many attempts. Try again later.',
    'bad-code': 'That code is not right.',
    expired: 'That code has expired. Sign in again.',
    'bad-handle': 'That code has expired. Sign in again.',
    'not-ok': 'This account cannot sign in yet.',
    'weak-admin-password': 'Your administrator password is too weak. Please reset it.',
    offline: 'No connection. Connect to the internet to sign in.'
  }

  // Run a sign-in step; its reply is a token (done), an mfa handle (next step) or an error code.
  async function go(step: Promise<Reply>, done: (s: Signed) => void) {
    try {
      const { data } = await step
      if (data.token) return done(data as Signed)
      return data.mfa ? { mfa: data.mfa } : { error: MESSAGES[data.error] ?? 'Sign in failed. Try again.', again: data.error === 'expired' || data.error === 'bad-handle' }
    } catch { return { error: MESSAGES.offline } }
  }

  // "demo" and "pass" (what store reviewers are told to type) go to the demo server for a fresh demo account, also in a build that starts at demo.
  const isDemo = (id: string, pw: string) => id.toLowerCase() === 'demo' && pw === 'pass'
  const first = (id: string, pw: string) => isDemo(id, pw) ? go(demoSignIn(), ondemo) : go(signIn(id, pw), onsignedin)
</script>

<SigninForm app {msg} signupHref="{live()}/signup" forgotHref="{live()}/reset" {first} second={(mfa, code, trust) => go(confirmCode(mfa, code, trust), onsignedin)} />
