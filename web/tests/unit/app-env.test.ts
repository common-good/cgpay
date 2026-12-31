import { describe, it, expect, vi, beforeEach } from 'vitest'

const kv = new Map<string, unknown>()
vi.mock('../../app/src/storage', () => ({
  store: {
    get: async (k: string) => kv.get(k),
    set: async (k: string, v: unknown) => { kv.set(k, v) },
    del: async (k: string) => { kv.delete(k) },
    all: async (p: string) => [...kv].filter(([k]) => k.startsWith(p)).sort(([a], [b]) => a < b ? -1 : 1)
  }
}))
const ls = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v), removeItem: (k: string) => void ls.delete(k) })

const { env, isDemo, keepsEmail, mismatch, target, switchTo, signedInFor, dropShelved, liveOf, restoreEnv, resetEnv, START } = await import('../../app/src/lib/env')
const { cardKind } = await import('../../app/src/lib/qr')
const { secret } = await import('../../app/src/lib/secure')

beforeEach(() => { kv.clear(); ls.clear() })

describe('cardKind', () => {
  it('tells test cards from real ones, whatever the case of the address', () => {
    expect(cardKind('HTTP://6VM.RC4.ME/KDCA12345a')).toBe('test')
    expect(cardKind('http://6vm.rc2.me/KDCA12345a')).toBe('real')
    expect(cardKind('garbage')).toBeNull()
  })
})

describe('which env a card belongs to', () => {
  it('starts at the build\'s env, where a real card is an ordinary scan and a test card asks for demo', () => {
    expect(env()).toBe(START)
    expect(mismatch('real')).toBe(false)
    expect(mismatch('test')).toBe(true)
    expect(target('test')).toBe('demo')
  })
  it('in demo, a test card is ordinary and a real card goes back to the start env', async () => {
    await switchTo('demo')
    expect(isDemo()).toBe(true)
    expect(mismatch('test')).toBe(false)
    expect(mismatch('real')).toBe(true)
    expect(target('real')).toBe(START)
  })
  it('puts each env at its own pay site', () => {
    expect(liveOf('demo')).toBe('https://pay.demo.commongood.earth')
    expect(liveOf('main')).toBe('https://pay.members.commongood.earth')
    expect(liveOf('beta')).toBe('https://pay.beta.commongood.earth')
    expect(liveOf('staging')).toBe('https://pay.staging.commongood.earth')
  })
})

describe('switchTo', () => {
  const m = (acct: string) => ({ uid: 1, admin: false, accounts: [{ uid: 1, name: 'x', isCo: false, photo: null, device: { accountId: acct } }] })

  it('shelves this env\'s sign-in and brings back the other\'s, so switching back asks for nothing', async () => {
    await secret.set('token', 'real-token'); kv.set('member', m('KDCA')); kv.set('acct', 1); kv.set('dftAcct', 1)
    await switchTo('demo')
    expect(env()).toBe('demo')
    expect(await secret.get('token')).toBeUndefined()
    expect(kv.get('member')).toBeUndefined()
    await secret.set('token', 'demo-token'); kv.set('member', m('KDCD'))
    await switchTo(START)
    expect(await secret.get('token')).toBe('real-token')
    expect(kv.get('member')).toEqual(m('KDCA'))
    await switchTo('demo')
    expect(await secret.get('token')).toBe('demo-token')
  })

  it('does nothing when already there', async () => {
    await secret.set('token', 't')
    await switchTo(START)
    expect(await secret.get('token')).toBe('t')
  })
})

describe('signedInFor', () => {
  const mainOf = (id: string) => id.slice(0, 4)
  it('is true only with a token and the card\'s account among the shelved accounts', async () => {
    kv.set('member', { uid: 1, admin: false, accounts: [{ uid: 1, name: 'x', isCo: false, photo: null, device: { accountId: 'KDCA12' } }] })
    await secret.set('token', 't')
    await switchTo('demo')
    expect(await signedInFor(START, 'KDCA', mainOf)).toBe(true)
    expect(await signedInFor(START, 'KDCB', mainOf)).toBe(false)
    expect(await signedInFor('beta', 'KDCA', mainOf)).toBe(false)
  })
})

describe('dropShelved', () => {
  it('forgets the other env\'s sign-in (keeping its default account) and hands back its token to end', async () => {
    await secret.set('token', 'real-token'); kv.set('member', { uid: 1 }); kv.set('dftAcct', 7)
    await switchTo('demo')
    expect(await dropShelved()).toEqual([{ env: START, token: 'real-token' }])
    await switchTo(START)
    expect(await secret.get('token')).toBeUndefined()
    expect(kv.get('member')).toBeUndefined()
    expect(kv.get('dftAcct')).toBe(7)
  })
})

describe('a switch cut short', () => {
  const realT = 'test.aaa', demoT = 'demo.bbb'
  it('after the shelf copy: still in the start env, with its token', async () => {
    await secret.set('token', realT); await secret.set('env:test:token', realT)
    await restoreEnv()
    expect(env()).toBe(START)
    expect(await secret.get('token')).toBe(realT)
  })
  it('after the demo token came down but before the pointer moved: in demo, the real token still shelved', async () => {
    await secret.set('env:test:token', realT); await secret.set('token', demoT); await secret.set('env', START)
    await restoreEnv()
    expect(env()).toBe('demo')
    expect(await secret.get('env:test:token')).toBe(realT)
  })
  it('after the current token went (demo had none) but before the pointer moved: back in the start env with its token', async () => {
    await secret.set('env:test:token', realT); kv.set('env:test:member', { uid: 1 }); await secret.set('env', START)
    await restoreEnv()
    expect(env()).toBe(START)
    expect(await secret.get('token')).toBe(realT)
    expect(kv.get('member')).toEqual({ uid: 1 })
  })
  it('a finished switch clears the shelf it took down, so signing out there cannot bring a token back', async () => {
    await secret.set('token', realT)
    await switchTo('demo'); await secret.set('token', demoT)
    await switchTo(START)
    expect(await secret.get('env:test:token')).toBeUndefined()
    await secret.del('token'); await dropShelved()
    await restoreEnv()
    expect(await secret.get('token')).toBeUndefined()
  })
  it('a token in the current slot says which env the app is in, whatever the pointer says', async () => {
    ls.set('env', START); await secret.set('token', demoT)
    await restoreEnv()
    expect(env()).toBe('demo')
  })
})

describe('restoreEnv', () => {
  it('takes the Keychain\'s pointer back when the phone cleared localStorage', async () => {
    await switchTo('demo')
    ls.clear()
    expect(env()).toBe(START)
    await restoreEnv()
    expect(env()).toBe('demo')
  })
  it('changes nothing when there is no kept pointer', async () => {
    await restoreEnv()
    expect(env()).toBe(START)
  })
})

describe('resetEnv', () => {
  it('puts the app back at its own env', async () => {
    await switchTo('demo')
    await resetEnv()
    await restoreEnv()
    expect(env()).toBe(START)
  })
})

describe('the hosts a build lets its WebView open', () => {
  const allowed = async (start: string) => {
    vi.resetModules()
    vi.stubEnv('START_ENV', start)
    try { return (await import('../../app/capacitor.config')).default.server?.allowNavigation } finally { vi.unstubAllEnvs() }
  }
  it('lets a production build open the members hosts, main (old links redirect from there) and demo', async () => {
    expect(await allowed('main')).toEqual(['main.commongood.earth', '*.main.commongood.earth', 'members.commongood.earth', '*.members.commongood.earth', 'demo.commongood.earth', '*.demo.commongood.earth'])
  })
  it('lets a test build open test and demo only', async () => {
    expect(await allowed('test')).toEqual(['test.commongood.earth', '*.test.commongood.earth', 'demo.commongood.earth', '*.demo.commongood.earth'])
  })
})

describe('keepsEmail', () => {
  it('is true while the app is in test or dev, not in demo', () => {
    expect(keepsEmail()).toBe(true) // START is test here
    for (const [e, yes] of [['dev', true], ['demo', false], ['staging', false], ['beta', false], ['main', false]] as const) { ls.set('env', e); expect(keepsEmail()).toBe(yes) }
  })
})

describe('a build that starts at demo', () => {
  it('keeps a demo sign-in where it is, now and at the next start, and has no real env to go to', async () => {
    vi.resetModules()
    vi.stubEnv('VITE_START_ENV', 'demo')
    try {
      const d = await import('../../app/src/lib/env'), { secret } = await import('../../app/src/lib/secure')
      await secret.set('token', 'demo.old')
      await d.switchTo('demo')
      expect(await secret.get('token')).toBe('demo.old')
      await d.restoreEnv()
      expect([d.START, d.env(), d.live(), d.target('real')]).toEqual(['demo', 'demo', 'https://pay.demo.commongood.earth', null])
    } finally { vi.unstubAllEnvs(); vi.resetModules() }
  })
})
