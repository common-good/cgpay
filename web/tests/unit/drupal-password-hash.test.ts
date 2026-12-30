import { describe, it, expect, vi } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { hashPassword, checkPassword } from '../../src/lib/server/drupal-password'

// Each hash is 2^15 SHA-512 rounds (Drupal's cost, which the fixtures need), so a test takes up to 3 s alone: room for a busy machine running test files in parallel
vi.setConfig({ testTimeout: 30_000 })

// Fixtures: hashes made by cgmembers' includes/password.inc (tests/fixtures/php/gen-passhash.php).
type Fixed = { password: string; setting: string; hash: string }
const fx: { fixed: Fixed[]; random: { password: string; hash: string }[] } = JSON.parse(readFileSync(new URL('../fixtures/php/passhash.json', import.meta.url), 'utf8'))

describe('hashPassword against PHP', () => {
  for (const f of fx.fixed) it(`makes PHP's hash for "${f.password.slice(0, 12)}" at ${f.setting}`, () => {
    expect(hashPassword(f.password, f.setting)).toBe(f.hash)
    expect(checkPassword(f.password, f.hash)).toBe(true)
  })

  for (const r of fx.random) it(`checkPassword accepts PHP's random-salt hash for "${r.password}"`, () => {
    expect(checkPassword(r.password, r.hash)).toBe(true)
    expect(checkPassword(r.password + 'x', r.hash)).toBe(false)
  })
})

describe('hashPassword', () => {
  it('makes a verifiable $S$ hash, cost 2^15, 55 chars, new salt each time', () => {
    const a = hashPassword('throwaway-1')
    const b = hashPassword('throwaway-1')
    expect(a).toMatch(/^\$S\$D[./0-9A-Za-z]{8}[./0-9A-Za-z]{43}$/)
    expect(a).toHaveLength(55)
    expect(a).not.toBe(b)
    expect(checkPassword('throwaway-1', a)).toBe(true)
    expect(checkPassword('throwaway-2', a)).toBe(false)
  })
  it('refuses a password over 512 bytes, as PHP does', () => {
    expect(() => hashPassword('x'.repeat(513))).toThrow()
    expect(() => hashPassword('\u00e9'.repeat(257))).toThrow() // 514 bytes
    expect(() => hashPassword('x'.repeat(512), '$S$7abcdefgh')).not.toThrow()
  })
  it('refuses a setting that is not a $S$ setting', () => {
    expect(() => hashPassword('x', '$P$Dabcdefgh')).toThrow()
    expect(() => hashPassword('x', '$S$Dabc')).toThrow()
  })
})

// Needs php and a cgmembers-frame checkout (CG_DIR, default ~/cg); skipped otherwise.
const cg = process.env.CG_DIR || `${homedir()}/cg`
const havePhp = (() => { try { execFileSync('php', ['-v'], { stdio: 'ignore' }); return existsSync(`${cg}/cgmembers/includes/password.inc`) } catch { return false } })()

describe.skipIf(!havePhp)('hashPassword accepted by PHP', () => {
  it("PHP's user_check_password accepts node's random-salt hashes at the default cost", () => {
    const rows = ['k', 'caf\u00e9 \u{1F600}', 'quote"s;and\\back', 'x'.repeat(512)].map(password => ({ password, hash: hashPassword(password) }))
    const bad = [{ password: 'wrong', hash: rows[0].hash }]
    const out = execFileSync('php', [`${__dirname}/../fixtures/php/check-passhash.php`, cg], { input: JSON.stringify([...rows, ...bad]), encoding: 'utf8' })
    expect(JSON.parse(out)).toEqual([true, true, true, true, false])
  })
})
