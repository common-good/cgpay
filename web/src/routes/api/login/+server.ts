import { json, error } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { dbg } from '$lib/server/php-login'
import { rateLimit } from '$lib/server/rate-limit'
import { finish, REFUSALS, signin, TRUST_COOKIE } from '$lib/server/signin'

/** The first sign-in step: {name, menu} when signed in, or {mfa} (a handle for /api/login/confirm) when the emailed passcode is needed. */
export const POST: RequestHandler = async ({ request, getClientAddress, cookies }) => {
  const ip = getClientAddress()
  const rl = rateLimit(`login:${ip}`)
  if (!rl.ok) throw error(429, `Too many attempts. Try again in ${rl.retryAfterSec}s.`)

  const body = await request.json().catch(() => null)
  const identifier = body?.identifier ?? body?.name // `name` from older clients
  dbg('incoming request:', { keys: body ? Object.keys(body) : null, identifier, passwordLength: typeof body?.password === 'string' ? body.password.length : null })
  if (!body || typeof identifier !== 'string' || typeof body.password !== 'string') throw error(400, 'identifier and password required')

  const r = await signin(identifier, body.password, ip, cookies.get(TRUST_COOKIE))
  dbg('sign-in:', { identifier, result: r.ok ? ('mfa' in r ? 'mfa' : 'ok') : r.why })
  if (!r.ok) throw error(...REFUSALS[r.why])
  return json('mfa' in r ? { mfa: r.mfa } : await finish(cookies, r.uid))
}
