import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { checkPassword, hashPassword, needsRehash } from '../../src/lib/server/password'

// Made by PHP's r\passHash('a1') (password_hash with PASSWORD_ARGON2ID and PASS_ARGON), so node and PHP agree on the format.
const PHP_ARGON = '$argon2id$v=19$m=19456,t=2,p=1$elNhR1BMbGFxRVdxUnU4TQ$/CnAfRHxtZ2GtV+eQbD7AcsrWB1nWiso8Cb+HlfhkAo'
const drupal: { random: { password: string; hash: string }[] } = JSON.parse(readFileSync(new URL('../fixtures/php/passhash.json', import.meta.url), 'utf8'))

describe('checkPassword', () => {
  it("accepts PHP's argon2id hash and refuses a wrong password", async () => {
    expect(await checkPassword('a1', PHP_ARGON)).toBe(true)
    expect(await checkPassword('a2', PHP_ARGON)).toBe(false)
  })

  it("still accepts PHP's older $S$ hashes", async () => {
    const { password, hash } = drupal.random[0]
    expect(await checkPassword(password, hash)).toBe(true)
    expect(await checkPassword(password + 'x', hash)).toBe(false)
  })

  it('refuses an empty hash (companies) and any other kind', async () => {
    for (const h of ['', '$2y$10$abcdefghijklmnopqrstuv', '$argon2id$garbage', 'k']) expect(await checkPassword('k', h)).toBe(false)
  })
})

describe('hashPassword and needsRehash', () => {
  it('makes an argon2id hash with the shared settings, new salt each time', async () => {
    const [a, b] = [await hashPassword('throwaway-1'), await hashPassword('throwaway-1')]
    expect(a).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/)
    expect(a).not.toBe(b)
    expect(await checkPassword('throwaway-1', a)).toBe(true)
    expect(needsRehash(a)).toBe(false)
    expect(needsRehash(PHP_ARGON)).toBe(false)
  })

  it('wants an older kind or other settings made again', () => {
    expect(needsRehash(drupal.random[0].hash)).toBe(true)
    expect(needsRehash('$argon2id$v=19$m=65536,t=4,p=1$abc$def')).toBe(true)
  })
})
