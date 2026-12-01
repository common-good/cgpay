import { fail, redirect } from '@sveltejs/kit'
import type { Actions, PageServerLoad } from './$types'
import { env } from '$env/dynamic/public'
import { callPhp } from '$lib/server/php-client'
import { APP_ID } from '$lib/server/app-links'

// The legacy app sends a phone here with a one-time code (/moved?c=...). A phone with the store app opens this address in the app instead;
// anything else lands on this page: get the app, or (a personal account) go on to the live dashboard in this browser.
// With n (the store app opened the legacy app itself, on Android): the legacy app is done, and the page only says to go back to the new app.
// appStoreId: for Apple's Smart App Banner, whose Open button gives the installed app this page's address (and so the code).
export const load: PageServerLoad = async ({ url }) => ({
  code: url.searchParams.get('c') ?? '',
  back: url.searchParams.has('n'),
  none: url.searchParams.get('none') === '1',
  play: `https://play.google.com/store/apps/details?id=${APP_ID}`,
  appStore: env.PUBLIC_APP_STORE_URL ?? '',
  appStoreId: env.PUBLIC_APP_STORE_ID ?? '',
  self: url.href
})

export const actions: Actions = {
  default: async ({ request, getClientAddress }) => {
    const code = String((await request.formData()).get('code') ?? '')
    const r = await callPhp<{ code: string }>('cgpay/claim', { body: { code, web: 1, ip: getClientAddress() } }).catch(() => null)
    if (!r) return fail(502, { error: 'unavailable' })
    if (!r.ok) return fail(r.status, { error: r.status === 403 && (r.body as { error?: string })?.error === 'register' ? 'register' : 'bad-code' })
    throw redirect(303, `/app-enter?${new URLSearchParams({ c: r.data.code })}`)
  }
}
