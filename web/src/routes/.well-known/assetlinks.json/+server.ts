import { error, json } from '@sveltejs/kit'
import { assetLinks } from '$lib/server/app-links'

export const GET = () => { const v = assetLinks(); if (!v) throw error(404, 'Not found'); return json(v) }
