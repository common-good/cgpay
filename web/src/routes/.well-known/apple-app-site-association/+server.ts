import { error, json } from '@sveltejs/kit'
import { appleLinks } from '$lib/server/app-links'

export const GET = () => { const v = appleLinks(); if (!v) throw error(404, 'Not found'); return json(v) }
