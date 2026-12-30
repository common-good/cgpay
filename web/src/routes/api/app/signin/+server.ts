import { appHandler } from '$lib/server/app-api'
import { signinByPassword } from '$lib/server/app-signin'

// Step 1 of the store app's sign-in: what the member typed and the password; a token, or a handle for the emailed passcode (see app-signin.ts).
export const POST = appHandler(['identifier', 'password', 'label', 'deviceKey'], signinByPassword, 'signin')
