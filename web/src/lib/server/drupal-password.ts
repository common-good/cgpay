// Port of Drupal 7's user_check_password / _password_crypt from cgmembers/includes/password.inc.
// Handles only the $S$ (sha512 phpass) prefix — that's what every Common Good account uses.
// Company accounts have an empty pass column and can't be signed in with any password.
// The upstream Drupal port also handles $P$, $H$, and U$ prefixes; those aren't in use here
// so we don't carry the code (per William, 2026-07-06).

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

const ITOA64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

// Custom base64 used by phpass — alphabet above, encoded in 6-bit chunks little-endian.
// Direct port of _password_base64_encode().
function passwordBase64Encode(input: Buffer, count: number): string {
  let output = ''
  let i = 0
  do {
    let value = input[i++]
    output += ITOA64[value & 0x3f]
    if (i < count) value |= input[i] << 8
    output += ITOA64[(value >> 6) & 0x3f]
    if (i++ >= count) break
    if (i < count) value |= input[i] << 16
    output += ITOA64[(value >> 12) & 0x3f]
    if (i++ >= count) break
    output += ITOA64[(value >> 18) & 0x3f]
  } while (i < count)
  return output
}

function passwordCryptSha512(password: string, setting: string): string | null {
  if (Buffer.byteLength(password, 'utf8') > 512) return null
  if (setting.length < 12) return null
  const settingHead = setting.slice(0, 12)
  if (settingHead[0] !== '$' || settingHead[2] !== '$') return null

  const countLog2 = ITOA64.indexOf(settingHead[3])
  if (countLog2 < 7 || countLog2 > 30) return null
  const salt = settingHead.slice(4, 12)
  if (salt.length !== 8) return null

  const passwordBuf = Buffer.from(password, 'utf8')
  const saltBuf = Buffer.from(salt, 'utf8')

  let hash = createHash('sha512').update(Buffer.concat([saltBuf, passwordBuf])).digest()
  let count = 1 << countLog2
  do {
    hash = createHash('sha512').update(Buffer.concat([hash, passwordBuf])).digest()
  } while (--count)

  const output = settingHead + passwordBase64Encode(hash, hash.length)
  const expected = 12 + Math.ceil((8 * hash.length) / 6)
  if (output.length !== expected) return null
  return output.slice(0, 55) // DRUPAL_HASH_LENGTH
}

const HASH_COUNT_LOG2 = 15 // DRUPAL_HASH_COUNT in cgmembers/includes/password.inc: 2^15 rounds

/** A fresh `$S$` setting: marker, cost, 8 random salt characters (what PHP's _password_generate_salt makes). */
function newSetting(countLog2 = HASH_COUNT_LOG2): string {
  return '$S$' + ITOA64[Math.min(30, Math.max(7, countLog2))] + passwordBase64Encode(randomBytes(6), 6)
}

/**
 * Hash a password as PHP's user_hash_password does, so PHP accepts it (and checkPassword accepts PHP's).
 * `setting` (the first 12 chars of a hash) is for tests; leave it out to get a new random salt.
 */
export function hashPassword(password: string, setting = newSetting()): string {
  const h = setting.startsWith('$S$') ? passwordCryptSha512(password, setting) : null
  if (!h) throw new Error('hashPassword: password or setting not acceptable')
  return h
}

/**
 * Verify a plaintext password against a stored `$S$` hash from upeople.pass.
 * Returns false for empty hashes (company accounts) and anything not `$S$`.
 */
export function checkPassword(password: string, storedHash: string): boolean {
  if (!storedHash.startsWith('$S$')) return false
  const computed = passwordCryptSha512(password, storedHash)
  if (computed === null) return false
  const [c, h] = [Buffer.from(computed), Buffer.from(storedHash)]
  return c.length === h.length && timingSafeEqual(c, h)
}
