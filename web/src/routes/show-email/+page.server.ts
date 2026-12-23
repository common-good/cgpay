import { error } from '@sveltejs/kit'
import { env } from '$env/dynamic/public'
import type { PageServerLoad } from './$types'
import { keepsEmail } from '$lib/demo'
import { phpEmails } from '$lib/server/php-emails'

// Show email: what test and dev would have sent, for anyone, signed in or not. Other servers have no such page.
export const load: PageServerLoad = async ({ setHeaders }) => {
  if (!keepsEmail(env.PUBLIC_PHP_BASE_URL)) error(404, 'Not Found')
  setHeaders({ 'cache-control': 'no-store', 'x-robots-tag': 'noindex' })
  const emails = await phpEmails().catch(e => { console.error('[show-email]', e); error(502, 'The emails cannot be read right now. Try again later.') })
  if (!emails) error(404, 'Not Found')
  return { emails }
}
