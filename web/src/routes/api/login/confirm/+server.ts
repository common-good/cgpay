import { json, error } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { rateLimit } from '$lib/server/rate-limit'
import { confirm, finish, REFUSALS, trustBrowser } from '$lib/server/signin'

/** The second sign-in step: {mfa (the handle), code (the emailed passcode), trust (skip this step in this browser from now on)} -> {name, menu}. */
export const POST: RequestHandler = async ({ request, getClientAddress, cookies }) => {
  const ip = getClientAddress()
  const rl = rateLimit(`login-code:${ip}`)
  if (!rl.ok) throw error(429, `Too many attempts. Try again in ${rl.retryAfterSec}s.`)

  const body = await request.json().catch(() => null)
  if (!body || typeof body.mfa !== 'string' || typeof body.code !== 'string') throw error(400, 'mfa and code required')
  const r = await confirm(body.mfa, body.code, ip)
  if (!r.ok) throw error(...REFUSALS[r.why])
  if (body.trust === true) await trustBrowser(cookies, r.uid)
  return json(await finish(cookies, r.uid))
}
