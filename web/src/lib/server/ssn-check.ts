// What the automatic SSN check (Stripe Identity, stripe-identity.ts) records, as PHP's Acct::ssnCheck recorded its lookup's
// answer. Stripe checks the name, birth date and the SSN's last 4 against its records, and gives back only those 4 digits;
// the whole SSN is the one the member typed on our page. On success: ssnData and the steps verifyid and ssn done; otherwise
// the reason in ssnData[CGerror] for the staff (admin summary), and the member confirms the SSN at the end (the ssn step).
// ssnData.stripe is the member's current check. It holds the last 4 digits only.

import { addStep, inTx, secureField, stepDone, updateAcct, type Acct, type Conn, type Data } from './acct-data'
import { tellAdmin } from './php-tell'
import { nyMidnight } from '../verifyid-validation'
import { WRONG } from './tin-check'

export const SSN_ERR_INDEX = 'CGerror'
export const MAX_TRIES = 3

export type IdSession = {
  id: string, status: string, metadata?: Record<string, string> | null, last_verification_report?: unknown,
  last_error?: { code?: string | null, reason?: string | null } | null,
  verified_outputs?: { first_name?: string | null, last_name?: string | null, id_number?: string | null, dob?: { day?: number | null, month?: number | null, year?: number | null } | null } | null
}
// open: started, nothing submitted yet; mismatch: Stripe verified someone, but not this member (nameErr)
export type Check = { id: string, status: string, at: number, given: string, ssn4?: string, tries: number, report?: string, code?: string, name?: string, dob?: string }
export type Outcome = Check & { error?: string }

const now = () => Math.floor(Date.now() / 1000)
const words = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z' -]/g, ' ').split(/[\s-]+/).filter(Boolean)
const ymd = (d: { day?: number | null, month?: number | null, year?: number | null } | null | undefined) =>
  d?.year && d.month && d.day ? `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}` : ''

// First, middle and last name, as PHP's u\parseName with middles, except that a suffix (", Jr." or " Jr") is dropped
function parseName(name: string) {
  const ws = words(name.replace(/,.*$/, '').replace(/ jr?\.?$/i, ''))
  return { first: ws[0] ?? '', last: ws.at(-1) ?? '', mids: ws.slice(1, -1) }
}

/**
 * Why the person Stripe verified is not this member, if not: as Acct::ssnCheck, the last name must be the last name of the
 * account's name or legal name, and a first name Stripe found (each word longer than one letter) the first or a middle name of either.
 * A last name of several words matches on any of them. Stripe checks only that the name typed in its screen fits the records.
 */
export function nameErr(first: unknown, last: unknown, fullName: string, legalName: string): string | null {
  const ours = [parseName(fullName), parseName(legalName)], lasts = words(last), firsts = words(first).filter(w => w.length > 1)
  if (!ours.some(n => lasts.includes(n.last))) return 'Last name does not match.'
  if (!ours.some(n => [n.first, ...n.mids].some(w => firsts.includes(w)))) return 'First name does not match.'
  return null
}

export function outcome(s: IdSession, cur: Check, fullName: string, legalName: string): Outcome {
  const report = typeof s.last_verification_report === 'string' ? s.last_verification_report : undefined
  const base = { ...cur, at: now(), ...report ? { report } : {} } // never an undefined value: PHP's serialize has none
  if (s.status === 'verified') {
    const o = s.verified_outputs ?? {}, dob = ymd(o.dob), name = [o.first_name, o.last_name].filter(Boolean).join(' ')
    const error = nameErr(o.first_name, o.last_name, fullName, legalName)
      ?? (cur.given && dob && dob !== cur.given ? 'bad birthdate' : null) // PHP's words: its ssn page then asks the birth date again
      ?? (String(o.id_number ?? '').slice(-4) === cur.ssn4 ? null : 'SSN does not match.') // Stripe checks and gives only the last 4
    return { ...base, status: error ? 'mismatch' : 'verified', name, dob, ...error ? { error } : {} }
  }
  if (s.status === 'requires_input' && s.last_error?.code) {
    const tries = report && report !== cur.report ? cur.tries + 1 : cur.tries // one report per attempt; the webhook and the page may both see it
    return { ...base, status: 'failed', tries, code: s.last_error.code, error: s.last_error.reason || s.last_error.code }
  }
  if (s.status === 'canceled') return { ...base, status: 'canceled', error: 'The check was canceled.' }
  return { ...base, status: s.status === 'processing' ? 'processing' : 'open' }
}

/**
 * Record what a Stripe session says, if it is the member's current check (metadata.uid; any other session is ignored)
 * and the check is not over yet. Verified: Stripe's birth date is saved and the steps verifyid and ssn done.
 * Returns the check as recorded, or null for a session that is not the member's.
 */
export async function record(s: IdSession, a: Acct): Promise<Outcome | null> {
  if (Number(s.metadata?.uid) !== a.uid) return null
  return inTx(async c => {
    const d = (await secureField(a.uid, 'ssnData', c) ?? {}) as Data, cur = d.stripe as Check | undefined
    if (cur?.id !== s.id) return null
    if (['verified', 'mismatch', 'canceled'].includes(cur.status)) return { ...cur, error: d[SSN_ERR_INDEX] as string | undefined }
    const o = outcome(s, cur, a.fullName, String(a.data.legalName ?? '') || a.fullName)
    const { error, ...check } = o
    const ssnData: Data = { ...d, stripe: check }
    if (error) ssnData[SSN_ERR_INDEX] = error
    else if (o.status === 'verified') delete ssnData[SSN_ERR_INDEX] // an earlier failure's reason stays until then, for the staff
    if (o.status !== 'verified') {
      await updateAcct(a.uid, { ssnData }, a.uid, c)
      if (o.status === 'mismatch' || o.status === 'canceled') await tellAdmin(`Stripe identity check: ${error}`, 'verifyid', a.uid)
      return o
    }
    await updateAcct(a.uid, { ssnData, dob: nyMidnight(o.dob!)! }, a.uid, c) // the SSN itself is the one the member typed
    await stepDone(a.uid, 'verifyid', c)
    if (!WRONG.includes(Number((d.irs as Data | undefined)?.code ?? -1))) await stepDone(a.uid, 'ssn', c) // the IRS's no-match stands until the member corrects it
    return o
  })
}

export const currentCheck = async (uid: number, c?: Conn) => ((await secureField(uid, 'ssnData', c) ?? {}) as Data).stripe as Check | undefined

// from: just the tries so far for a new session, or the current check when the same session is tried again.
// save: what the member typed (legal name, birth date, SSN), written with the check so they always agree with what it compares.
export const newCheck = (uid: number, id: string, given: { dob: string, ssn4: string }, from: Partial<Check>, save: Data = {}, by = uid) => inTx(async c => {
  const d = (await secureField(uid, 'ssnData', c) ?? {}) as Data
  const stripe: Check = { ...from, id, status: 'open', at: now(), given: given.dob, ssn4: given.ssn4, tries: from.tries ?? 0 }
  await updateAcct(uid, { ...save, ssnData: { ...d, stripe } }, by, c)
})

// As PHP while its lookup had not passed: the ssn step waits at the end until record() sees Stripe verify
export async function pending(uid: number) {
  const next = await stepDone(uid, 'verifyid')
  if (next) await addStep(uid, 'ssn')
  return next
}

// Staff are told because such an account may activate at once (the activation rule), to be reviewed afterward
export async function unchecked(a: Acct, service: boolean) {
  const d = (await secureField(a.uid, 'ssnData') ?? {}) as Data
  const why = String(d[SSN_ERR_INDEX] ?? '') || (service ? 'Typed in without the Stripe check.' : 'No SSN check service.')
  await updateAcct(a.uid, { ssnData: { ...d, [SSN_ERR_INDEX]: why } }, a.uid)
  if (service) await tellAdmin(`SSN not verified (${why}); the member typed it in`, 'verifyid', a.uid)
}
