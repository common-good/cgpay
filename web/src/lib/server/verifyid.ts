// The identity step (verifyid): the member's legal name and birth date, and either the SSN or a photo of an ID for the
// staff to check. Mirrors cgmembers/rcredits/forms/verifyid.inc. The ID file is saved S-encrypted where PHP keeps it
// (PHOTOID_DIR/<account ID>), so the admin pages read it as before.

import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { dev } from '$app/environment'
import { env } from '$env/dynamic/private'
import { hasBit, stepNum } from '../cg-defs'
import { cry } from './cry'
import { mainQid } from './acct-ids'
import { stepDone, updateAcct, type Acct } from './acct-data'
import { tellAdmin } from './php-tell'
import { CGF_PHONE, onSanctionsList } from './contact'
import { StepError, progress, stepsLeft } from './steps'
import { cleanSsn, dobErr, nyMidnight, ssnErr } from '../verifyid-validation'
import { validateFullName } from '../signup-validation'

const MAX_FILE = 360_000
const ID_TYPES = ['image/jpeg', 'image/png', 'application/pdf']

/** Where PHP keeps the uploaded IDs: PHOTOID_DIR, or (dev only) the one in the cg checkout beside this repo. */
function idDir() {
  if (env.PHOTOID_DIR) return env.PHOTOID_DIR
  if (dev) return resolve(process.cwd(), '../../cg/cgPhotoTemp/photoids')
  throw new Error('PHOTOID_DIR is not set')
}

/** What the page shows; null once the SSN is verified and the step is not next (PHP sends the member on: no redo). */
export function verifyView(a: Acct) {
  if ((a.steps >> BigInt(stepNum('ssn')) & 1n) && stepsLeft(a)[0] !== 'verifyid') return null
  return { legalName: String(a.data.legalName ?? '') || a.fullName, progress: progress(a, 'verifyid') }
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

/**
 * Check and save the identity step, as formVerifyId_validate and _submit do, and mark it done. With the SSN method it
 * saves the SSN; with the ID method it saves the file and tells the staff to check it. Throws StepError for the member.
 */
export async function saveVerify(a: Acct, by: number, input: VerifyInput) {
  if (hasBit(a.flags, 'co')) throw new StepError('A company account does not have this step.')
  const legalName = input.legalName.replace(/\s+/g, ' ').trim() || a.fullName
  const nameErr = legalName === a.fullName ? null : validateFullName(legalName)
  if (nameErr) throw new StepError(nameErr)
  if (legalName !== a.fullName && await onSanctionsList(legalName, false)) {
    await tellAdmin(`Legal name flagged as criminal: ${legalName}`, 'criminal', a.uid)
    throw new StepError(`There is a problem with your account application. Please contact our support staff at ${CGF_PHONE}.`)
  }
  const err = dobErr(input.dob) ?? (input.method === 'ssn' ? ssnErr(input.federalId) : fileErr(input))
  if (err) throw new StepError(err)

  if (input.method === 'id') {
    const dir = idDir()
    await mkdir(dir, { recursive: true, mode: 0o755 })
    await writeFile(resolve(dir, mainQid(a.uid)), cry('S', input.file))
  }
  const ssn = input.method === 'ssn' ? { federalId: cleanSsn(input.federalId) } : {}
  await updateAcct(a.uid, { legalName, dob: nyMidnight(input.dob)!, ...ssn }, by)
  if (input.method === 'id') await tellAdmin(`ID to verify (${input.idType.trim() || 'ID'}, ${input.fileType}, ${input.file.length} bytes)`, 'verifyid', a.uid)
  await stepDone(a.uid, 'verifyid')
}

function fileErr({ file, fileType }: VerifyInput) {
  if (!file.length) return 'Choose a photo of your ID.'
  if (!ID_TYPES.includes(fileType)) return 'That file is not a photo or a PDF.'
  if (file.length > MAX_FILE) return 'That file is too big. Take the photo again at a smaller size, or email it to us.'
  return null
}
