import { describe, it, expect, beforeEach, vi } from 'vitest'

const env: Record<string, string | undefined> = {}
vi.mock('$env/dynamic/private', () => ({ get env() { return env } }))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'web', isNativePlatform: () => false } }))
vi.mock('../../app/src/storage', () => ({ store: { get: async () => undefined, set: async () => {}, del: async () => {} } }))
const { assetLinks, appleLinks } = await import('../../src/lib/server/app-links')
const { ANDROID_ID } = await import('../../src/lib/server/app-stores')
const { movedCode, movedParam } = await import('../../app/src/lib/auth')

beforeEach(() => { for (const k of Object.keys(env)) delete env[k] })

describe('app links', () => {
  it('vouches for nothing until the fingerprints and app id are set', () => {
    expect(assetLinks()).toBeNull()
    expect(appleLinks()).toBeNull()
  })
  it('lists each Android fingerprint for the app', () => {
    env.ANDROID_CERT_SHA256 = 'AA:BB, CC:DD'
    expect(assetLinks()).toEqual([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: ANDROID_ID, sha256_cert_fingerprints: ['AA:BB', 'CC:DD'] } }])
  })
  it('sends only /moved links with a code to the iOS app', () => {
    env.APPLE_APP_ID = 'TEAM.earth.commongood.cgpay'
    expect(appleLinks()).toEqual({ applinks: { details: [{ appIDs: ['TEAM.earth.commongood.cgpay'], components: [{ '/': '/moved', '?': { c: '?*' } }] }] } })
  })
})

describe('movedCode', () => {
  it('takes the code from a /moved link only', () => {
    expect(movedCode('https://pay.test.commongood.earth/moved?c=abc123')).toBe('abc123')
    expect(movedCode('https://pay.test.commongood.earth/dashboard?c=abc123')).toBe('')
    expect(movedCode('https://pay.test.commongood.earth/moved')).toBe('')
    expect(movedCode(undefined)).toBe('')
    expect(movedCode('not a url')).toBe('')
  })
  it('reads the legacy app saying it is done', () => {
    expect(movedParam('https://pay.test.commongood.earth/moved?n=ab12&none=1', 'n')).toBe('ab12')
    expect(movedParam('https://pay.test.commongood.earth/moved?c=ab12', 'n')).toBe('')
  })
})
