import { describe, it, expect, vi } from 'vitest'
import { generateKeyPairSync, verify } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// The IRS client: the JWTs it signs (the claims the IRS guide asks for), reading an answer code, and the fake IRS.
const env: Record<string, string> = { E2E_FAKE_IRS: '1' }
vi.mock('$env/dynamic/private', () => ({ env }))
const { IrsDown, answerCode, fake, fakeIrs, jwt, sorMessages, tinMatch } = await import('../../src/lib/server/irs')

const part = (t: string, i: number) => JSON.parse(Buffer.from(t.split('.')[i], 'base64url').toString())

describe('IRS client', () => {
  it('signs a JWT the IRS accepts: RS256 with kid; iss, sub, aud, exp 15 minutes on, a unique jti', () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const key = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), aud = 'https://api.alt.www4.irs.gov/auth/oauth/v2/token'
    const t = jwt('user7', key, 'k1', 'client9', aud, 1000), t2 = jwt('user7', key, 'k1', 'client9', aud, 1000)
    expect(part(t, 0)).toEqual({ alg: 'RS256', typ: 'JWT', kid: 'k1' })
    expect(part(t, 1)).toMatchObject({ iss: 'client9', sub: 'user7', aud, iat: 1000, exp: 1900 })
    expect(part(t, 1).jti).not.toBe(part(t2, 1).jti)
    const [h, b, s] = t.split('.')
    expect(verify('sha256', Buffer.from(`${h}.${b}`), publicKey, Buffer.from(s, 'base64url'))).toBe(true)
  })

  it('reads the answer code, or counts no code as no answer', () => {
    expect(answerCode({ tinMatchCode: '3' })).toBe(3)
    expect(answerCode({ code: 0 })).toBe(0)
    expect(() => answerCode({ code: 'X' })).toThrow(IrsDown)
  })

  it('fakes the IRS: answers by the last 4 digits, and can be down', async () => {
    expect(await tinMatch('123456789', 'Bea Two')).toBe(0)
    expect(await tinMatch('123450003', 'Bea Two')).toBe(3)
    expect(await tinMatch('123450002', 'Bea Two')).toBe(2)
    fakeIrs.down = true
    await expect(tinMatch('123456789', 'Bea Two')).rejects.toThrow(IrsDown)
    fakeIrs.down = false
    expect(fakeIrs.sent).toEqual(['123456789', '123450003', '123450002'])
  })

  it('is never fake in production', () => {
    const was = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try { expect(fake()).toBe(false) } finally { process.env.NODE_ENV = was }
  })

  it('reads the real mailbox with a token, keeping a message\'s text (a bulk result file)', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }), path = join(mkdtempSync(join(tmpdir(), 'irs-')), 'key.pem')
    writeFileSync(path, privateKey.export({ type: 'pkcs8', format: 'pem' }))
    Object.assign(env, { E2E_FAKE_IRS: '', IRS_CLIENT_ID: 'cid', IRS_USER_ID: 'uid', IRS_KEY_PATH: path, IRS_KID: 'k1' })
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'tok' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ messages: [{ id: 'm1', subject: 'Results', content: '2;111111111;AL ONEIL;1;0' }, { subject: 'no id' }] })))
    vi.stubGlobal('fetch', fetch)
    try {
      expect(await sorMessages()).toEqual([{ id: 'm1', subject: 'Results', text: '2;111111111;AL ONEIL;1;0' }])
      expect(fetch.mock.calls[1][1].headers.authorization).toBe('Bearer tok')
    } finally {
      vi.unstubAllGlobals()
      Object.assign(env, { E2E_FAKE_IRS: '1', IRS_CLIENT_ID: '' })
    }
  })
})
