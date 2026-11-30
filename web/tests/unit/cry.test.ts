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

describe('V and R are recognized but never decrypted', () => {
  it('recognizes every type and only flagged values', () => {
    for (const t of 'CHPRSV') expect(cryType(CRYPT_FLAG + t + 'body')).toBe(t)
    expect(cryType(Buffer.from(CRYPT_FLAG + 'S\x00\x01'))).toBe('S')
    expect(isCrypted('plain')).toBe(false)
    expect(isCrypted(CRYPT_FLAG + 'X')).toBe(false)
    expect(isCrypted(null)).toBe(false)
  })

  it('throws for V and R', () => {
    expect(() => cry('V' as 'P', 'x')).toThrow()
    expect(() => decry('R' as 'P', CRYPT_FLAG + 'Rx')).toThrow()
  })
})

describe('cgconf', () => {
  const conf = (enc: object, extra: object = {}) => {
    const p = join(mkdtempSync(join(tmpdir(), 'cgconf-')), 'config.json')
    writeFileSync(p, JSON.stringify({ privk: 'PRIVATE', db: { pass: 'dbpw', encryption: enc }, ...extra }))
    return p
  }

  it('keeps only C, H, P and S', () => {
    setCryConf({ ...fx.cryHows, V: ['xor pp', 'vvvv', 'vvvv'], R: ['rot scram', 'rrrr', 'rrrr'] })
    expect(cryHow('P').hows).toEqual(['rot', 'b64'])
    expect(() => cryHow('V' as 'P').hows).toThrow()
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
    expect(c.cryHow('S').hows).toEqual(['xor'])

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
