// The grantor-name typeahead on /grants/new. Only sponsored accounts use it; the answer comes straight from the people and grants tables.

import { json, error } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { requireUser } from '$lib/server/auth'
import { autocompletePeople } from '$lib/server/people'

export const GET: RequestHandler = async ({ cookies, url }) => {
  const me = await requireUser(cookies)
  if (!me.sponsored) throw error(403, 'not a sponsored partner')

  const q = (url.searchParams.get('q') ?? '').trim()
  if (q.length < 2) return json({ people: [] })

  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') ?? 20)))

  try {
    return json({ people: await autocompletePeople(me.uid, q, limit) })
  } catch (e) {
    console.error('[people-autocomplete] failed:', e)
    // Autocomplete is a UX enhancement - return empty so the form still works.
    return json({ people: [] })
  }
}
