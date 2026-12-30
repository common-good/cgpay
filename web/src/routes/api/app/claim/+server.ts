import { appProxy } from '$lib/server/app-api'

// A phone that ran the legacy app opens the store app with a one-time code (see /moved), or the app opened the legacy app itself and claims by its own nonce:
// trade it for a token for that one account, and the mode to start in. Not rate-limited by address: the app polls with its nonce, and a guess at a 128-bit value is hopeless.
export const POST = appProxy('claim', ['code', 'nonce', 'label', 'deviceKey'])
