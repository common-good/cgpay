// Closing an account on the website: PHP's /cgpay/close (for the session's account, or the account an emailed link names) and /cgpay/close-link.

import { env } from '$env/dynamic/private'
import type { Cookies } from '@sveltejs/kit'
import { callPhp, PhpCallError } from './php-client'
import type { CloseInfo } from '$lib/close-account'

export type CloseReply = { ok: true, info: CloseInfo } | { ok: false, error: string }

/**
 * Ask PHP what closing would do (check) or close: with the emailed link's code, else as the signed-in member (password needed to close).
 * error: PHP's code (bad-code, bad-session, bad-password, not-manager, flooding) or unavailable.
 */
export async function phpClose(cookies: Cookies, ip: string, body: { code?: string, check?: boolean, password?: string, choice?: string }): Promise<CloseReply> {
  const ssid = body.code ? undefined : cookies.get(env.PHP_SSO_COOKIE_NAME as string)
  if (!body.code && !ssid) return { ok: false, error: 'bad-session' }
  try {
    const r = await callPhp<CloseInfo>('cgpay/close', { body: { ...body, ...(ssid ? { ssid } : {}), ip } })
    if (r.ok) return { ok: true, info: r.data }
    return { ok: false, error: String((r.body as { error?: string } | null)?.error ?? 'unavailable') }
  } catch (e) {
    if (!(e instanceof PhpCallError)) throw e
    console.error('[close]', e.message)
    return { ok: false, error: 'unavailable' }
  }
}

/** Have PHP email the account a close link. Nothing comes back either way, so nobody learns which accounts exist. */
export async function phpCloseLink(identifier: string, ip: string) {
  try { await callPhp('cgpay/close-link', { body: { identifier, ip } }) } catch (e) { console.error('[close-link]', e instanceof Error ? e.message : e) }
}
