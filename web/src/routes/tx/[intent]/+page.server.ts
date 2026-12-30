import { error, redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { callAsMember } from '$lib/server/php-member'
import { isIntent, type TxForm } from '$lib/pay'

// Typing a payment or charge, with the categories to choose from when the account needs one.
// The store app reaches this page through /app-enter (signed in from its token), which opens only paths on this site.
export const load: PageServerLoad = async ({ params, parent, cookies }) => {
  const intent = params.intent
  if (!isIntent(intent)) error(404, 'Not found')
  const { user } = await parent()
  if (!user) redirect(302, '/login')
  const form = await callAsMember<TxForm>(cookies, 'cgpay/tx-form', { intent })
  if (!(intent === 'pay' ? form.mayPay : form.mayCharge)) error(403, `You may not ${intent} for this account.`)
  return { intent, isell: form.isell, nonmemberOk: form.nonmemberOk, earliest: form.earliest ?? null, cats: form.cats ?? [] }
}
