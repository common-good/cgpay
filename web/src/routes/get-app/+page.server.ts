import type { PageServerLoad } from './$types'
import { ANDROID_ID, storeUrls } from '$lib/server/app-stores'

// The page a card scan (or any "get the app" link) lands on. On Android, "open" starts the app if it is installed
// (its custom_url_scheme) and otherwise goes to the Play Store; elsewhere the store buttons do the work.
export const load: PageServerLoad = async ({ request }) => {
  const stores = storeUrls()
  const ua = request.headers.get('user-agent') ?? ''
  const phone = /Android/i.test(ua) ? 'android' : /iPhone|iPad|iPod/i.test(ua) ? 'ios' : ''
  const open = phone === 'android' ? `intent://open#Intent;scheme=${ANDROID_ID};package=${ANDROID_ID};S.browser_fallback_url=${encodeURIComponent(stores.android)};end` : ''
  return { stores, phone, open }
}
