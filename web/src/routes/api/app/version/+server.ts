import { json } from '@sveltejs/kit'
import { env } from '$env/dynamic/private'
import { storeUrls } from '$lib/server/app-stores'

// The oldest store build the server still accepts (APP_MIN_VERSION, a dotted version like 1.2; unset: any), and where each store offers the app.
// An older build asks the member to update (see the app's update.ts). time: the server's clock, for the app's clock check (see clock.ts).
export const POST = () => json({ time: Date.now(), min: env.APP_MIN_VERSION ?? '', store: storeUrls() }, { headers: { 'Cache-Control': 'no-store' } })
