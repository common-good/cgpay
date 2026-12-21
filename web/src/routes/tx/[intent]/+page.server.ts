import { error, redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { phpUrl } from '$lib/utils'
import { callAsMember } from '$lib/server/php-member'
import { isIntent, phpOnly, type TxForm } from '$lib/pay'

// Typing a payment or charge. An account whose payments need a category gets the member site's page, which has that.
// The store app reaches this page through /app-enter (signed in from its token), which opens only paths on this site.
export const load: PageServerLoad = async ({ params, parent, cookies }) => {
  const intent = params.intent
  if (!isIntent(intent)) error(404, 'Not found')
  const { user } = await parent()
  if (!user) redirect(302, '/login')
  const form = await callAsMember<TxForm>(cookies, 'cgpay/tx-form')
  if (phpOnly(form, intent)) redirect(303, phpUrl(`tx/${intent}`))
  if (!(intent === 'pay' ? form.mayPay : form.mayCharge)) error(403, `You may not ${intent} for this account.`)
  return { intent, isell: form.isell, nonmemberOk: form.nonmemberOk }
}
