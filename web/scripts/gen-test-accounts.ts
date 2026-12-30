// Writes tests/fixtures/accounts/: the standard test accounts and their community as PHP's makeTestAccounts() makes them,
// decrypted, for node to build them without PHP (accountRows() in tests/support/test-accounts.ts). Run it again when makeTestAccounts() changes:
// make the accounts with PHP (the admin page's "make test accounts", or the test endpoint's initialize), then, from web/ in a local slot:
// npx tsx --tsconfig tests/tsconfig.json scripts/gen-test-accounts.ts
// V values are decrypted with PHP's development key (cgmembers misc/devkeys/v.privk). Times become "%now" and a password that is "k" becomes "%k".
import { constants, privateDecrypt } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { phpQ, OWN, cgConfigPath } from '../tests/support/test-reset'
import { resolve } from 'node:path'
import { decry, cryType, CRYPT_FLAG, PP_TRASH_LEN } from '../src/lib/server/cry'
import { cryHow } from '../src/lib/server/cgconf'
import { unserialize, type PhpVal } from '../src/lib/server/phpser'
import { checkPassword } from '../src/lib/server/drupal-password'

process.loadEnvFile('.env')
const q = phpQ()!
const DIR = 'tests/fixtures/accounts'
const privk = readFileSync(resolve(cgConfigPath(), '../../cgmembers/rcredits/misc/devkeys/v.privk'), 'utf8')
const TIMES: Record<string, string[]> = { users: ['created', 'access', 'login', 'activated'], u_relations: ['created'] }

function deV(v: Buffer) {
  const p = privateDecrypt({ key: privk, padding: constants.RSA_PKCS1_PADDING }, v.subarray(CRYPT_FLAG.length + 1))
  const { pw, iv } = cryHow('V'), mask = Buffer.concat([pw, iv])
  return Buffer.from(p.subarray(0, p.length - PP_TRASH_LEN).map((c, i) => c ^ mask[i % mask.length])).toString()
}
const text = (v: PhpVal) => Buffer.isBuffer(v) ? v.toString('latin1') : v
const blob = (v: unknown) => v ? Object.fromEntries(Object.entries(unserialize(decry('S', v as Buffer)) as Record<string, PhpVal>).map(([k, x]) => [k, cryType(x as string) === 'V' ? { V: deV(Buffer.from(text(x) as string, 'latin1')) } : text(x)])) : null

mkdirSync(DIR, { recursive: true })
const spec: Record<string, Record<string, unknown>[]> = {}
for (const [t, where] of Object.entries(OWN)) {
  spec[t] = []
  for (const r of await q(`SELECT * FROM ${t} WHERE ${where} ORDER BY ${t === 'u_relations' ? 'reid' : 'uid'}`)) {
    for (const k of TIMES[t] ?? []) if (Number(r[k])) r[k] = '%now'
    if (t === 'admins') delete r.id
    if (t === 'users') {
      for (const k of ['email', 'phone']) if (r[k]) r[k] = decry('P', String(r[k]))
      if (r.pass) r.pass = checkPassword('k', String(r.pass)) ? '%k' : (() => { throw new Error(`${r.uid}: a password other than k`) })()
      r.secure = blob(r.secure); r.vsecure = blob(r.vsecure)
    }
    if (t === 'u_photo') for (const k of ['photo', 'thumb']) if (r[k]) {
      const b = r[k] as Buffer, plain = cryType(b) === 'H' ? decry('H', b) : b
      writeFileSync(`${DIR}/${r.uid}-${k}.jpg`, plain)
      r[k] = { file: `${r.uid}-${k}.jpg`, H: plain !== b }
    }
    spec[t].push(r)
  }
}
writeFileSync(`${DIR}/accounts.json`, JSON.stringify(spec, null, 1) + '\n')
console.log(Object.entries(spec).map(([t, rs]) => `${t}: ${rs.length}`).join(', '))
process.exit(0)
