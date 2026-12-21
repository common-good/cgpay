// Whether the member trusts this browser (signing in here skips the emailed passcode), through PHP's /cgpay/trust.
// The browser's key is the member site's cgDevice cookie, on the domain this app shares with it.
import { randomBytes } from 'node:crypto'
import type { Cookies } from '@sveltejs/kit'
import { callPhp } from './php-client'
import { phpCookieDomain } from './env'

const COOKIE = 'cgDevice', YEARS10 = 10 * 365 * 24 * 3600
const isKey = (k?: string): k is string => /^[0-9a-f]{64}$/.test(k ?? '')

/** Whether this browser is trusted for the member, after trusting it (or not) if trust is given. Trusting a browser with no key gives it one. */
export async function deviceTrust(cookies: Cookies, uid: number, trust?: boolean): Promise<boolean> {
  let key = cookies.get(COOKIE)
  if (!isKey(key)) {
    if (!trust) return false
    key = randomBytes(32).toString('hex')
    cookies.set(COOKIE, key, { path: '/', httpOnly: true, secure: true, sameSite: 'lax', domain: phpCookieDomain(), maxAge: YEARS10 })
  }
  const r = await callPhp<{ trusted?: unknown }>('/cgpay/trust', { body: { uid, key, ...(trust === undefined ? {} : { trust: trust ? 1 : 0 }) } })
  if (!r.ok) throw new Error(`PHP refused /cgpay/trust: ${r.status}`)
  return r.data.trusted === true || r.data.trusted === 1
}
