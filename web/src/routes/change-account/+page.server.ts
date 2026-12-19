import { fail, redirect } from '@sveltejs/kit'
import type { Actions, PageServerLoad } from './$types'
import { currentUser } from '$lib/server/auth'
import { phpLookup } from '$lib/server/php-login'
import { phpUrl } from '$lib/utils'

// Change account: the accounts the member may act for (as the member site's account selector lists them), or for an admin a box to type one.
// The member site makes the change (change-account checks the right to it) and then goes on to the dashboard.
const change = (acct: string | number) => phpUrl(`change-account/acct=${acct}`)

export const load: PageServerLoad = async ({ parent }) => {
  const { user } = await parent()
  if (!user) redirect(303, '/login')
  if (user.register) redirect(303, '/') // a cash register acts only for its company
  return { accounts: user.accounts.map(a => ({ ...a, href: change(a.qid) })), current: user.qid, search: user.search }
}

export const actions: Actions = {
  default: async ({ cookies, request }) => {
    const user = await currentUser(cookies)
    if (!user?.search) return fail(403, { who: '', err: 'You cannot type an account.' })
    const who = String((await request.formData()).get('who') ?? '').trim()
    const uid = who ? await phpLookup(who) : null
    if (!uid) return fail(400, { who, err: 'There is no such account.' })
    redirect(303, change(uid))
  }
}
