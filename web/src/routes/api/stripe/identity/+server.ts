// POST /api/stripe/identity - Stripe's webhook for Identity verification sessions (see stripe-identity.ts). No cookie:
// the Stripe-Signature header, checked against this env's endpoint secret, is the only proof that Stripe sent it.

import { error, text } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { BadSignature, webhook } from '$lib/server/stripe-identity'

export const POST: RequestHandler = async ({ request }) => {
  try {
    await webhook(await request.text(), request.headers.get('stripe-signature'))
  } catch (e) {
    if (e instanceof BadSignature) throw error(400, 'Bad signature.')
    console.error('[api/stripe/identity]', e)
    throw error(500, 'Could not record the event.') // Stripe tries again later
  }
  return text('ok')
}
