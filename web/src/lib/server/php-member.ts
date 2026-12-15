import { error, type Cookies } from '@sveltejs/kit'
import { env } from '$env/dynamic/private'
import { callPhp, PhpCallError } from './php-client'

/**
 * Call a PHP endpoint for the signed-in member's account, named by the member's live-site session (PHP reads the account and the agent from it, see appWho).
 * Returns PHP's answer; a refusal comes back as the same HTTP status with what to tell the member (msgs, by PHP's error code), a PHP failure as 502.
 */
export async function callAsMember<T>(cookies: Cookies, path: string, body: Record<string, unknown> = {}, msgs: Record<string, string> = {}): Promise<T> {
  const ssid = cookies.get(env.PHP_SSO_COOKIE_NAME as string)
  if (!ssid) throw error(401, 'Sign in required.')
  try {
    const r = await callPhp<T>(path, { body: { ssid, ...body } })
    if (r.ok) return r.data
    const code = String((r.body as { error?: string } | null)?.error ?? '')
    if (r.status >= 400 && r.status < 500) throw error(r.status, msgs[code] ?? 'That is not possible.')
    console.error(`[php] ${path} returned ${r.status}`)
  } catch (e) {
    if (!(e instanceof PhpCallError)) throw e
    console.error(`[php] ${path}: ${e.kind}: ${e.message}`)
  }
  throw error(502, 'That could not be done just now. Try again later.')
}
