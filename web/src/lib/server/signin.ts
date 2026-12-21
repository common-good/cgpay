// The website's sign-in, run by node: flood control in Drupal's flood table (shared with PHP's remaining password checks,
// same events and limits as w\flooding), the password (rehashed through PHP when it is of an older kind), the account
// rules from PHP's lookup, the emailed passcode (signin_codes) and trusted browsers (device_trust).
// Callers give the same answer for an unknown account as for a wrong password.

import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import type { Cookies } from '@sveltejs/kit'
import type { RowDataPacket } from 'mysql2'
import { env } from '$env/dynamic/private'
import { pwScore } from '$lib/pw-score'
import pool from './db'
import { insert, remove, update } from './data'
import { phpCookieDomain } from './env'
import { checkPassword, hashPassword, needsRehash } from './password'
import { phpAccount, phpRehash, phpSso } from './php-login'
import { phpSendCode } from './php-reset'
import { setSsoCookies } from './sso-cookies'

export const IP_FAILS = 50, IP_SECS = 3600 // PHP MAX_IP_FAILS, an hour
export const USER_FAILS = 10, USER_SECS = 6 * 3600 // PHP MAX_PW_FAILS, per account and address
export const CODE_SECS = 600, CODE_TRIES = 5
export const PW_MIN_SCORE_ADMIN = 5.42 // PHP PW_MIN_SCORE_ADMIN
export const TRUST_COOKIE = 'cgDevice'
const TRUST_SECS = 365 * 24 * 3600
const IP_EVENT = 'failed_login_attempt_ip', USER_EVENT = 'failed_login_attempt_user'
const DEFAULT_MENU = ['Dashboard', 'History', 'Community', 'Settings']

// A real-looking hash to check against when there is no account (or a company's empty one), so the answer takes as long either way.
const DUMMY_HASH = '$argon2id$v=19$m=19456,t=2,p=1$6lg7j+kZbSmze5eFOk0H+w$gmSoaGhe/5w8R1ed5eTcQftHpwyfYKtUQbht+xk0DqI'

export type Why = 'bad-login' | 'flooding' | 'weak-admin-password' | 'unavailable' | 'bad-handle' | 'bad-code' | 'expired'
type Fail = { ok: false; why: Why }

// What the member sees for each refusal (the same for an unknown account as for a wrong password).
export const REFUSALS: Record<Why, [number, string]> = {
  'bad-login': [401, 'Invalid account ID or password.'],
  flooding: [429, 'Too many failed sign-in attempts. Try again later, or reset your password.'],
  'weak-admin-password': [403, 'Your administrator password is too weak. Please reset it and choose a strong one (for example 10 characters with capitals, lower case, digits and punctuation).'],
  unavailable: [503, 'We could not send your passcode. Please try again in a few minutes.'],
  'bad-handle': [410, 'That passcode no longer works. Please sign in again.'],
  'bad-code': [401, 'That passcode is not right.'],
  expired: [410, 'That passcode has expired. Please sign in again.']
}

export const now = () => Math.floor(Date.now() / 1000)
const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
const fail = (why: Why): Fail => ({ ok: false, why })

// Keyed with the shared secret, as reset codes are, so a leaked row cannot be tried offline.
export function codeHash(uid: number, code: string) {
  const key = env.PHP_SSO_SECRET
  if (!key) throw new Error('PHP_SSO_SECRET is not configured')
  return createHmac('sha256', key).update(`signin:${uid}:${code}`).digest('hex')
}

const userKey = (uid: number, ip: string) => `${uid}-${ip}`

async function floodCount(event: string, identifier: string, secs: number, t: number) {
  const [rows] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM flood WHERE event = ? AND identifier = ? AND timestamp > ?', [event, identifier, t - secs])
  return Number(rows[0]?.n ?? 0)
}

/** Whether the address (and, given a uid, that account from that address) has failed too often lately. */
async function flooding(ip: string, uid: number | null, t: number) {
  if (await floodCount(IP_EVENT, ip, IP_SECS, t) >= IP_FAILS) return true
  return uid !== null && await floodCount(USER_EVENT, userKey(uid, ip), USER_SECS, t) >= USER_FAILS
}

/** Record a failed sign-in: always against the address, and against the account from that address when there is one. */
async function failed(ip: string, uid: number | null, t: number) {
  await insert('flood', { event: IP_EVENT, identifier: ip, timestamp: t, expiration: t + IP_SECS })
  if (uid !== null) await insert('flood', { event: USER_EVENT, identifier: userKey(uid, ip), timestamp: t, expiration: t + USER_SECS })
}

const succeeded = (ip: string, uid: number) => remove('flood', { event: USER_EVENT, identifier: userKey(uid, ip) })

/** Whether this browser (its cgDevice key) is trusted for the account; a trusted one is marked used now. */
async function trusted(uid: number, key: string | undefined, t: number) {
  if (!key) return false
  const [rows] = await pool.query<RowDataPacket[]>('SELECT id FROM device_trust WHERE uid = ? AND deviceHash = ?', [uid, sha(key)])
  if (!rows[0]) return false
  await update('device_trust', { lastUsed: t }, { id: rows[0].id })
  return true
}

/** Make a passcode, store only hashes of it and of a fresh handle, and have PHP email it. Gives back the handle, or null if it was not sent. */
async function startCode(uid: number, t: number) {
  const handle = randomBytes(32).toString('hex'), code = String(randomInt(100_000_000)).padStart(8, '0')
  await insert('signin_codes', { uid, handleHash: sha(handle), codeHash: codeHash(uid, code), expires: t + CODE_SECS, tries: 0, created: t })
  return await phpSendCode(uid, code, 'signin') ? handle : null
}

/**
 * The first step: flood control, the account and its password, the account rules, the rehash. Gives back the uid when
 * that is all, or a handle (mfa) when the account uses the emailed passcode and this browser is not trusted for it.
 * An unknown account, a wrong password and a company all get 'bad-login'.
 */
export async function signin(identifier: string, password: string, ip: string, deviceKey?: string, t = now()): Promise<{ ok: true; uid: number } | { ok: true; mfa: string } | Fail> {
  if (await flooding(ip, null, t)) return fail('flooding')
  const a = await phpAccount(identifier)
  const uid = a?.uid ?? null
  if (uid !== null && await flooding(ip, uid, t)) return fail('flooding')
  let stored = ''
  if (uid !== null) {
    const [rows] = await pool.query<RowDataPacket[]>('SELECT pass FROM upeople WHERE id = ? LIMIT 1', [uid])
    stored = (rows[0]?.pass as string) ?? ''
  }
  const good = await checkPassword(password, stored || DUMMY_HASH) && !!stored && !!a && !a.co // || so an empty hash takes as long as a real one
  if (!good || !a) {
    await failed(ip, uid, t)
    return fail('bad-login')
  }
  await succeeded(ip, a.uid)
  if (a.strong && pwScore(password, a.avoid) < PW_MIN_SCORE_ADMIN) return fail('weak-admin-password')
  if (needsRehash(stored)) await phpRehash(a.uid, stored, await hashPassword(password))
  if (!a.mfa || await trusted(a.uid, deviceKey, t)) return { ok: true, uid: a.uid }
  const handle = await startCode(a.uid, t)
  return handle ? { ok: true, mfa: handle } : fail('unavailable')
}

type CodeRow = RowDataPacket & { id: number; uid: number; codeHash: string; tries: number; expires: number; usedAt: number | null }

/**
 * The second step: the handle from the first and the emailed passcode. 5 tries per handle, each claimed before the
 * comparison so parallel guesses cannot outrun the limit; a wrong passcode also counts as a failed sign-in; a right one
 * is spent at once (each handle signs in once).
 */
export async function confirm(handle: string, code: string, ip: string, t = now()): Promise<{ ok: true; uid: number } | Fail> {
  const [rows] = await pool.query<CodeRow[]>('SELECT id, uid, codeHash, tries, expires, usedAt FROM signin_codes WHERE handleHash = ?', [sha(handle)])
  const r = rows[0]
  if (!r || r.usedAt !== null || r.tries >= CODE_TRIES) return fail('bad-handle')
  if (r.expires <= t) return fail('expired')
  if (await flooding(ip, r.uid, t)) return fail('flooding')
  if ((await update('signin_codes', { tries: r.tries + 1 }, { id: r.id, tries: r.tries })).affectedRows !== 1) return fail('bad-handle')
  if (!same(codeHash(r.uid, code.trim()), r.codeHash)) {
    await failed(ip, r.uid, t)
    return fail('bad-code')
  }
  if ((await update('signin_codes', { usedAt: t }, { id: r.id, usedAt: null })).affectedRows !== 1) return fail('bad-handle')
  await succeeded(ip, r.uid)
  return { ok: true, uid: r.uid }
}

/** Trust this browser for the account from now on: keep its cgDevice key (or give it one) and record its hash. */
export async function trustBrowser(cookies: Cookies, uid: number, t = now()) {
  const key = cookies.get(TRUST_COOKIE) || randomBytes(32).toString('hex')
  cookies.set(TRUST_COOKIE, key, { path: '/', httpOnly: true, secure: true, sameSite: 'lax', domain: phpCookieDomain(), maxAge: TRUST_SECS })
  await insert('device_trust', { uid, deviceHash: sha(key), created: t, lastUsed: t }).catch(e => {
    if ((e as { code?: string })?.code !== 'ER_DUP_ENTRY') throw e // already trusted
  })
}

/** Finish a sign-in: make the PHP session, put its cookies on the browser, and give back the member's name and menu. */
export async function finish(cookies: Cookies, uid: number) {
  const sso = await phpSso(uid)
  if (sso) setSsoCookies(cookies, sso)
  const [rows] = await pool.query<RowDataPacket[]>('SELECT name FROM upeople WHERE id = ? LIMIT 1', [uid])
  return { name: (rows[0]?.name as string) ?? '', menu: sso?.menu ?? DEFAULT_MENU }
}
