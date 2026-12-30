import { describe, it, expect, beforeEach, vi } from 'vitest'

const appPhp = vi.fn(), phpAccount = vi.fn(), addressBlocked = vi.fn(), addressFailed = vi.fn(), appSignin = vi.fn(), confirm = vi.fn()
vi.mock('../../src/lib/server/app-api', () => ({ appPhp: (...a: unknown[]) => appPhp(...a) }))
vi.mock('../../src/lib/server/php-login', () => ({ phpAccount: (...a: unknown[]) => phpAccount(...a) }))
vi.mock('../../src/lib/server/signin', () => ({
  addressBlocked: (...a: unknown[]) => addressBlocked(...a), addressFailed: (...a: unknown[]) => addressFailed(...a),
  appSignin: (...a: unknown[]) => appSignin(...a), confirm: (...a: unknown[]) => confirm(...a)
}))
const { signinByPassword, signinByCard, signinByCode } = await import('../../src/lib/server/app-signin')

const IP = '10.0.0.1', TOKEN = { status: 200, data: { token: 't' } }
const bea = { uid: 5, ok: true, co: false, admin: false, mfa: false, strong: false, avoid: [] }
const card = (more = {}) => ({ status: 200, data: { ...bea, actFor: 9, demo: false, ...more } })

beforeEach(() => {
  vi.clearAllMocks()
  addressBlocked.mockResolvedValue(false)
  phpAccount.mockResolvedValue(bea)
  appSignin.mockResolvedValue({ ok: true, uid: 5 })
  appPhp.mockImplementation(async (op: string) => op === 'issue' ? TOKEN : card())
})

describe('signinByPassword', () => {
  it('has PHP make the token once node has signed the member in', async () => {
    expect(await signinByPassword({ identifier: ' b@ ', password: 'pw', label: 'Phone', deviceKey: 'dk' }, IP)).toEqual(TOKEN)
    expect(phpAccount).toHaveBeenCalledWith('b@')
    expect(appPhp).toHaveBeenCalledWith('issue', { uid: 5, label: 'Phone', deviceKey: 'dk', actFor: '', trust: 0 })
  })

  it('passes on a passcode handle or a refusal, with the status PHP gave', async () => {
    appSignin.mockResolvedValueOnce({ ok: true, mfa: 'h' })
    expect(await signinByPassword({ identifier: 'b@', password: 'pw' }, IP)).toEqual({ status: 200, data: { mfa: 'h' } })
    appSignin.mockResolvedValueOnce({ ok: false, why: 'not-ok' })
    expect(await signinByPassword({ identifier: 'b@', password: 'pw' }, IP)).toEqual({ status: 403, data: { error: 'not-ok' } })
    addressBlocked.mockResolvedValueOnce(true)
    expect(await signinByPassword({ identifier: 'b@', password: 'pw' }, IP)).toEqual({ status: 429, data: { error: 'flooding' } })
    expect(await signinByPassword({ identifier: 'b@' }, IP)).toMatchObject({ status: 400 })
  })
})

describe('signinByCard', () => {
  it('needs the cardholder\'s password off demo, and acts for the card\'s account', async () => {
    expect(await signinByCard({ qr: 'Q', skipMfa: true }, IP)).toEqual({ status: 401, data: { error: 'password-needed' } })
    expect(await signinByCard({ qr: 'Q', password: 'pw', skipMfa: true, label: 'Phone', deviceKey: 'dk' }, IP)).toEqual(TOKEN)
    expect(appSignin).toHaveBeenCalledWith(bea, 'pw', IP, { label: 'Phone', deviceKey: 'dk', actFor: 9 }, false)
    expect(appPhp).toHaveBeenCalledWith('issue', expect.objectContaining({ actFor: 9 }))
  })

  it('takes a demo card alone, and its choice to skip the passcode', async () => {
    appPhp.mockImplementation(async (op: string) => op === 'issue' ? TOKEN : card({ demo: true }))
    await signinByCard({ qr: 'Q', skipMfa: true }, IP)
    expect(appSignin).toHaveBeenLastCalledWith(bea, null, IP, expect.anything(), true)
    await signinByCard({ qr: 'Q', skipMfa: '0' }, IP)
    expect(appSignin).toHaveBeenLastCalledWith(bea, null, IP, expect.anything(), false)
  })

  it('counts a bad card against the address, but not a card of the wrong kind', async () => {
    appPhp.mockResolvedValueOnce({ status: 401, data: { error: 'bad-card' } })
    expect(await signinByCard({ qr: 'Q', password: 'pw' }, IP)).toEqual({ status: 401, data: { error: 'bad-card' } })
    expect(addressFailed).toHaveBeenCalledWith(IP)
    appPhp.mockResolvedValueOnce({ status: 406, data: { error: 'wrong-kind' } })
    expect(await signinByCard({ qr: 'Q', password: 'pw' }, IP)).toEqual({ status: 406, data: { error: 'wrong-kind' } })
    expect(addressFailed).toHaveBeenCalledTimes(1)
  })

  it('signs in no administrator that PHP refuses by card, and does not count the card as bad', async () => {
    appPhp.mockResolvedValueOnce({ status: 403, data: { error: 'admin-card' } })
    expect(await signinByCard({ qr: 'Q', skipMfa: true }, IP)).toEqual({ status: 403, data: { error: 'admin-card' } })
    expect(appSignin).not.toHaveBeenCalled()
    expect(addressFailed).not.toHaveBeenCalled()
  })

  it('looks at no card from an address that failed too often', async () => {
    addressBlocked.mockResolvedValueOnce(true)
    expect(await signinByCard({ qr: 'Q', password: 'pw' }, IP)).toEqual({ status: 429, data: { error: 'flooding' } })
    expect(appPhp).not.toHaveBeenCalled()
  })
})

describe('signinByCode', () => {
  it('makes the token with what the first step kept, trusted if asked', async () => {
    confirm.mockResolvedValueOnce({ ok: true, uid: 5, ctx: { label: 'Phone', deviceKey: 'dk', actFor: 9 } })
    expect(await signinByCode({ mfa: 'h', code: '12345678', trust: 1 }, IP)).toEqual(TOKEN)
    expect(confirm).toHaveBeenCalledWith('h', '12345678', IP, true)
    expect(appPhp).toHaveBeenCalledWith('issue', { uid: 5, label: 'Phone', deviceKey: 'dk', actFor: 9, trust: 1 })
    confirm.mockResolvedValueOnce({ ok: false, why: 'expired' })
    expect(await signinByCode({ mfa: 'h', code: '1', trust: 0 }, IP)).toEqual({ status: 401, data: { error: 'expired' } })
  })
})
