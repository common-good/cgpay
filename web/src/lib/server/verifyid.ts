// The identity step (verifyid): the member's legal name and birth date, and either the SSN or a photo of an ID for the
// staff to check. Mirrors cgmembers/rcredits/forms/verifyid.inc. The ID file is saved S-encrypted where PHP keeps it
// (PHOTOID_DIR/<account ID>), so the admin pages read it as before.

import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { env } from '$env/dynamic/private'
import { hasBit, stepNum } from '../cg-defs'
import { cry } from './cry'
import { confPath } from './cgconf'
import { mainQid } from './acct-ids'
import { addStep, stepDone, updateAcct, type Acct } from './acct-data'
import { MAX_TRIES, currentCheck, pending, unchecked } from './ssn-check'
import { NO_TRIES, checkNow, checkOn, startCheck } from './stripe-identity'
import { tellAdmin } from './php-tell'
import { CGF_PHONE, onSanctionsList } from './contact'
import { StepError, progress, stepsLeft } from './steps'
import { cleanSsn, dobErr, nyMidnight, ssnErr } from '../verifyid-validation'
import { validateFullName } from '../signup-validation'

const MAX_FILE = 360_000
const ID_TYPES = ['image/jpeg', 'image/png', 'application/pdf']

const idDir = () => env.PHOTOID_DIR || resolve(dirname(confPath()), '../cgPhotoTemp/photoids') // PHP's PHOTOID_DIR in a checkout: <cg>/config/config.json

export async function verifyView(a: Acct) {
  if ((a.steps >> BigInt(stepNum('ssn')) & 1n) && stepsLeft(a)[0] !== 'verifyid') return null // no redo once the SSN is verified, as PHP
  const cur = checkOn() ? await currentCheck(a.uid) : undefined
  return { legalName: String(a.data.legalName ?? '') || a.fullName, progress: progress(a, 'verifyid'), stripe: checkOn(), tried: !!cur }
}

export type VerifyInput = { method: 'ssn' | 'id', legalName: string, dob: string, federalId: string, idType: string, file: Buffer, fileType: string }
const s = (v: unknown) => typeof v === 'string' ? v : ''
export function verifyInput(b: Record<string, unknown>): VerifyInput {
  const m = /^data:([\w/.+-]+);base64,(.*)$/s.exec(s(b.file))
  return {
    method: b.method === 'id' ? 'id' : 'ssn', legalName: s(b.legalName), dob: s(b.dob), federalId: s(b.federalId), idType: s(b.idType),
    file: m ? Buffer.from(m[2], 'base64') : Buffer.alloc(0), fileType: m?.[1] ?? ''
  }
}

// The legal name and birth date, checked as formVerifyId_validate does. Throws StepError for the member.
async function nameDob(a: Acct, input: VerifyInput) {
  if (hasBit(a.flags, 'co')) throw new StepError('A company account does not have this step.')
  const legalName = input.legalName.replace(/\s+/g, ' ').trim() || a.fullName
  const nameErr = legalName === a.fullName ? null : validateFullName(legalName)
  if (nameErr) throw new StepError(nameErr)
  if (legalName !== a.fullName && await onSanctionsList(legalName, false)) {
    await tellAdmin(`Legal name flagged as criminal: ${legalName}`, 'criminal', a.uid)
    throw new StepError(`There is a problem with your account application. Please contact our support staff at ${CGF_PHONE}.`)
  }
  const err = dobErr(input.dob)
  if (err) throw new StepError(err)
  return legalName
}

/** Save the legal name and birth date, and open Stripe's screen for the SSN check (see startCheck). Throws StepError. */
export async function startVerify(a: Acct, by: number, input: VerifyInput) {
  if (!checkOn()) throw new StepError('Type your social security number below.')
  const legalName = await nameDob(a, input)
  await updateAcct(a.uid, { legalName, dob: nyMidnight(input.dob)! }, by)
  return startCheck({ ...a, data: { ...a.data, legalName } }, input.dob.trim())
}

export type CheckAnswer = { status: string, error?: string, retry?: boolean, done?: boolean }

/**
 * How the member's Stripe check stands, once Stripe's screen has closed. Verified (record() has marked the steps) or still
 * processing (the ssn step then waits at the end, see pending): done, on to the next step. Otherwise what went wrong, if
 * anything, and whether another try is allowed; the member can also type the SSN instead.
 */
export async function checkVerify(a: Acct): Promise<CheckAnswer> {
  const o = await checkNow(a)
  if (!o) return { status: 'none' }
  if (o.status === 'processing') await pending(a.uid)
  if (o.status === 'verified' || o.status === 'processing') return { status: o.status, done: true }
  const tries = o.tries + (o.status === 'mismatch' ? 1 : 0)
  const error = o.status === 'mismatch' ? 'Stripe verified someone, but the name or birth date does not match yours.' : o.error
  return { status: o.status, ...error ? { error: tries >= MAX_TRIES ? `${error} ${NO_TRIES}` : error } : {}, retry: tries < MAX_TRIES }
}

/**
 * Check and save the identity step, as formVerifyId_validate and _submit do, and mark it done. With the SSN method (typed
 * in: Stripe's check is off, or the member chose this after a try) it saves the SSN, adds the ssn step at the end (as PHP
 * does, unless this is the last step) and records it as not checked (ssn-check.ts); with the ID method it saves the file
 * and tells the staff to check it. Throws StepError for the member.
 */
export async function saveVerify(a: Acct, by: number, input: VerifyInput) {
  const legalName = await nameDob(a, input)
  const err = input.method === 'ssn' ? ssnErr(input.federalId) : fileErr(input)
  if (err) throw new StepError(err)
  if (input.method === 'ssn' && checkOn() && !await currentCheck(a.uid)) throw new StepError('Verify with Stripe first, please.')

  if (input.method === 'id') {
    const dir = idDir()
    await mkdir(dir, { recursive: true, mode: 0o755 })
    await writeFile(resolve(dir, mainQid(a.uid)), cry('S', input.file))
  }
  const ssn = cleanSsn(input.federalId), dob = nyMidnight(input.dob)!
  await updateAcct(a.uid, { legalName, dob, ...input.method === 'ssn' ? { federalId: ssn } : {} }, by)
  if (input.method === 'id') await tellAdmin(`ID to verify (${input.idType.trim() || 'ID'}, ${input.fileType}, ${input.file.length} bytes)`, 'verifyid', a.uid)
  const next = await stepDone(a.uid, 'verifyid')
  if (input.method === 'id') return
  if (next) await addStep(a.uid, 'ssn') // as PHP: the member confirms the SSN at the end
  await unchecked(a, checkOn())
}

function fileErr({ file, fileType }: VerifyInput) {
  if (!file.length) return 'Choose a photo of your ID.'
  if (!ID_TYPES.includes(fileType)) return 'That file is not a photo or a PDF.'
  if (file.length > MAX_FILE) return 'That file is too big. Take the photo again at a smaller size, or email it to us.'
  return null
}
