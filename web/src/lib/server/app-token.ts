// The store app's sign-in tokens (app_tokens), the part node owns: sign-out. PHP still makes the tokens
// and checks them on every other call; only a sha256 of each token is stored. The same goes for the one-time codes (app_codes) that open a live page.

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

/**
 * Trade a one-time code for the member, the account they act for and the page to open. The code works once and only before it expires:
 * one UPDATE claims it, so two calls with the same code cannot both win. Null if the code is not good.
 */
export async function redeemCode(code: string, now = unixNow()) {
  const h = sha256(code)
  if (!(await update('app_codes', { usedAt: now }, { codeHash: h, usedAt: null, expires: { gt: now } })).affectedRows) return null
  const [[r]] = await pool.query<(RowDataPacket & { uid: number, account: number, dest: string, tokenId: number | null })[]>('SELECT uid, account, dest, tokenId FROM app_codes WHERE codeHash = ?', [h])
  return r ? { uid: Number(r.uid), account: Number(r.account), to: r.dest, tokenId: Number(r.tokenId ?? 0) } : null
}
