// IRS TIN Matching for PHP (server to server, X-CG-Internal-Token; see tin-check.ts):
// POST /api/tin/queue {how, items: [{uid, ssn, name}]}: queue checks (retype: the member typed the SSN again, sent at once; backfill: by the daily run); {off: true} and nothing queued while TIN Matching is off
// POST /api/tin/bulk {items}: queue them as in a bulk file and return the file's text ({file})
// POST /api/tin/result {text}: record the IRS's bulk result file ({recorded, skipped})
// POST /api/tin/daily {wait}: start the daily run (PHP's cron), or with wait run it and return what it did; POST /api/tin/status: how the queue stands
// POST /api/tin/fake {down, sor}: set the fake IRS (only with E2E_FAKE_IRS=1)

import { error, json } from '@sveltejs/kit'
import { timingSafeEqual } from 'node:crypto'
import { env } from '$env/dynamic/private'
import type { RequestHandler } from './$types'
import { bulkFile, bulkResult, checkSoon, daily, queueCheck, queueStatus, type Item } from '$lib/server/tin-check'
import { fake, fakeIrs, irsOn, type SorMessage } from '$lib/server/irs'

const same = (a: string, b: string) => { const [x, y] = [Buffer.from(a), Buffer.from(b)]; return x.length === y.length && timingSafeEqual(x, y) }
const SSN = /^\d{9}$/

function items(v: unknown): Item[] {
  if (!Array.isArray(v)) throw error(400, 'items must be a list.')
  return v.map(x => {
    const uid = Number(x?.uid), ssn = String(x?.ssn ?? ''), name = String(x?.name ?? '').trim()
    if (!(uid > 0) || !SSN.test(ssn) || !name) throw error(400, 'Each item needs a uid, a 9-digit ssn and a name.')
    return { uid, ssn, name }
  })
}

export const POST: RequestHandler = async ({ request, params }) => {
  if (!env.PHP_SSO_SECRET || !same(request.headers.get('x-cg-internal-token') ?? '', env.PHP_SSO_SECRET)) throw error(403, 'Forbidden.')
  const b = await request.json().catch(() => ({})) as Record<string, unknown>
  switch (params.op) {
    case 'queue': {
      if (!irsOn()) return json({ off: true }) // nothing waits for an API we may not use yet; the bulk file still works
      const how = b.how === 'backfill' ? 'backfill' : 'retype'
      for (const it of items(b.items)) how === 'retype' ? await checkSoon(it.uid, it.ssn, it.name, how) : await queueCheck(it.uid, it.ssn, it.name, how)
      return json({ ok: true })
    }
    case 'bulk': return json({ file: await bulkFile(items(b.items)) })
    case 'result': return json(await bulkResult(String(b.text ?? '')))
    case 'daily': {
      const run = daily()
      if (b.wait) return json(await run)
      run.catch(e => console.error('[api/tin/daily]', e))
      return json({ started: true }) // sending can take minutes: PHP's cron does not wait
    }
    case 'status': return json(await queueStatus())
    case 'fake': {
      if (!fake()) throw error(404, 'No such operation.')
      if (typeof b.down === 'boolean') fakeIrs.down = b.down
      if (Array.isArray(b.sor)) fakeIrs.sor = b.sor as SorMessage[]
      if (b.reset) Object.assign(fakeIrs, { down: false, sent: [], sor: [] })
      return json(fakeIrs)
    }
  }
  throw error(404, 'No such operation.')
}
