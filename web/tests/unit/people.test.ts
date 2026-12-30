import { describe, it, expect, beforeEach, vi } from 'vitest'

const query = vi.fn(async (..._a: unknown[]): Promise<unknown> => [[]])
vi.mock('../../src/lib/server/db', () => ({ default: { query: (...a: unknown[]) => query(...a) } }))
const requireUser = vi.fn()
vi.mock('$lib/server/auth', () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }))

const { autocompletePeople } = await import('../../src/lib/server/people')
const { GET } = await import('../../src/routes/api/people-autocomplete/+server')

const call = (q: string, extra = '') => (GET as (e: unknown) => Promise<Response>)({ cookies: {}, url: new URL(`http://x/api/people-autocomplete?q=${q}${extra}`) })

describe('autocompletePeople', () => {
  beforeEach(() => query.mockClear())

  it('matches the name anywhere, ranks the sponsee\'s own grantors first, and bounds the limit', async () => {
    await autocompletePeople(7, 'ada', 500)
    const [sql, args] = query.mock.calls[0] as [string, unknown[]]
    expect(sql).toContain('p.fullName LIKE ?')
    expect(sql).toContain('WHERE uid = ? AND pid IS NOT NULL')
    expect(sql).toContain('LIMIT 50')
    expect(args).toEqual(['%ada%', 7])
    await autocompletePeople(7, 'ada', 0)
    expect(query.mock.calls[1][0]).toContain('LIMIT 20')
  })

  it('gives plain fields, empty text for missing ones and a null state when unknown', async () => {
    query.mockResolvedValueOnce([[{ pid: '3', fullName: 'Ada Lovelace', email: null, phone: '+1', address: null, city: 'Boston', state: null, zip: '02108' }]])
    expect(await autocompletePeople(7, 'ada')).toEqual([{ pid: 3, fullName: 'Ada Lovelace', email: '', phone: '+1', address: '', city: 'Boston', state: null, zip: '02108' }])
  })
})

describe('GET /api/people-autocomplete', () => {
  beforeEach(() => { query.mockClear(); requireUser.mockReset() })

  it('refuses an account that is not sponsored', async () => {
    requireUser.mockResolvedValue({ uid: 7, sponsored: false })
    await expect(call('ada')).rejects.toMatchObject({ status: 403 })
    expect(query).not.toHaveBeenCalled()
  })

  it('answers nothing for a query under two letters, and the people otherwise', async () => {
    requireUser.mockResolvedValue({ uid: 7, sponsored: true })
    expect(await (await call('a')).json()).toEqual({ people: [] })
    expect(query).not.toHaveBeenCalled()
    query.mockResolvedValueOnce([[{ pid: 3, fullName: 'Ada' }]])
    expect((await (await call('ad')).json()).people[0].fullName).toBe('Ada')
  })

  it('answers an empty list when the database fails, so the form still works', async () => {
    requireUser.mockResolvedValue({ uid: 7, sponsored: true })
    query.mockRejectedValueOnce(new Error('down'))
    expect(await (await call('ada')).json()).toEqual({ people: [] })
  })
})
