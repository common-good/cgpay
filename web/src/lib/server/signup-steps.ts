// The agree and verifyemail steps, for accounts whose signup did not finish them: the Agreement signed later, and the link
// that proves the email address sent again. PHP makes the one-time code and the email; the link itself leads to PHP's page.

import type { RowDataPacket } from 'mysql2'
import pool from './db'
import { stepDone, updateAcct, type Acct } from './acct-data'
import { decry } from './cry'
import { callPhp } from './php-client'
import { rateLimit } from './rate-limit'
import { StepError, progress, stepsLeft } from './steps'
import { hasBit } from '../cg-defs'

const person = async (uid: number) => (await pool.query<RowDataPacket[]>('SELECT fullName, email FROM upeople WHERE id = ?', [uid]))[0][0]

export const agreeView = (a: Acct) => ({ name: a.fullName, co: hasBit(a.flags, 'co'), left: stepsLeft(a).includes('agree'), progress: progress(a, 'agree') })

export async function saveAgree(a: Acct, by: number, b: Record<string, unknown>) {
  if (by !== a.uid && !hasBit(a.flags, 'co')) throw new StepError('Members must sign the Agreement themselves.')
  if (!stepsLeft(a).includes('agree')) throw new StepError('The Agreement is already signed.')
  if (b.agreementAccepted !== true) throw new StepError('You must agree to continue.')
  await updateAcct(a.uid, { signed: Math.floor(Date.now() / 1000), signedBy: (await person(by)).fullName }, by)
  await stepDone(a.uid, 'agree')
}

export async function verifyEmailView(a: Acct) {
  const { email } = await person(a.uid)
  return { email: email ? decry('P', String(email)).toString() : '', left: stepsLeft(a).includes('verifyemail'), progress: progress(a, 'verifyemail') }
}

/** Send the link again, to the address given. The step stays: the link finishes it. */
export async function resendVerify(uid: number, ssid: string | undefined, b: Record<string, unknown>) {
  if (!rateLimit(`verify-email:${uid}`).ok) throw new StepError('Too many tries. Wait a while, then try again.')
  const r = await callPhp<{ email: string }>('/cgpay/verify-email', { body: { ssid, email: typeof b.email === 'string' ? b.email : '' } })
  if (r.ok) return false
  const errs = (r.body as { errors?: Record<string, string> } | null)?.errors
  throw errs ? new StepError(Object.values(errs)[0]) : new Error(`PHP refused: ${r.status}`)
}
