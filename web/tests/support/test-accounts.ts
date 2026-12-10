import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cry } from '../../src/lib/server/cry'
import { serializeBytes, type PhpVal } from '../../src/lib/server/phpser'
import { hashPassword } from '../../src/lib/server/drupal-password'

// The standard test accounts built in node: the rows PHP's makeTestAccounts() makes (users, u_photo, u_company, admins, u_relations),
// from tests/fixtures/accounts (written by scripts/gen-test-accounts.ts), encrypted with this setup's keys. "%now" is the time, "%k" the password k.
type Rows = Record<string, unknown>[]
const DIR = resolve(import.meta.dirname, '../fixtures/accounts')

export function accountRows(): Record<string, Rows> {
  const spec = JSON.parse(readFileSync(`${DIR}/accounts.json`, 'utf8')) as Record<string, Rows>
  const now = Math.floor(Date.now() / 1000)
  const blob = (o: unknown) => o ? cry('S', serializeBytes(Object.fromEntries(Object.entries(o as Record<string, unknown>)
    .map(([k, v]) => [k, v && typeof v === 'object' ? cry('V', (v as { V: string }).V) : v])) as Record<string, PhpVal>)) : null
  const file = (f: unknown) => { const { file, H } = f as { file: string, H: boolean }, b = readFileSync(`${DIR}/${file}`); return H ? Buffer.from(cry('H', b), 'latin1') : b }
  return Object.fromEntries(Object.entries(spec).map(([t, rs]) => [t, rs.map(r => {
    const row: Record<string, unknown> = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v === '%now' ? now : v]))
    if (t === 'users') Object.assign(row, {
      email: row.email && cry('P', String(row.email)), phone: row.phone && cry('P', String(row.phone)), pass: row.pass === '%k' ? hashPassword('k') : row.pass,
      secure: blob(row.secure), vsecure: blob(row.vsecure)
    })
    if (t === 'u_photo') Object.assign(row, { photo: row.photo && file(row.photo), thumb: row.thumb && file(row.thumb) })
    return row
  })]))
}
