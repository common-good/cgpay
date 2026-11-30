import { json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { revokeToken } from '$lib/server/app-token'

// Sign out: end this token (or, with everywhere, all the member's devices).
export const POST: RequestHandler = async ({ request }) => {
  const b = await request.json().catch(() => null)
  const h = { 'Cache-Control': 'no-store' }
  if (!b || typeof b !== 'object' || typeof b.token !== 'string') return json({ error: 'bad-request' }, { status: 400, headers: h })
  const revoked = await revokeToken(b.token, !!b.everywhere)
  return revoked === null ? json({ error: 'bad-token' }, { status: 401, headers: h }) : json({ revoked }, { headers: h })
}
