import { describe, it, expect, vi, beforeEach } from 'vitest'

const callPhp = vi.fn()
class PhpCallError extends Error { kind = 'network' }
vi.mock('../../src/lib/server/php-client', () => ({ callPhp: (...a: unknown[]) => callPhp(...a), PhpCallError }))
vi.mock('$env/dynamic/private', () => ({ env: { PHP_SSO_COOKIE_NAME: 'SSESStest' } }))
const { adminMembers, adminOverview, pageNum } = await import('../../src/lib/server/php-admin')

const cookies = (ssid?: string) => ({ get: () => ssid }) as never
const status = async (p: Promise<unknown>) => p.then(() => 200, (e: { status?: number }) => e.status)

describe('pageNum', () => {
  const at = (q: string) => pageNum(new URL(`http://x/admin/members${q}`))
  it('reads a whole page number from 1 up', () => expect([at(''), at('?page=1'), at('?page=7')]).toEqual([1, 1, 7]))
  it('takes anything else as page 1', () => expect(['?page=abc', '?page=0', '?page=-2', '?page=2.5', '?page='].map(at)).toEqual([1, 1, 1, 1, 1]))
  it('caps a huge page number', () => expect(at('?page=1e300')).toBe(1_000_000))
})

describe('the admin calls', () => {
  beforeEach(() => { callPhp.mockReset(); vi.spyOn(console, 'error').mockImplementation(() => {}) })

  it('send the session and the page as limit and offset', async () => {
    callPhp.mockResolvedValue({ ok: true, data: { items: [], total: 0, limit: 25, offset: 50 } })
    await adminMembers(cookies('s1'), 3, 'bea')
    expect(callPhp).toHaveBeenCalledWith('/cgpay/admin-members', { body: { ssid: 's1', limit: 25, offset: 50, q: 'bea' } })
  })

  it("pass on PHP's refusal as the same status", async () => {
    callPhp.mockResolvedValue({ ok: false, status: 403, body: { error: 'not-allowed' } })
    expect(await status(adminOverview(cookies('s1')))).toBe(403)
    expect(console.error).not.toHaveBeenCalled()
  })

  it('log a PHP failure and answer 502', async () => {
    callPhp.mockResolvedValue({ ok: false, status: 500, body: null })
    expect(await status(adminOverview(cookies('s1')))).toBe(502)
    expect(console.error).toHaveBeenCalledWith('[php] /cgpay/admin-overview returned 500')

    callPhp.mockRejectedValue(new PhpCallError('down'))
    expect(await status(adminOverview(cookies('s1')))).toBe(502)
    expect(console.error).toHaveBeenCalledWith('[php] /cgpay/admin-overview: network: down')
  })

  it('answer 401 without a session', async () => {
    expect(await status(adminOverview(cookies()))).toBe(401)
    expect(callPhp).not.toHaveBeenCalled()
  })
})
