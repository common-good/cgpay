// POST /api/step/<step> - save a setup step of the signed-in account (the body holds that step's fields) and mark it done.
// next is where to go then (see goOn), or null to stay on the page (a saver returns false for that).

import { error, json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { env } from '$env/dynamic/private'
import { requireUser } from '$lib/server/auth'
import { PREF_KEYS, savePrefs } from '$lib/server/prefs'
import { contactInput, saveContact } from '$lib/server/contact'
import { fundInput, saveFund } from '$lib/server/fund'
import { giftInput, saveGift } from '$lib/server/gift'
import { photoInput, savePhoto } from '$lib/server/photo'
import { saveVerify, verifyInput } from '$lib/server/verifyid'
import { saveSsn, ssnInput } from '$lib/server/ssn-step'
import { companyInput, saveCompany } from '$lib/server/company-step'
import { saveProxies } from '$lib/server/proxies'
import { saveBacking, saveCrumbs } from '$lib/server/share-steps'
import { resendVerify, saveAgree } from '$lib/server/signup-steps'
import { getAcct } from '$lib/server/acct-data'
import type { WhoamiUser } from '$lib/server/php-whoami'
import { StepError } from '$lib/server/steps'
import { goOn } from '$lib/server/go-on'

type Body = Record<string, unknown>
const bools = (b: Body, ks: readonly string[]) => Object.fromEntries(ks.filter(k => typeof b[k] === 'boolean').map(k => [k, b[k] as boolean]))

async function acct(uid: number) {
  const a = await getAcct(uid)
  if (!a) throw new StepError('No such account.')
  return a
}

// A saver returns false to stay on the page, or a message for the dashboard when the member is not in setup
const SAVE: Record<string, (u: WhoamiUser, b: Body, ssid?: string) => Promise<void | boolean | string>> = {
  agree: async (u, b) => saveAgree(await acct(u.uid), u.agent, b),
  backing: async (u, b) => saveBacking(await acct(u.uid), u.agent, b),
  contact: async (u, b) => saveContact(await acct(u.uid), u.agent, u.admin, contactInput(b)),
  crumbs: async (u, b) => saveCrumbs(await acct(u.uid), u.agent, b),
  donate: async (u, b) => saveGift(await acct(u.uid), giftInput(b)),
  fund: async (u, b) => saveFund(await acct(u.uid), u.agent, u.sponsored, fundInput(b)),
  photo: async (u, b) => savePhoto(await acct(u.uid), photoInput(b)),
  preferences: (u, b) => savePrefs(u.uid, u.agent, bools(b, PREF_KEYS)),
  proxies: async (u, b) => saveProxies(await acct(u.uid), b),
  ssn: async (u, b) => saveSsn(await acct(u.uid), u.agent, ssnInput(b)),
  company: async (u, b) => saveCompany(await acct(u.uid), companyInput(b)),
  verifyemail: (u, b, ssid) => resendVerify(u.uid, ssid, b),
  verifyid: async (u, b) => saveVerify(await acct(u.uid), u.agent, verifyInput(b))
}

export const POST: RequestHandler = async ({ request, cookies, url, params }) => {
  if (request.headers.get('origin') !== url.origin) throw error(403, 'Wrong origin.')
  const step = params.step
  if (!Object.hasOwn(SAVE, step)) throw error(404, 'No such step.')
  const user = await requireUser(cookies)
  if (!user.manage) throw error(403, 'You cannot change this account\'s settings.')

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw error(400, 'Invalid JSON body')
  let said: string | undefined
  try {
    const r = await SAVE[step](user, body, cookies.get(env.PHP_SSO_COOKIE_NAME as string))
    if (r === false) return json({ next: null })
    if (typeof r === 'string' && r) said = r
  } catch (e) {
    if (e instanceof StepError) throw error(400, e.message)
    console.error(`[api/step/${step}]`, e)
    throw error(500, 'Could not save. Try again.')
  }
  return json({ next: await goOn(user.uid, step, cookies, said) })
}
