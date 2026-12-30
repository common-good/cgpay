import { fail, redirect } from '@sveltejs/kit'
import type { Actions, PageServerLoad } from './$types'
import { currentUser } from '$lib/server/auth'
import { deviceTrust } from '$lib/server/php-trust'
import type { RowDataPacket } from 'mysql2/promise'
import pool from '$lib/server/db'
import { checkPassword } from '$lib/server/password'
import { rateLimit } from '$lib/server/rate-limit'

// This device: the browser's own settings. Trust is the member site's (in its table, by the browser's key); the locks live in the browser (see lib/device.ts).
export const load: PageServerLoad = async ({ parent, cookies }) => {
  const { user } = await parent()
  if (!user) redirect(303, '/login')
  return { trusted: await deviceTrust(cookies, user.agent), several: user.accounts.length > 1 || user.search }
}

export const actions: Actions = {
  trust: async ({ cookies, request }) => {
    const user = await currentUser(cookies)
    if (!user) return fail(401, { err: 'Sign in first.' })
    const on = (await request.formData()).get('on') === '1'
    return { trusted: await deviceTrust(cookies, user.agent, on) }
  },
  // The password that opens a lock (here or on Change account, which posts here).
  unlock: async ({ cookies, request }) => {
    const user = await currentUser(cookies)
    if (!user) return fail(401, { err: 'Sign in first.' })
    if (!rateLimit(`device-pass:${user.agent}`).ok) return fail(429, { err: 'Too many tries. Wait a while, then try again.' })
    const pass = String((await request.formData()).get('pass') ?? '')
    const [[r]] = await pool.query<RowDataPacket[]>('SELECT pass FROM upeople WHERE id = ?', [user.agent])
    if (!pass || !r?.pass || !await checkPassword(pass, r.pass)) return fail(400, { err: 'That password is not right.' })
    return { unlocked: true }
  }
}
