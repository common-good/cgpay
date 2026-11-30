import { appProxy } from '$lib/server/app-api'

// A phone that ran the legacy app opens the store app with a one-time code (see /moved): trade it for a token for that one account, and the mode to start in.
export const POST = appProxy('claim', ['code', 'label', 'deviceKey'], true)
