import { fail } from '@sveltejs/kit'
import type { Actions, PageServerLoad } from './$types'
import { rateLimit } from '$lib/server/rate-limit'
import { phpClose, phpCloseLink } from '$lib/server/php-close'
import { isDone, notDone } from '$lib/close-account'

// The public Close my account page (the store listings link it): signed in, the member closes with their password; signed out, they ask for an
// emailed link, which opens this page again (?c=) to close without one. PHP decides what closing does (see $lib/close-account).

const MSGS: Record<string, string> = {
  'bad-password': 'That password is not right.',
  'bad-code': 'That link has expired. Ask for a new one below.',
  'bad-session': 'Sign in again, please.',
  'not-manager': 'Only a manager of the company can close its account.',
  flooding: 'Too many tries. Try again later.',
  unavailable: 'Closing is not available just now. Try again later.'
}

export const load: PageServerLoad = async ({ url, cookies, getClientAddress }) => {
  const code = url.searchParams.get('c') ?? ''
  const r = await phpClose(cookies, getClientAddress(), { code: code || undefined, check: true })
  return r.ok ? { code, info: r.info, err: '' } : { code, info: null, err: r.error === 'bad-session' ? '' : MSGS[r.error] ?? '' }
}

export const actions: Actions = {
  link: async ({ request, getClientAddress }) => {
    const ip = getClientAddress()
    if (!rateLimit(`close-link:${ip}`).ok) return fail(429, { linkErr: MSGS.flooding })
    const identifier = String((await request.formData()).get('identifier') ?? '').trim()
    if (!identifier || identifier.length > 254) return fail(400, { linkErr: 'Type the email address or account ID of the account to close.' })
    phpCloseLink(identifier, ip) // not awaited: sending takes longer than finding no account, so waiting would show which accounts exist
    return { sent: true }
  },
  close: async ({ request, cookies, getClientAddress }) => {
    const f = await request.formData(), s = (k: string) => String(f.get(k) ?? '')
    const r = await phpClose(cookies, getClientAddress(), { code: s('code') || undefined, password: s('password'), choice: s('choice') })
    if (!r.ok) return fail(r.error === 'bad-password' ? 401 : 400, { closeErr: MSGS[r.error] ?? 'Closing did not work just now. Try again later.' })
    return isDone(r.info.outcome) ? { done: r.info } : fail(400, { closeErr: notDone(r.info.outcome) })
  }
}
