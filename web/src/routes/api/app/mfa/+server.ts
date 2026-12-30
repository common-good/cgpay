import { appHandler } from '$lib/server/app-api'
import { signinByCode } from '$lib/server/app-signin'

// Step 2: the emailed passcode (and whether to trust this device) turns the MFA handle into a token.
export const POST = appHandler(['mfa', 'code', 'trust'], signinByCode, 'mfa')
