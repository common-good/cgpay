// POST /api/signup-co - the company form, through PHP's /cgpay/signup-co, which owns the checks and makes the company.
// A signed-in member's company is made at once: {url} is the member-site page that makes the session act for it and goes on to its first setup step.
// A visitor gets {co, coName}: the answers sealed, for /signup to carry until the visitor's own account exists.

import { error, json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { env } from '$env/dynamic/private'
import { currentUser } from '$lib/server/auth'
import { callPhp } from '$lib/server/php-client'
import { rateLimit } from '$lib/server/rate-limit'
import { coInput, validateCo } from '$lib/signup-co'
import { phpUrl } from '$lib/utils'

const FAILED = 'The company could not be set up just now. Please try again later.'

export const POST: RequestHandler = async ({ request, cookies, getClientAddress }) => {
  const rl = rateLimit(`signup-co:${getClientAddress()}`) // each call may make an account, email the company and notify the staff
  if (!rl.ok) throw error(429, `Too many attempts. Try again in ${rl.retryAfterSec}s.`)
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') throw error(400, 'Invalid request body')
  const input = coInput(body), errors = validateCo(input)
  if (Object.keys(errors).length) return json({ errors }, { status: 400 })

  const user = await currentUser(cookies)
  if (user?.register) throw error(403, 'A cash register cannot open a company account.')
  if (!user && body.signedIn === true) throw error(401, 'Your session timed out. Please sign in and try again.') // never take a member for a visitor
  const ssid = user ? cookies.get(env.PHP_SSO_COOKIE_NAME as string) : undefined
  try {
    const r = await callPhp<{ url?: string, co?: string, coName?: string }>('/cgpay/signup-co', { body: { ...input, ...(ssid ? { ssid } : {}) } })
    if (r.ok && r.data.url) return json({ url: phpUrl(r.data.url) })
    if (r.ok && r.data.co) return json({ co: r.data.co, coName: r.data.coName })
    const errs = r.ok ? null : (r.body as { errors?: Record<string, string> } | null)?.errors
    if (errs) return json({ errors: errs }, { status: 400 })
    console.error('[signup-co] PHP refused:', r.ok ? 'no url or co' : r.status)
  } catch (e) {
    console.error('[signup-co]', e)
  }
  throw error(502, FAILED)
}
