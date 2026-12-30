import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import fx from '../fixtures/php/cry.json'

const envState: Record<string, string | undefined> = {}
vi.mock('$env/dynamic/private', () => ({ get env() { return envState } }))
vi.mock('$app/environment', () => ({ dev: false }))

const { setCryConf, cryHow } = await import('../../src/lib/server/cgconf')
const { cry, decry, cryEmail, cryPhone, fmtPhone, cryType, isCrypted, CRYPT_FLAG } = await import('../../src/lib/server/cry')

const { deV } = await import('../support/de-v')

const hex = (s: string) => Buffer.from(s, 'hex')
const out = (v: string | Buffer) => (Buffer.isBuffer(v) ? v : Buffer.from(v, 'latin1')).toString('hex')

describe('cry matches PHP u\\cry (fixtures from gen-cry.php, test keys)', () => {
  beforeEach(() => setCryConf(fx.cryHows))

  it.each(fx.cry.map(c => [c.type, c.in.slice(0, 16), c]))('%s %s...', (t, _, c) => {
    const ty = t as 'C' | 'H' | 'P' | 'S'
    expect(out(cry(ty as 'P', hex(c.in)))).toBe(c.out)
    const back = decry(ty as 'S', ty === 'S' ? hex(c.out) : hex(c.out).toString('latin1'))
    if ('PC'.includes(ty)) expect(back).toBe(hex(c.in).toString('utf8')) // text types decrypt to text
    else expect(back.toString('hex')).toBe(c.in)
  })

  it('takes text and numbers as PHP does', () => {
    expect(decry('P', cry('P', 'hello world'))).toBe('hello world')
    expect(cry('P', 12345)).toBe(cry('P', '12345'))
    expect(decry('S', cry('S', 'x')).toString()).toBe('x')
  })

  it('leaves empty values alone', () => {
    expect(cry('P', '')).toBe('')
    expect(decry('P', '')).toBe('')
  })

  it('returns legacy plaintext as is', () => {
    expect(decry('P', 'abe@example.com')).toBe('abe@example.com')
    expect(decry('S', Buffer.from('plain')).toString()).toBe('plain')
  })

  it('refuses a value flagged with another type', () => {
    expect(() => decry('P', cry('C', 'x'))).toThrow()
    expect(() => decry('P', CRYPT_FLAG + 'Vopaque')).toThrow()
  })

  it('normalizes searchable values like PHP', () => {
    expect(cryEmail('Abe.One@Example.COM')).toBe(cry('P', 'abe.one@example.com'))
    expect(cryPhone('(413) 555-0001')).toBe(cry('P', '+14135550001'))
    expect(cryPhone('12345')).toBeNull()
  })
})

describe('fmtPhone matches PHP u\\fmtPhone(phone, "+n")', () => {
  it.each(fx.phone.map(p => [p.in, p.out]))('%s -> %s', (p, want) => expect(fmtPhone(p as string)).toBe(want))
})

describe('V and R are recognized; node never decrypts them', () => {
  it('recognizes every type and only flagged values', () => {
    for (const t of 'CHPRSV') expect(cryType(CRYPT_FLAG + t + 'body')).toBe(t)
    expect(cryType(Buffer.from(CRYPT_FLAG + 'S\x00\x01'))).toBe('S')
    expect(isCrypted('plain')).toBe(false)
    expect(isCrypted(CRYPT_FLAG + 'X')).toBe(false)
    expect(isCrypted(null)).toBe(false)
  })

  it('throws for R, and for decrypting V', () => {
    expect(() => cry('R' as 'P', 'x')).toThrow('node does not handle crypt type R here')
    expect(() => decry('R' as 'P', CRYPT_FLAG + 'Rx')).toThrow()
    expect(() => decry('V' as 'P', CRYPT_FLAG + 'Vx')).toThrow('node does not handle crypt type V here')
  })
})

describe('cry V matches PHP u\\cry (public key only; the test decrypts with the throwaway private key in the fixture)', () => {
  beforeEach(() => setCryConf(fx.cryHows))

  it.each(fx.v.samples.map(c => [c.in.slice(0, 16), c]))('reads PHP\'s %s...', (_, c) => {
    expect(cryType(hex(c.out))).toBe('V')
    expect(deV(hex(c.out)).toString('hex')).toBe(c.in)
  })

  it.each(fx.v.samples.map(c => [c.in.slice(0, 16), c]))('writes %s... as PHP does', (_, c) => {
    const out = cry('V', hex(c.in))
    expect(deV(out).toString('hex')).toBe(c.in)
    expect(cry('V', hex(c.in))).not.toEqual(out) // random bytes each time, as in PHP
  })

  it('takes text and numbers, leaves empty values alone', () => {
    expect(deV(cry('V', 123456789)).toString()).toBe('123456789')
    expect(cry('V', '')).toEqual(Buffer.alloc(0))
  })

  it('needs a V entry in the config', () => {
    const { V: _, ...rest } = fx.cryHows
    setCryConf(rest)
    expect(() => cry('V', 'x')).toThrow('config.json has no db.encryption.V')
  })
})

describe('cgconf', () => {
  const conf = (enc: object, extra: object = {}) => {
    const p = join(mkdtempSync(join(tmpdir(), 'cgconf-')), 'config.json')
    writeFileSync(p, JSON.stringify({ privk: 'PRIVATE', db: { pass: 'dbpw', encryption: enc }, ...extra }))
    return p
  }

  it('keeps only C, H, P, S and V', () => {
    setCryConf({ ...fx.cryHows, V: ['xor pp', 'vvvvvvvv', 'vvvv'], R: ['rot scram', 'rrrr', 'rrrr'] })
    expect(cryHow('P').hows).toEqual(['scram', 'rot', 'xor', 'aes-256-ctr', 'b64'])
    expect(cryHow('V').hows).toEqual(['xor', 'pp'])
    expect(() => cryHow('R' as 'P').hows).toThrow('config.json has no db.encryption.R')
  })

  it('follows a reference to another of the four, refuses one to V or R', () => {
    setCryConf({ ...fx.cryHows, C: ['xor b64', 'S', 'S'] })
    expect(cryHow('C').pw).toEqual(cryHow('S').pw)
    expect(() => setCryConf({ ...fx.cryHows, C: ['xor b64', 'V', 'V'], V: ['xor pp', 'vv', 'vv'] })).toThrow(/refers to V/)
  })

  it('refuses a malformed entry without showing values', () => {
    expect(() => setCryConf({ ...fx.cryHows, H: ['aes-256-ctr', ''] })).toThrow('db.encryption.H is missing or malformed')
    expect(() => setCryConf({ ...fx.cryHows, S: ['xor', '!!!!', '!!!!'] })).toThrow('db.encryption.S is missing or malformed')
    expect(() => setCryConf({ ...fx.cryHows, P: [fx.cryHows.P[0], fx.cryHows.P[1], 'NONCE'] })).toThrow('node does not handle a NONCE iv')
  })

  it('reads the file at CG_CONFIG_PATH, and says so without the path when it cannot', async () => {
    vi.resetModules()
    envState.CG_CONFIG_PATH = conf(fx.cryHows)
    const c = await import('../../src/lib/server/cgconf')
    expect(c.cryHow('S').hows).toEqual(['rot', 'aes-256-ctr', 'scram', 'camellia-256-ofb', 'xor'])

    vi.resetModules()
    envState.CG_CONFIG_PATH = '/nonexistent/config.json'
    const c2 = await import('../../src/lib/server/cgconf')
    expect(() => c2.cryHow('S')).toThrow(/^cannot read config.json at CG_CONFIG_PATH$/)

    vi.resetModules()
    delete envState.CG_CONFIG_PATH
    const c3 = await import('../../src/lib/server/cgconf')
    expect(() => c3.cryHow('S')).toThrow('CG_CONFIG_PATH is not set')
  })
})
