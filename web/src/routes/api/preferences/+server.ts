// POST /api/preferences - save the signed-in member's preferences (roundup, snap, paper, secret, nosearch, debt, balFirst: booleans)
// and mark the preferences step done. The reply says where PHP carries on (the next step, or the dashboard).

import { error, json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { requireUser } from '$lib/server/auth'
import { PREF_KEYS, PrefsError, savePrefs } from '$lib/server/prefs'

export const POST: RequestHandler = async ({ request, cookies, url }) => {
  if (request.headers.get('origin') !== url.origin) throw error(403, 'Wrong origin.')
  const user = await requireUser(cookies)
  if (!user.manage) throw error(403, 'You cannot change this account\'s settings.')

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw error(400, 'Invalid JSON body')
  const input = Object.fromEntries(PREF_KEYS.filter(k => typeof body[k] === 'boolean').map(k => [k, body[k]]))

  try {
    await savePrefs(user.uid, user.agent, input)
  } catch (e) {
    if (e instanceof PrefsError) throw error(400, e.message)
    console.error('[api/preferences]', e)
    throw error(500, 'Could not save your preferences. Try again.')
  }
  return json({ next: 'settings/step-done/preferences' })
}
