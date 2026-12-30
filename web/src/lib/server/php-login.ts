// Server-to-server steps shared by every flow that ends in a signed-in browser (login, password reset):
// identifier -> uid (/cgpay/lookup), uid -> PHP session (/cgpay/sso), and the cookies that carry it.

import { error } from '@sveltejs/kit'
import { env } from '$env/dynamic/private'
import { phpUrl } from '$lib/utils'
import { callPhp, PhpCallError } from './php-client'

// DEBUG_LOGIN=1 in .env enables tracing. Never log the password or shared secret, only presence/length.
export const DEBUG_LOGIN = env.DEBUG_LOGIN === '1'
export function dbg(...args: unknown[]) {
  if (DEBUG_LOGIN) console.log('[login:debug]', ...args)
}

export type SsoResponse = {
  cookieName: string
  sid: string
  ssid: string
  menu: string[]
  boxCookieName?: string
  boxCookieValue?: string
}

export type Account = { uid: number; ok: boolean; co: boolean; admin: boolean; mfa: boolean; strong: boolean; avoid: string[] }

/**
 * Resolve what the member typed (account code, name, email or phone) to the account, with what the sign-in must know
 * about it (PHP /cgpay/lookup): whether it may sign in (ok), is a company, uses the emailed passcode (mfa), and needs an
 * administrator's strong password (strong, with the words it must not lean on). PHP owns the matching, including the
 * encrypted-email path. Null when nothing matches or PHP cannot be reached.
 */
export async function phpAccount(identifier: string): Promise<Account | null> {
  try {
    const r = await callPhp<Account>('/cgpay/lookup', { body: { identifier } })
    if (!r.ok) {
      if (r.status !== 404) console.error(`[login] PHP lookup returned ${r.status}`)
      return null
    }
    return typeof r.data?.uid === 'number' ? { ...r.data, avoid: Array.isArray(r.data.avoid) ? r.data.avoid : [] } : null
  } catch (e) {
    if (!(e instanceof PhpCallError)) throw e
    console.error('[login] PHP lookup failed:', e.message)
    return null
  }
}

/** The uid of the account the member typed, or null (see phpAccount). */
export const phpLookup = async (identifier: string) => (await phpAccount(identifier))?.uid ?? null

/** After a good sign-in with an older kind of hash, have PHP store the new one (node may not write users). Only while `old` is still stored. */
export async function phpRehash(uid: number, old: string, hash: string): Promise<boolean> {
  try {
    const r = await callPhp<{ ok?: unknown }>('/cgpay/rehash', { body: { uid, old, hash } })
    return r.ok && r.data.ok === true
  } catch (e) {
    if (!(e instanceof PhpCallError)) throw e
    console.error('[login] rehash failed:', e.message)
    return false
  }
}

/**
 * Hand off the verified login to the PHP cgmembers site so menu links land
 * pre-authenticated. Returns the session cookie info + the user's menu
 * categories, or null if SSO is not configured (we degrade gracefully - login
 * still succeeds, but PHP links will require a second login).
 * acct: the account the member acts for (the store app's choice), if not their own; tokenId: the store app's token the session comes from (PHP ends the session when the token no longer allows it).
 */
export async function phpSso(uid: number, acct = 0, tokenId = 0): Promise<SsoResponse | null> {
  const secret = env.PHP_SSO_SECRET
  if (!secret) {
    console.warn('[login] PHP_SSO_SECRET not configured - skipping PHP session handoff')
    return null
  }

  let res: Response
  try {
    const url = phpUrl('cgpay/sso')
    dbg('sso request:', { url, body: { uid, acct, tokenId }, tokenLength: secret.length })
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-cg-internal-token': secret
      },
      body: JSON.stringify({ uid, ...(acct && acct !== uid ? { acct } : {}), ...(tokenId ? { tokenId } : {}) })
    })
  } catch (e) {
    console.error('[login] PHP SSO network error:', e)
    throw error(502, 'Unable to complete sign-in - please try again.')
  }

  dbg('sso response status:', res.status)
  if (!res.ok) {
    console.error(`[login] PHP SSO returned ${res.status}`)
    throw error(502, 'Unable to complete sign-in - please try again.')
  }

  const data = await res.json().catch(() => null)
  if (!data || typeof data.cookieName !== 'string' || typeof data.ssid !== 'string') {
    console.error('[login] PHP SSO returned unexpected body:', data)
    throw error(502, 'Unable to complete sign-in - please try again.')
  }
  return data as SsoResponse
}
