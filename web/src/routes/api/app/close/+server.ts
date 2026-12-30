import { appProxy } from '$lib/server/app-api'

// Close my account in the store app: what closing would do (check), then closing, with the member's password (see PHP's cgpayClose and $lib/close-account).
export const POST = appProxy('close', ['token', 'actorId', 'password', 'check', 'choice'], true)
