// The store app's sign-in tokens (app_tokens), the part node owns: sign-out. PHP still makes the tokens
// and checks them on every other call; only a sha256 of each token is stored.

import { createHash } from 'node:crypto'
import type { RowDataPacket } from 'mysql2'
import pool from './db'
import { update } from './data'

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')
const unixNow = () => Math.floor(Date.now() / 1000)

/**
 * Sign out a token (it stays trusted for MFA), or with everywhere all that member's devices, and end their trust.
 * Gives back how many tokens it signed out, or null if the token is not a live one.
 */
export async function revokeToken(token: string, everywhere = false, now = unixNow()) {
  const [[row]] = await pool.query<(RowDataPacket & { id: number, uid: number })[]>('SELECT id, uid FROM app_tokens WHERE tokenHash = ? AND revoked IS NULL AND expires > ?', [sha256(token), now])
  if (!row) return null
  if (!everywhere) return (await update('app_tokens', { revoked: now }, { id: row.id })).affectedRows
  const { affectedRows } = await update('app_tokens', { revoked: now, trusted: 0 }, { uid: row.uid, revoked: null })
  await update('app_tokens', { trusted: 0 }, { uid: row.uid })
  return affectedRows
}
