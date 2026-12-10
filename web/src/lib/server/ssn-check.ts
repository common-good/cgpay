// The automatic SSN check after the identity step. ssnLookup is the one function to replace with a vendor's client:
// PHP's vendor (u\ssnLookup) is gone and no successor is chosen yet, so for now it answers that there is no service.
// checkSsn records the answer as PHP's Acct::ssnCheck does: an error in ssnData (SSN_ERR_INDEX) for the staff to see,
// or on success the verifyid and ssn steps done (and the dobOff risk when the records have no birth date to compare).

import { inTx, setRisk, stepDone, updateAcct, type Acct } from './acct-data'

export const SSN_ERR_INDEX = 'CGerror'
export type SsnFacts = { ssn: string, legalName: string, fullName: string, dob: number }
export type SsnAnswer = { ok: true, dobUnknown?: boolean, data?: Record<string, string> } | { ok: false, error: string }

export const ssnLookup = async (_facts: SsnFacts): Promise<SsnAnswer> => ({ ok: false, error: 'No SSN check service.' })

/** Check the SSN the member just gave and record the answer. Never throws: the member's step is saved either way. */
export async function checkSsn(a: Acct, facts: SsnFacts, by: number, lookup = ssnLookup) {
  try {
    const r = await lookup(facts)
    if (!r.ok) return void await updateAcct(a.uid, { ssnData: { [SSN_ERR_INDEX]: r.error } }, by)
    await inTx(async c => {
      await updateAcct(a.uid, { ssnData: { ...r.data, ...r.dobUnknown ? { [SSN_ERR_INDEX]: 'Cannot verify birthdate' } : {} } }, by, c)
      if (r.dobUnknown) await setRisk(c, a.uid, 'dobOff', true)
      await stepDone(a.uid, 'verifyid', c)
      await stepDone(a.uid, 'ssn', c)
    })
  } catch (e) {
    console.error('[ssn-check]', e)
  }
}
