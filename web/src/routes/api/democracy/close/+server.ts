// POST /api/democracy/close (PHP's hourly cron, server to server, X-CG-Internal-Token) - count the votes that have ended.
// Answers 500 if any question could not be counted, so that PHP tells the staff.

import { error, json } from '@sveltejs/kit'
import { timingSafeEqual } from 'node:crypto'
import { env } from '$env/dynamic/private'
import type { RequestHandler } from './$types'
import { closeVotes } from '$lib/server/vote-count'

const same = (a: string, b: string) => { const [x, y] = [Buffer.from(a), Buffer.from(b)]; return x.length === y.length && timingSafeEqual(x, y) }

export const POST: RequestHandler = async ({ request }) => {
  if (!env.PHP_SSO_SECRET || !same(request.headers.get('x-cg-internal-token') ?? '', env.PHP_SSO_SECRET)) throw error(403, 'Forbidden.')
  const r = await closeVotes()
  return json(r, { status: r.failed ? 500 : 200 })
}
