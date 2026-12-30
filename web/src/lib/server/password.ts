// Password hashes in users.pass: argon2id (what PHP and node make now) or the older Drupal kind ($S$, see drupal-password.ts).
// PHP rehashes an older one at the member's next good sign-in there; node only checks, until the sign-in moves to node.

import { hash, verify } from '@node-rs/argon2'
import { checkPassword as checkDrupal } from './drupal-password'

// The same settings as PHP's PASS_ARGON (cgmembers rcredits/cg.inc): OWASP's minimum for argon2id.
export const ARGON = { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const

/** Return a new argon2id hash of the password. */
export const hashPassword = (password: string) => hash(password, ARGON)

/** Return whether the password matches the stored hash (argon2id or $S$). False for an empty hash (companies) or any other kind. */
export async function checkPassword(password: string, stored: string): Promise<boolean> {
  if (stored.startsWith('$S$')) return checkDrupal(password, stored)
  if (!stored.startsWith('$argon2id$')) return false
  return verify(stored, password).catch(() => false)
}

/** Return whether the stored hash is of an older kind or settings, so it should be made again at the next good sign-in. */
export const needsRehash = (stored: string) => !stored.startsWith(`$argon2id$v=19$m=${ARGON.memoryCost},t=${ARGON.timeCost},p=${ARGON.parallelism}$`)
