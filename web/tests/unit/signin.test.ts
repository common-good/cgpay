import { describe, it, expect, beforeEach, vi } from 'vitest'

const privateEnv = { PHP_SSO_SECRET: 'test-secret' }
vi.mock('$env/dynamic/private', () => ({ get env() { return privateEnv } }))

// The database as signin.ts sees it: flood counts by event, the stored hash, a trusted browser and app installation, a passcode row.
let db: { flood: Record<string, number>; pass: string; trust: boolean; appTrust: boolean; code: object | null }
const query = vi.fn(async (sql: string, args: unknown[]) => {
  if (sql.includes('FROM flood')) return [[{ n: db.flood[args[0] as string] ?? 0 }]]
  if (sql.includes('SELECT pass')) return [[{ pass: db.pass }]]
  if (sql.includes('FROM device_trust')) return [db.trust ? [{ id: 4 }] : []]
  if (sql.includes('FROM app_tokens')) return [db.appTrust ? [{ id: 6 }] : []]
  if (sql.includes('FROM signin_codes')) return [db.code ? [db.code] : []]
  return [[{ name: 'Bea Two' }]]
})
const insert = vi.fn(), update = vi.fn(), remove = vi.fn()
const phpAccount = vi.fn(), phpRehash = vi.fn(), phpSso = vi.fn(), phpSendCode = vi.fn()
vi.mock('../../src/lib/server/db', () => ({ default: { query: (...a: unknown[]) => query(...(a as [string, unknown[]])) } }))
vi.mock('../../src/lib/server/data', () => ({ insert: (...a: unknown[]) => insert(...a), update: (...a: unknown[]) => update(...a), remove: (...a: unknown[]) => remove(...a) }))
vi.mock('../../src/lib/server/env', () => ({ phpCookieDomain: () => 'example.test' }))
vi.mock('../../src/lib/server/sso-cookies', () => ({ setSsoCookies: vi.fn() }))
vi.mock('../../src/lib/server/password', () => ({
  checkPassword: async (pw: string, stored: string) => pw === 'Right1!' && stored !== '' && !stored.startsWith('$argon2id$v=19$m=19456,t=2,p=1$6lg7'),
  hashPassword: async () => 'NEWHASH',
  needsRehash: (stored: string) => stored.startsWith('$S$')
}))
vi.mock('../../src/lib/server/php-login', () => ({
  phpAccount: (...a: unknown[]) => phpAccount(...a), phpRehash: (...a: unknown[]) => phpRehash(...a), phpSso: (...a: unknown[]) => phpSso(...a)
}))
vi.mock('../../src/lib/server/php-reset', () => ({ phpSendCode: (...a: unknown[]) => phpSendCode(...a) }))

const { signin, appSignin, confirm, codeHash, trustBrowser, IP_FAILS, USER_FAILS, CODE_SECS, CODE_TRIES } = await import('../../src/lib/server/signin')

const NOW = 1_800_000_000
const IP = '10.0.0.1'
const CTX = { label: 'Phone', deviceKey: 'dk', actFor: 7 }
const bea = { uid: 5, ok: true, co: false, admin: false, mfa: false, strong: false, avoid: [] as string[] }
const inserted = (table: string) => insert.mock.calls.filter(c => c[0] === table).map(c => c[1])

beforeEach(() => {
  vi.clearAllMocks()
  db = { flood: {}, pass: '$argon2id$stored', trust: false, appTrust: false, code: null }
  phpAccount.mockResolvedValue(bea)
  phpSendCode.mockResolvedValue('email')
  insert.mockResolvedValue({ insertId: 9, affectedRows: 1 })
  update.mockResolvedValue({ affectedRows: 1 })
})

describe('signin', () => {
  it('signs a member in with the right password and clears the account\'s failures', async () => {
    expect(await signin('b@', 'Right1!', IP, undefined, NOW)).toEqual({ ok: true, uid: 5 })
    expect(remove).toHaveBeenCalledWith('flood', { event: 'failed_login_attempt_user', identifier: `5-${IP}` })
    expect(phpRehash).not.toHaveBeenCalled()
  })

  it('refuses a wrong password, counting it against the address and the account from it', async () => {
    expect(await signin('b@', 'wrong', IP, undefined, NOW)).toEqual({ ok: false, why: 'bad-login' })
    expect(inserted('flood')).toEqual([
      { event: 'failed_login_attempt_ip', identifier: IP, timestamp: NOW, expiration: NOW + 3600 },
      { event: 'failed_login_attempt_user', identifier: `5-${IP}`, timestamp: NOW, expiration: NOW + 6 * 3600 }
    ])
  })

  it('gives an unknown account and a company the same answer as a wrong password', async () => {
    phpAccount.mockResolvedValueOnce(null)
    expect(await signin('nobody', 'Right1!', IP, undefined, NOW)).toEqual({ ok: false, why: 'bad-login' })
    expect(inserted('flood')).toHaveLength(1) // the address only
    phpAccount.mockResolvedValueOnce({ ...bea, co: true })
    expect(await signin('c@', 'Right1!', IP, undefined, NOW)).toEqual({ ok: false, why: 'bad-login' })
  })

  it('stops an address or an account that failed too often, before looking at the password', async () => {
    db.flood.failed_login_attempt_ip = IP_FAILS
    expect(await signin('b@', 'Right1!', IP, undefined, NOW)).toEqual({ ok: false, why: 'flooding' })
    expect(phpAccount).not.toHaveBeenCalled()
    db.flood = { failed_login_attempt_user: USER_FAILS }
    expect(await signin('b@', 'Right1!', IP, undefined, NOW)).toEqual({ ok: false, why: 'flooding' })
    expect(insert).not.toHaveBeenCalled()
  })

  it('refuses an administrator\'s weak password where a strong one is needed', async () => {
    phpAccount.mockResolvedValue({ ...bea, admin: true, strong: true, avoid: ['Right'] })
    expect(await signin('a@', 'Right1!', IP, undefined, NOW)).toEqual({ ok: false, why: 'weak-admin-password' })
  })

  it('has PHP store a new hash after a sign-in with an older kind', async () => {
    db.pass = '$S$Dold'
    await signin('b@', 'Right1!', IP, undefined, NOW)
    expect(phpRehash).toHaveBeenCalledWith(5, '$S$Dold', 'NEWHASH')
  })

  it('asks a member with MFA for an emailed passcode, storing only hashes', async () => {
    phpAccount.mockResolvedValue({ ...bea, mfa: true })
    const r = await signin('b@', 'Right1!', IP, undefined, NOW) as { ok: true; mfa: string }
    expect(r.mfa).toMatch(/^[0-9a-f]{64}$/)
    const [uid, code, purpose] = phpSendCode.mock.calls[0]
    expect([uid, purpose]).toEqual([5, 'signin'])
    expect(code).toMatch(/^[0-9]{8}$/)
    const row = inserted('signin_codes')[0]
    expect(row).toMatchObject({ uid: 5, codeHash: codeHash(5, code), expires: NOW + CODE_SECS, tries: 0, created: NOW })
    expect(JSON.stringify(row)).not.toContain(r.mfa)
  })

  it('skips the passcode in a browser trusted for the account', async () => {
    phpAccount.mockResolvedValue({ ...bea, mfa: true })
    db.trust = true
    expect(await signin('b@', 'Right1!', IP, 'key', NOW)).toEqual({ ok: true, uid: 5 })
    expect(update).toHaveBeenCalledWith('device_trust', { lastUsed: NOW }, { id: 4 })
    expect(phpSendCode).not.toHaveBeenCalled()
  })

  it('says so when the passcode could not be sent', async () => {
    phpAccount.mockResolvedValue({ ...bea, mfa: true })
    phpSendCode.mockResolvedValue(null)
    expect(await signin('b@', 'Right1!', IP, undefined, NOW)).toEqual({ ok: false, why: 'unavailable' })
  })
})

describe('confirm', () => {
  const row = (more = {}) => ({ id: 3, uid: 5, codeHash: codeHash(5, '12345678'), tries: 0, expires: NOW + 60, usedAt: null, ctx: null, ...more })

  it('signs in with the right passcode, once', async () => {
    db.code = row()
    expect(await confirm('h', ' 12345678 ', IP, false, NOW)).toEqual({ ok: true, uid: 5, ctx: null })
    expect(update).toHaveBeenCalledWith('signin_codes', { tries: 1 }, { id: 3, tries: 0 })
    expect(update).toHaveBeenCalledWith('signin_codes', { usedAt: NOW, ctx: null }, { id: 3, usedAt: null })
    db.code = row({ usedAt: NOW })
    expect(await confirm('h', '12345678', IP, false, NOW)).toEqual({ ok: false, why: 'bad-handle' })
  })

  it('refuses a wrong passcode and counts it as a failed sign-in', async () => {
    db.code = row()
    expect(await confirm('h', '87654321', IP, false, NOW)).toEqual({ ok: false, why: 'bad-code' })
    expect(inserted('flood')).toHaveLength(2)
  })

  it('refuses a handle out of tries, an expired one, one lost to a parallel try, and an unknown one', async () => {
    db.code = row({ tries: CODE_TRIES })
    expect(await confirm('h', '12345678', IP, false, NOW)).toEqual({ ok: false, why: 'bad-handle' })
    db.code = row({ expires: NOW })
    expect(await confirm('h', '12345678', IP, false, NOW)).toEqual({ ok: false, why: 'expired' })
    db.code = row()
    update.mockResolvedValueOnce({ affectedRows: 0 })
    expect(await confirm('h', '12345678', IP, false, NOW)).toEqual({ ok: false, why: 'bad-handle' })
    db.code = null
    expect(await confirm('h', '12345678', IP, false, NOW)).toEqual({ ok: false, why: 'bad-handle' })
  })

  it('stops an account that failed too often from that address', async () => {
    db.code = row()
    db.flood.failed_login_attempt_user = USER_FAILS
    expect(await confirm('h', '12345678', IP, false, NOW)).toEqual({ ok: false, why: 'flooding' })
  })

  it('gives the store app back what its token needs, and keeps the website and the app to their own handles', async () => {
    db.code = row({ ctx: JSON.stringify(CTX) })
    expect(await confirm('h', '12345678', IP, false, NOW)).toEqual({ ok: false, why: 'bad-handle' })
    expect(await confirm('h', '12345678', IP, true, NOW)).toEqual({ ok: true, uid: 5, ctx: CTX })
    db.code = row()
    expect(await confirm('h', '12345678', IP, true, NOW)).toEqual({ ok: false, why: 'bad-handle' })
  })
})

describe('appSignin', () => {
  it('refuses an account not yet ok, after the right password', async () => {
    expect(await appSignin({ ...bea, ok: false }, 'Right1!', IP, CTX, false, NOW)).toEqual({ ok: false, why: 'not-ok' })
    expect(await appSignin({ ...bea, ok: false }, 'wrong', IP, CTX, false, NOW)).toEqual({ ok: false, why: 'bad-login' })
  })

  it('skips the passcode on an app installation trusted for the account, not on a trusted browser', async () => {
    db.trust = true
    const r = await appSignin({ ...bea, mfa: true }, 'Right1!', IP, CTX, false, NOW) as { ok: true; mfa: string }
    expect(r.mfa).toMatch(/^[0-9a-f]{64}$/)
    expect(inserted('signin_codes')[0]).toMatchObject({ ctx: JSON.stringify(CTX) })
    db.appTrust = true
    expect(await appSignin({ ...bea, mfa: true }, 'Right1!', IP, CTX, false, NOW)).toEqual({ ok: true, uid: 5 })
  })

  it('takes a demo card alone, with no password to check or count, and may skip the passcode', async () => {
    expect(await appSignin(bea, null, IP, CTX, false, NOW)).toEqual({ ok: true, uid: 5 })
    expect(await appSignin({ ...bea, mfa: true }, null, IP, CTX, true, NOW)).toEqual({ ok: true, uid: 5 })
    expect(await appSignin({ ...bea, co: true }, null, IP, CTX, false, NOW)).toEqual({ ok: false, why: 'bad-login' })
    expect(await appSignin(null, null, IP, CTX, false, NOW)).toEqual({ ok: false, why: 'bad-login' })
    expect(insert).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
  })
})

describe('trustBrowser', () => {
  it('keeps the browser\'s key, or gives it one, and records only its hash', async () => {
    const jar: Record<string, string> = {}
    const cookies = { get: (k: string) => jar[k], set: vi.fn((k: string, v: string, _opts?: object) => { jar[k] = v }) }
    await trustBrowser(cookies as never, 5, NOW)
    const key = jar.cgdevice
    expect(key).toMatch(/^[0-9a-f]{64}$/)
    expect(cookies.set.mock.calls[0][2]).toMatchObject({ httpOnly: true, secure: true, domain: 'example.test' })
    expect(inserted('device_trust')[0]).toMatchObject({ uid: 5, created: NOW, lastUsed: NOW })
    expect(JSON.stringify(inserted('device_trust')[0])).not.toContain(key)
    insert.mockRejectedValueOnce(Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' }))
    await trustBrowser(cookies as never, 5, NOW)
    expect(jar.cgdevice).toBe(key)
  })
})
