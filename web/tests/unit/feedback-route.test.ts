import { describe, it, expect, beforeEach, vi } from 'vitest'

const callPhp = vi.fn()
vi.mock('$lib/server/auth', () => ({ requireUser: async () => ({ uid: 5 }) }))
vi.mock('$lib/server/php-client', () => ({ callPhp: (...a: unknown[]) => callPhp(...a), PhpCallError: class extends Error {} }))
vi.mock('$lib/server/rate-limit', () => ({ rateLimit: () => ({ ok: true }) }))

const { POST } = await import('../../src/routes/api/feedback/+server')
const send = (body: string) => (POST as (e: unknown) => Promise<Response>)({ cookies: {}, getClientAddress: () => '1.2.3.4', request: new Request('http://x', { method: 'POST', body }) })

describe('POST /api/feedback', () => {
  beforeEach(() => { callPhp.mockReset().mockResolvedValue({ ok: true }) })

  it('sends only the message from the website', async () => {
    expect(await (await send(JSON.stringify({ message: ' Hi ', version: '2' }))).json()).toEqual({ ok: true })
    expect(callPhp).toHaveBeenCalledWith('cgpay/feedback', { body: { uid: 5, message: 'Hi', ip: '1.2.3.4' } })
  })

  it('passes on the app log, version and platform, and keeps the end of a very long log', async () => {
    await send(JSON.stringify({ message: 'Hi', log: 'a' + 'x'.repeat(20_000), version: '2', platform: 'ios', uid: 9 }))
    expect(callPhp).toHaveBeenCalledWith('cgpay/feedback', { body: { uid: 5, message: 'Hi', ip: '1.2.3.4', log: 'x'.repeat(20_000), version: '2', platform: 'ios' } })
  })

  it.each(['{}', 'null', 'not json'])('refuses a body without a message: %s', async body => {
    await expect(send(body)).rejects.toMatchObject({ status: 400 })
    expect(callPhp).not.toHaveBeenCalled()
  })
})
