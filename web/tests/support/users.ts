import { BITS, RISKS, STEPS, hasBit, hasRisk, stepNum } from '../../src/lib/cg-defs'
import { unserialize } from '../../src/lib/server/phpser'

// The users table in scenarios: the stored record plus columns spelled out, so a table can say what it means.
// Read: every flag bit and risk by its name (1 or 0), step_<name> (1 if that step is done), the data field's task, stepsLeft (names, space-separated), snap, tenure, shareVotes and legalName,
// email, phone, address, postalAddr and yob decrypted, hasFederalId and hasDob (1 or 0), and ssnCheck, ssnError and irsCode (from ssnData).
// Set: flag bits by name (ok, paper, ...), and the data fields task, snap, shareVotes and stepsLeft (names, space-separated); PHP puts them in the right place.
type Rows = Record<string, unknown>[]

export function readable(rows: Rows): Rows {
  return rows.map(r => {
    let data: Record<string, unknown> = {}
    try { if (r.data) data = unserialize(String(r.data)) as Record<string, unknown> } catch { /* leave data columns empty */ }
    const left = data.stepsLeft
    const steps = BigInt(String(r.steps ?? 0))
    return {
      ...r,
      ...Object.fromEntries(BITS.map(k => [k, hasBit(String(r.flags ?? 0), k) ? 1 : 0])),
      ...Object.fromEntries(RISKS.filter(k => !k.startsWith('UNUSED')).map(k => [k, hasRisk(String(r.risks ?? 0), k) ? 1 : 0])),
      ...Object.fromEntries(STEPS.map(k => ['step_' + k, (steps >> BigInt(stepNum(k)) & 1n) === 1n ? 1 : 0])),
      task: data.task ?? '', legalName: data.legalName ?? '', shareVotes: data.shareVotes ?? '', snap: data.snap ?? '', tenure: data.tenure ?? '', stepsLeft: Array.isArray(left) ? left.join(' ') : ''
    }
  })
}

export function writable(rows: Rows): Rows {
  return rows.map(r => 'stepsLeft' in r ? { ...r, stepsLeft: String(r.stepsLeft).split(/\s+/).filter(Boolean) } : r)
}
