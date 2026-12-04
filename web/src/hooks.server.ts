// Startup env-var validation. Runs once when SvelteKit's server starts (every
// request thereafter reuses this module). If anything required is missing we
// log the full list and throw so the process never serves traffic with a
// half-configured handoff - previously that silently produced "login looks
// successful, then every page is signed out" with nothing in the logs.
//
// See cgpay #178.

import type { Handle } from '@sveltejs/kit'
import { assertRequiredEnv, phpCookieDomain } from '$lib/server/env'
import { healSsoCookies } from '$lib/server/sso-cookies'
import { phpWhoami } from '$lib/server/php-whoami'
import { appCors } from '$lib/server/app-cors'
import { handleQrAttribution } from '$lib/server/qr-attribution'

try {
  assertRequiredEnv()
} catch (e) {
  console.error('[startup]', e instanceof Error ? e.message : e)
  throw e
}

export const handle: Handle = async ({ event, resolve }) => {
  if (event.url.pathname.startsWith('/api/app/')) return appCors(event.request, event.request.method === 'OPTIONS' ? new Response(null, { status: 204 }) : await resolve(event))
  // An ad code or card scan (/a=..., /c=...) is not a page: record the source and send the visitor on.
  const ad = handleQrAttribution(event.url, event.cookies.get('ad'), phpCookieDomain())
  if (ad) return new Response(null, { status: 302, headers: ad })
  // A browser that sends the session cookie twice (an old scope left behind) is healed before anything reads it.
  await healSsoCookies(event.cookies, event.request.headers.get('cookie'), async v => (await phpWhoami(v)).ok)
  return resolve(event)
}
