import { appProxy } from '$lib/server/app-api'

// A member asks, in the store app, to close the account; staff settle the balance and pending payments, then close it (see PHP's cgpayClose).
export const POST = appProxy('close', ['token'], true)
