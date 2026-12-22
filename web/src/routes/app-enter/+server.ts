import { error, redirect } from '@sveltejs/kit'
import { env } from '$env/dynamic/public'
import type { RequestHandler } from './$types'
import { redeemCode } from '$lib/server/app-token'
import { phpSso } from '$lib/server/php-login'
import { setSsoCookies } from '$lib/server/sso-cookies'

// The store app opens a live page with a one-time code (from /api/app/enter): trade it for a PHP session, set the cookies, and go to the page.
// The code works once and lives a minute, so a copied link is useless.
export const GET: RequestHandler = async ({ url, cookies }) => {
  const c = url.searchParams.get('c')
  if (!c) throw error(400, 'Missing code.')
  const r = await redeemCode(c)
  if (!r) throw error(401, 'This link has expired. Open it again from the app.')
  const sso = await phpSso(r.uid, r.account, r.tokenId)
  if (!sso) throw error(502, 'Unable to sign you in. Please try again.')
  setSsoCookies(cookies, sso)
  const to = r.to, path = /^[a-z0-9][a-z0-9/_?&=.%-]*$/i.test(to) && to !== 'dashboard' ? to : ''
  const php = path.startsWith('php/') && env.PUBLIC_PHP_BASE_URL ? env.PUBLIC_PHP_BASE_URL.replace(/\/+$/, '') + '/' : '' // php/<path>: a page of the member site (the store app's menu)
  throw redirect(303, php ? php + path.slice(4) : `/${path}`) // a path on this site or the member site only, whatever PHP says
}
