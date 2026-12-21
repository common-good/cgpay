// The ssn step: the member types the SSN again (or the birth date, when that is what failed), or corrects the legal name and
// SSN the IRS could not match. Mirrors cgmembers/rcredits/forms/ssn.inc.

import { stepNum } from '../cg-defs'
import { inTx, secureField, setRisk, stepDone, updateAcct, vsecureField, type Acct, type Data } from './acct-data'
import { isCrypted } from './cry'
import { SSN_ERR_INDEX } from './ssn-check'
import { WRONG, checkSoon } from './tin-check'
import { StepError, progress } from './steps'
import { cleanSsn, dobErr, nyMidnight, ssnErr } from '../verifyid-validation'
import { validateFullName } from '../signup-validation'

export type SsnMode = 'irs' | 'ssn' | 'dob'
export type SsnInput = { legalName: string, federalId: string, dob: string }

const irsNoMatch = (d: Data) => WRONG.includes(Number((d.irs as Data | undefined)?.code ?? -1))

async function mode(a: Acct): Promise<SsnMode | null> {
  const d = (await secureField(a.uid, 'ssnData') ?? {}) as Data
  if (irsNoMatch(d)) return 'irs'
  const fid = await vsecureField(a.uid, 'federalId')
  if ((a.steps >> BigInt(stepNum('ssn')) & 1n) && fid != null && String(fid) !== '') return null // no redo once the SSN is verified, as PHP
  return d[SSN_ERR_INDEX] === 'bad birthdate' ? 'dob' : 'ssn'
}

export async function ssnView(a: Acct) {
  const m = await mode(a)
  return m && { mode: m, legalName: String(a.data.legalName ?? '') || a.fullName, progress: progress(a, 'ssn') }
}

const s = (v: unknown) => typeof v === 'string' ? v : ''
export const ssnInput = (b: Record<string, unknown>): SsnInput => ({ legalName: s(b.legalName).trim(), federalId: s(b.federalId), dob: s(b.dob) })

/**
 * Save what the step asked for. Typing the same SSN or birth date again marks it as possibly wrong (ssnOff, dobOff), as PHP does,
 * when node can still read the old one (not V-encrypted yet), but never after the IRS's no-match: that answer may serve only to get
 * a correct SSN (26 USC 3406(f)). A new SSN goes to the IRS's TIN check. Throws StepError for the member.
 */
export async function saveSsn(a: Acct, by: number, input: SsnInput) {
  const m = await mode(a)
  if (!m) throw new StepError('Your SSN has already been verified.')
  const err = m === 'dob' ? dobErr(input.dob) : ssnErr(input.federalId) ?? (m === 'irs' ? validateFullName(input.legalName) : null)
  if (err) throw new StepError(err)
  const [k, v] = m === 'dob' ? ['dob', nyMidnight(input.dob)!] as const : ['federalId', cleanSsn(input.federalId)] as const
  await inTx(async c => {
    const old = await vsecureField(a.uid, k, c)
    if (m !== 'irs' && old != null && !isCrypted(old) && String(old) === String(v)) await setRisk(c, a.uid, k === 'dob' ? 'dobOff' : 'ssnOff', true)
    await updateAcct(a.uid, { [k]: v, ...m === 'irs' ? { legalName: input.legalName } : {} }, by, c)
    await stepDone(a.uid, 'ssn', c)
  })
  if (k === 'federalId') await checkSoon(a.uid, v as string, m === 'irs' ? input.legalName : String(a.data.legalName ?? '') || a.fullName, 'retype')
}
