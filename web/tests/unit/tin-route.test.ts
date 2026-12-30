import { describe, it, expect, beforeEach, vi } from 'vitest'

const env: Record<string, string> = { PHP_SSO_SECRET: 'unit' }
vi.mock('$env/dynamic/private', () => ({ env }))
const queueCheck = vi.fn(), checkSoon = vi.fn()
vi.mock('$lib/server/tin-check', () => ({ queueCheck: (...a: unknown[]) => queueCheck(...a), checkSoon: (...a: unknown[]) => checkSoon(...a) }))

const { POST } = await import('../../src/routes/api/tin/[op]/+server')
const items = [{ uid: 5, ssn: '123456789', name: 'Ann Fry' }]
const call = (op: string, body: object, token = 'unit') => (POST as (e: unknown) => Promise<Response>)({ params: { op },
  request: new Request('http://x', { method: 'POST', headers: { 'x-cg-internal-token': token }, body: JSON.stringify(body) }) })

describe('POST /api/tin/queue', () => {
  beforeEach(() => { queueCheck.mockReset(); checkSoon.mockReset(); delete env.IRS_CLIENT_ID })

  it('queues nothing while TIN Matching is off', async () => {
    expect(await (await call('queue', { how: 'backfill', items })).json()).toEqual({ off: true })
    expect(queueCheck).not.toHaveBeenCalled()
  })

  it('queues the backfill once a Client ID is set', async () => {
    env.IRS_CLIENT_ID = 'cid'
    expect(await (await call('queue', { how: 'backfill', items })).json()).toEqual({ ok: true })
    expect(queueCheck).toHaveBeenCalledWith(5, '123456789', 'Ann Fry', 'backfill')
  })

  it('refuses a caller without the internal token', async () => {
    await expect(call('queue', { items }, 'nope')).rejects.toMatchObject({ status: 403 })
  })
})
