// The contact step and settings page: what the page shows for an account, and saving it. Mirrors
// cgmembers/rcredits/forms/contact.inc and contactFields() in rweb-subs.inc, without the partner notices (dropped).

import type { RowDataPacket } from 'mysql2/promise'
import pool from './db'
import { bitNum, hasBit, hasRisk, stepNum } from '../cg-defs'
import { inTx, parseData, setRisk, stepDone, updateAcct, type Acct } from './acct-data'
import { cryEmail, decry, fmtPhone } from './cry'
import { shortName as baseName } from './acct-ids'
import { checkPassword } from './drupal-password'
import { rateLimit } from './rate-limit'
import { tellAdmin } from './php-tell'
import { StepError, progress } from './steps'
import { validateEmail, validateFullName } from '../signup-validation'
import { MONTH_SECS, PO_ERROR, US_COUNTRY_ID, badZip, cleanZip, normalizeCase, poAddress, tenure } from '../contact-validation'

const CGF_PHONE = '+1 413 628 1723'
const IS_CO = `(flags & (1 << ${bitNum('co')})) <> 0`
const firstTime = (a: Acct) => (a.steps >> BigInt(stepNum('contact')) & 1n) !== 1n // asked how long at this address only then
const one = async (sql: string, args: unknown[]) => (await pool.query<RowDataPacket[]>(sql, args))[0][0]

export type State = { id: number, st: string, name: string }
export async function states(): Promise<State[]> {
  return (await pool.query<RowDataPacket[]>('SELECT id, abbreviation st, name FROM r_states WHERE country_id = ? ORDER BY name', [US_COUNTRY_ID]))[0] as State[]
}

// PHP's u\parseAddr: "street, city, ST zip" into its parts (the state upper case).
export function parseAddr(addr: string): [string, string, string, string] {
  if ((addr.match(/\//g) ?? []).length > 1) addr = addr.replaceAll('/', ',')
  const parts = addr.trim().split(',')
  if (parts.length === 1) return ['', '', '', addr]
  let [st, zip, country] = (parts.pop()!.trim().toUpperCase() + '  ').split(' ')
  if (/^\d+$/.test(st) && !zip && !country) [zip, st] = [st, parts.pop()!.trim()]
  else if (!country && !/^[A-Z][A-Z]$/.test(st)) st = 'ER'
  const city = (parts.pop() ?? '').trim()
  return [parts.join(', '), city, st, zip]
}

const postal = (address: string, city: string, st: string, zip: string) => `${address}, ${city}, ${st} ${zip}`

async function contactRow(uid: number) {
  const r = await one('SELECT fullName, email, phone, zip, state, city, country, secure FROM users WHERE uid = ?', [uid])
  if (!r) throw new StepError('No such account.')
  const p = (v: string | null) => v ? decry('P', v) : ''
  return { fullName: r.fullName ?? '', email: p(r.email), phone: p(r.phone), zip: r.zip ?? '', state: Number(r.state) || 0, city: r.city ?? '', country: Number(r.country) || US_COUNTRY_ID, secure: parseData(r.secure, 'secure') }
}

/** What the contact page shows: the current values (city and state from the ZIP when not yet given), the states, and which questions to ask. */
export async function contactView(a: Acct) {
  const r = await contactRow(a.uid), sts = await states()
  const st = (id: number) => sts.find(s => s.id === id)?.st ?? ''
  if (!r.city && !r.state && r.zip) {
    const z = await one('SELECT primary_city city, state FROM zips WHERE zip = ?', [Number(r.zip.slice(0, 5)) || 0])
    if (z) [r.city, r.state] = [z.city, sts.find(s => s.st === z.state)?.id ?? 0]
  }
  const address = String(r.secure.address ?? ''), postalAddr = String(r.secure.postalAddr ?? '')
  const [address2, city2, st2, zip2] = postalAddr ? parseAddr(postalAddr) : [address, r.city, st(r.state), r.zip]
  const step0 = firstTime(a)
  return {
    values: {
      fullName: r.fullName, email: r.email, phone: r.phone, address, city: r.city, state: r.state, zip: r.zip,
      same: !postalAddr || postalAddr === postal(address, r.city, st(r.state), r.zip),
      address2, city2, state2: sts.find(s => s.st === st2)?.id ?? 0, zip2,
      owns: step0 ? null : !hasRisk(a.risks, 'rents')
    },
    co: hasBit(a.flags, 'co'), step0, states: sts, progress: progress(a, 'contact')
  }
}

export type ContactInput = {
  fullName: string, email: string, pass?: string, phone: string,
  address: string, city: string, state: number, zip: string,
  same: boolean, address2?: string, city2?: string, state2?: number, zip2?: string,
  years?: string, months?: string, owns?: boolean
}

// PHP's r\shortName: the name made from the full name, with a number added until no other account has it.
async function uniqueShortName(fullName: string, uid: number) {
  const base = baseName(fullName)
  for (let i = 1, name = base; ; name = base + ++i) if (!await one('SELECT 1 FROM users WHERE name = ? AND uid <> ?', [name, uid])) return name
}

/**
 * Check and save the contact information, mark the step done, and tell the staff about a name that matches the
 * sanctions list. Throws StepError with the message for the member. by: the signed-in agent; admin: an administrator
 * is acting, who needs no password to change the email address.
 */
export async function saveContact(a: Acct, by: number, admin: boolean, input: ContactInput) {
  const r = await contactRow(a.uid), sts = await states()
  const co = hasBit(a.flags, 'co'), ok = hasBit(a.flags, 'ok'), step0 = firstTime(a)
  const st = (id: number) => sts.find(s => s.id === id)?.st
  const f: Record<string, string | number> = {}

  const fullName = normalizeCase(input.fullName.replace(/[\x00-\x1F\x7F\xA0]/g, '').replace(/ +/g, ' ').trim())
  if (fullName !== r.fullName) {
    const err = validateFullName(fullName)
    if (err) throw new StepError(err)
    if (await one('SELECT 1 FROM ofac WHERE nm LIKE ? AND co = ?', [` ${fullName} `.replaceAll(' ', '%'), co ? 1 : 0])) {
      await tellAdmin(`Changed name flagged as criminal: ${fullName} (previously ${r.fullName})`, 'criminal', a.uid)
      if (!ok) throw new StepError(`There is a problem with your account application. Please contact our support staff at ${CGF_PHONE}.`)
    }
  }
  const zip = cleanZip(input.zip)
  const zipErr = badZip(zip, r.country)
  if (zipErr) throw new StepError(zipErr)

  const email = input.email.trim().toLowerCase(), emailErr = validateEmail(email)
  if (emailErr) throw new StepError('That email address is not valid.')
  if (!co && await one(`SELECT 1 FROM users WHERE email = ? AND uid <> ? AND NOT ${IS_CO}`, [cryEmail(email), a.uid])) throw new StepError('Someone is already using that email address (maybe you!).')
  if (!admin && email !== r.email) await checkPass(by, input.pass ?? '')

  const phone = fmtPhone(input.phone.trim())
  if (!phone || (r.country === US_COUNTRY_ID && phone.length !== 12)) throw new StepError('That is not a proper phone number.')
  if (poAddress(input.address)) throw new StepError(PO_ERROR)
  if (!st(input.state)) throw new StepError('Choose your state.')

  let months: number | null = null
  if (step0) {
    const [t, err] = tenure(input.years ?? '', input.months ?? '')
    if (err) throw new StepError(err)
    months = t! - (a.activated ? (Date.now() / 1000 - a.activated) / MONTH_SECS : 0) // as of joining
  }

  const [address, city] = [normalizeCase(input.address.trim()), normalizeCase(input.city.trim())]
  const postalAddr = normalizeCase(input.same ? postal(address, city, st(input.state)!, zip)
    : postal((input.address2 ?? '').trim(), (input.city2 ?? '').trim(), st(input.state2 ?? 0) ?? '', cleanZip(input.zip2 ?? '')))
  Object.assign(f, { fullName, city, address, postalAddr })
  if (fullName !== r.fullName && a.uid !== 1 && !hasBit(a.flags, 'partner')) f.name = await uniqueShortName(fullName, a.uid)
  Object.assign(f, { email, phone, zip, state: input.state })
  if (months !== null) f.tenure = months
  if (`${address} ${city} ${input.state}` !== `${r.secure.address ?? ''} ${r.city} ${r.state}`) Object.assign(f, { latitude: 0, longitude: 0 }) // the geolocation cron fills them in again

  await inTx(async c => {
    if (typeof input.owns === 'boolean') await setRisk(c, a.uid, 'rents', !input.owns)
    await updateAcct(a.uid, f, by, c)
    await stepDone(a.uid, 'contact', c)
  })
}

async function checkPass(agent: number, pass: string) {
  if (!rateLimit(`contact-pass:${agent}`).ok) throw new StepError('Too many tries. Wait a while, then try again.')
  const r = await one('SELECT pass FROM users WHERE uid = ?', [agent])
  if (!pass) throw new StepError('Type your password to change your email address.')
  if (!r?.pass || !checkPassword(pass, r.pass)) throw new StepError('That password is not right. Try again, or ask for a new password.')
}

/** The contact fields from a request body (missing ones empty; the mailing address is the same unless said otherwise). */
export function contactInput(b: Record<string, unknown>): ContactInput {
  const s = (k: string) => typeof b[k] === 'string' ? b[k] as string : '', n = (k: string) => Number(b[k]) || 0
  return {
    fullName: s('fullName'), email: s('email'), pass: s('pass'), phone: s('phone'),
    address: s('address'), city: s('city'), state: n('state'), zip: s('zip'),
    same: b.same !== false, address2: s('address2'), city2: s('city2'), state2: n('state2'), zip2: s('zip2'),
    years: s('years'), months: s('months'), owns: typeof b.owns === 'boolean' ? b.owns : undefined
  }
}
