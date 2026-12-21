import { appHandler } from '$lib/server/app-api'
import { signinByCard } from '$lib/server/app-signin'

// Sign-in by a scanned card, when the app switches to or from demo: a token or a passcode handle, as for signin.
export const POST = appHandler(['qr', 'password', 'skipMfa', 'label', 'deviceKey'], signinByCard, 'card')
