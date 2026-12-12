import { describe, it, expect, vi } from 'vitest'
import { error } from '@sveltejs/kit'

const adminOverview = vi.fn()
vi.mock('$lib/server/php-admin', () => ({ adminOverview: (...a: unknown[]) => adminOverview(...a) }))
vi.mock('$env/dynamic/public', () => ({ env: { PUBLIC_PHP_BASE_URL: 'http://php.test/cgmembers' } }))
const { load } = await import('../../src/routes/admin/+layout.server')

const run = (user: object | null) => (load as (e: unknown) => Promise<unknown>)({ parent: async () => ({ user }), cookies: {} })
const outcome = (p: Promise<unknown>) => p.then(v => ({ ok: v }), (e: { status: number, location?: string }) => ({ status: e.status, location: e.location }))
const admin = { uid: 1, admin: true }
const httpError = (status: number) => { try { error(status, 'x') } catch (e) { return e } }

describe('the admin dashboard guard', () => {
  it('sends a visitor to sign in', async () => expect(await outcome(run(null))).toEqual({ status: 302, location: '/login' }))

  it('refuses a member who is not an admin, without asking PHP', async () => {
    expect(await outcome(run({ uid: 2, admin: false }))).toEqual({ status: 403, location: undefined })
    expect(adminOverview).not.toHaveBeenCalled()
  })

  it('gives an admin PHP allows the overview', async () => {
    adminOverview.mockResolvedValue({ members: { total: 3, active: 2 } })
    expect(await outcome(run(admin))).toEqual({ ok: { user: admin, overview: { members: { total: 3, active: 2 } } } })
  })

  it("sends an admin PHP does not allow on to PHP's admin pages", async () => {
    adminOverview.mockRejectedValue(httpError(403))
    expect(await outcome(run(admin))).toEqual({ status: 302, location: 'http://php.test/cgmembers/sadmin' })
  })

  it('passes on a PHP failure', async () => {
    adminOverview.mockRejectedValue(httpError(502))
    expect(await outcome(run(admin))).toEqual({ status: 502, location: undefined })
  })
})
