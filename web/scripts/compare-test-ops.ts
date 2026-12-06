// Run each test op that node took over from PHP's test endpoint both ways on the same starting state, and compare what they leave
// in the database (or return). For a local slot only: it resets the test accounts. Removed with the PHP ops.
// Run from web/: npx tsx --tsconfig tests/tsconfig.json scripts/compare-test-ops.ts
import { reset, keepCopy, forgetCopy, phpQ, OWN, cgConfigPath } from '../tests/support/test-reset'
import { resolve } from 'node:path'
import { checkPassword } from '../src/lib/server/drupal-password'
import { createHash } from 'node:crypto'
import * as ops from '../tests/support/test-ops'
import { uidOf } from '../tests/support/accounts'
import { uidRegion } from '../src/lib/server/acct-ids'
import { decry, cryType, CRYPT_FLAG, PP_TRASH_LEN } from '../src/lib/server/cry'
import { cryHow } from '../src/lib/server/cgconf'
import { unserialize } from '../src/lib/server/phpser'
import { constants, privateDecrypt } from 'node:crypto'
import { readFileSync } from 'node:fs'

process.loadEnvFile('.env')
type Rows = Record<string, unknown>[]
const API = (process.env.TEST_API_URL ?? 'http://localhost/cg/cgmembers/api/').replace(/\/?$/, '/')
const q = phpQ()!
const [A, B, C, D, E] = 'Abe Bea Cit Dee Eli'.split(' ').map(uidOf)
const now = () => Math.floor(Date.now() / 1000)

async function php(op: string, args: Record<string, string> = {}) {
  const res = await fetch(API + 'test', { method: 'POST', body: new URLSearchParams({ version: '40206', op, ...args }) })
  const text = await res.text()
  if (!res.ok || /"ok":0/.test(text)) throw new Error(`PHP ${op}: ${res.status} ${text.slice(0, 200)}`)
  return text ? JSON.parse(text) : null
}
const fresh = async () => { await php('initialize'); await keepCopy(); await reset() }

/** Rows with the given columns left out and every value as a string (PHP gives strings, node numbers), sorted, for comparing. */
const norm = (rs: Rows, skip: string[] = []) => rs.map(r => JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !skip.includes(k)).map(([k, v]) => [k, v === null || v === undefined ? null : String(v)])))).sort().join('\n')
let bad = 0
function same(what: string, a: string, b: string) {
  if (a === b) return console.log('same', what)
  bad++
  console.log(`DIFF ${what}\n php : ${a.slice(0, 800)}\n node: ${b.slice(0, 800)}`)
}

/** Do a change once through PHP and once through node from the same start; compare the rows the dump query gives. */
async function both(what: string, viaPhp: () => Promise<unknown>, viaNode: () => Promise<unknown>, dump: string, skip: string[] = []) {
  await fresh(); await viaPhp(); const a = norm(await q(dump), skip)
  await fresh(); await viaNode(); const b = norm(await q(dump), skip)
  same(what, a, b)
}

const rels = [{ main: D, other: E, permission: 'manage' }, { main: C, other: A, permission: 'buy' }, { main: D, other: A, permission: 'read' }]
await both('relate', () => php('relate', { rows: JSON.stringify(rels) }), () => ops.relate(q, rels), `SELECT * FROM u_relations WHERE main BETWEEN ${A} AND ${A + 8}`, ['created'])

const invs = [{ payer: A, payee: B, amount: 12.5, purpose: 'food' }, { payer: B, payee: C, amount: 3, purpose: 'cash back', status: 'approved' }, { payer: D, payee: A, amount: 7, for: 'stuff', created: now() - 86400 }]
await both('insert tx_requests', () => php('insert', { table: 'tx_requests', keyedValues: JSON.stringify(invs) }), () => ops.insertRequests(q, invs),
  `SELECT * FROM tx_requests WHERE payer BETWEEN ${A} AND ${A + 8}`, ['nvid', 'created'])

// Transactions: Abe ends below zero and back (wentNeg set, then cleared); the dump has the headers, entries and the accounts' balances and data.
const ago = now() - 3 * 86400
const txs = [{ uid1: A, uid2: B, amt: 10000, for1: 'big', for2: 'big', created: ago }, { uid1: B, uid2: A, amt: '5000', purpose: 'cash back', taking: 1 },
  { payer: C, payee: D, amount: 2.5, purpose: 'one,two', agt1: B }, { uid1: C, uid2: B, amt: 1, for: 'dropped', purpose: 'a, b' }, { uid1: D, uid2: E, amt: 3, for2: 'undoes:5', eid: '', goods: 0, created: '' }, { uid1: E, uid2: A, amt: 1 }]
const TXS = `SELECT 'h' AS t, h.* FROM tx_hdrs h WHERE xid IN (SELECT xid FROM tx_entries WHERE uid BETWEEN ${A} AND ${A + 8})`
const ENTRIES = `SELECT 'e' AS t, e.*, (SELECT COUNT(*) FROM tx_entries e2 WHERE e2.id = -e.id) AS paired FROM tx_entries e WHERE uid BETWEEN ${A} AND ${A + 8}`
const USERS = `SELECT 'u' AS t, uid, balance, REGEXP_REPLACE(data, 's:7:"wentNeg";i:[0-9]+', 's:7:"wentNeg";i:N') AS data FROM users WHERE uid BETWEEN ${A} AND ${A + 8}`
for (const [what, sql, skip] of [['txs headers', TXS, ['xid', 'created']], ['txs entries', ENTRIES, ['id', 'xid']], ['txs balances', USERS, []]] as const)
  await both(`insert ${what}`, () => php('insert', { table: 'txs', keyedValues: JSON.stringify(txs) }), () => ops.insertTxs(q, txs), sql, [...skip])
await fresh(); await ops.insertTxs(q, txs.slice(0, 1))
same('txs created given', String((await q(`SELECT created FROM tx_hdrs WHERE xid = (SELECT MAX(xid) FROM tx_entries WHERE uid = ?)`, [A]))[0].created), String(ago))

// Updates. Encrypted values differ each time (random), so they are compared decrypted: S with node's decry, V with PHP's dev key (DEV_VPRIVK_FLNM).
const privk = readFileSync(resolve(cgConfigPath(), '../../cgmembers/rcredits/misc/devkeys/v.privk'), 'utf8')
const isCry = (v: unknown, t: string) => (Buffer.isBuffer(v) ? v.toString('latin1') : String(v ?? '')).startsWith(CRYPT_FLAG + t)
function deV(v: Buffer | string) {
  const b = Buffer.isBuffer(v) ? v : Buffer.from(v, 'latin1')
  const p = privateDecrypt({ key: privk, padding: constants.RSA_PKCS1_PADDING }, b.subarray(3))
  const { pw, iv } = cryHow('V'), mask = Buffer.concat([pw, iv])
  return 'V:' + Buffer.from(p.subarray(0, p.length - PP_TRASH_LEN).map((c, i) => c ^ mask[i % mask.length])).toString()
}
const plain = (v: unknown): unknown => isCry(v, 'V') ? deV(v as Buffer) : isCry(v, 'S') ? JSON.stringify(plainBlob(unserialize(decry('S', v as Buffer)))) : Buffer.isBuffer(v) ? v.toString('latin1') : v
const plainBlob = (o: unknown): unknown => o && typeof o === 'object' && !Buffer.isBuffer(o) ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, plain(v)])) : plain(o)
const ups = [{ uid: A, balance: 300, floor: -4, bankAccount: 'USkk21187028101234567890', ok: '0', paper: '1', task: 'card', stepsLeft: ['agree', 'photo'], snap: 'x' },
  { uid: B, bankAccount: '', roundup: 1, pin: '1234', fullName: 'Bea Too' }, { uid: C, activated: 0, member: 0, steps: 5, flags: 7 }, { uid: D, bankAccount: 'USkk21187028101234567890' }]
const UPD = `SELECT 'u' AS t, uid, balance, floor, flags, steps, risks, activated, fullName, data, secure, vsecure FROM users WHERE uid BETWEEN ${A} AND ${A + 8}`
const CHG = `SELECT 'c' AS t, rid, field, oldValue, newValue, changedBy FROM changes WHERE \`table\`='users' AND rid BETWEEN ${A} AND ${A + 8} ORDER BY id`
for (const [what, sql] of [['users', UPD], ['changes', CHG]]) {
  await fresh(); await php('update', { table: 'users', keyedValues: JSON.stringify(ups) }); const a = norm((await q(sql)).map(r => plainBlob(r) as Record<string, unknown>))
  await fresh(); await ops.update('users', ups); const b = norm((await q(sql)).map(r => plainBlob(r) as Record<string, unknown>))
  same(`update ${what}`, a, b)
}
const toks = [{ uid: A, trusted: 1, label: 'x' }]
await both('update app_tokens', () => php('update', { table: 'app_tokens', keyedValues: JSON.stringify(toks) }), () => ops.update('app_tokens', toks), `SELECT * FROM app_tokens WHERE uid BETWEEN ${A} AND ${A + 8}`)

// Building the accounts: PHP's makeTestAccounts() (through initialize) against node's build from the spec. Times are left out, passwords must verify "k", photos compare by digest.
async function built() {
  const out: Rows = []
  for (const [t, where] of Object.entries(OWN)) for (const r of await q(`SELECT * FROM ${t} WHERE ${where}`)) {
    for (const k of ['created', 'access', 'login', 'activated', 'id']) if (k in r) r[k] = k === 'activated' ? !!Number(r[k]) : null
    if (r.pass) r.pass = checkPassword('k', String(r.pass))
    for (const k of ['email', 'phone']) if (t === 'users' && r[k]) r[k] = decry('P', String(r[k]))
    if (t === 'u_photo') for (const k of ['photo', 'thumb']) if (r[k]) r[k] = createHash('md5').update(cryType(r[k]) === 'H' ? decry('H', r[k] as Buffer) : r[k] as Buffer).digest('hex')
    out.push({ t, ...(plainBlob(r) as Record<string, unknown>) })
  }
  return norm(out)
}
await php('initialize'); const builtPhp = await built()
forgetCopy(); await reset(); const builtNode = await built()
same('build accounts', builtPhp, builtNode)

// signups and clearSignups: a made-up person in the signup range (a copy of Abe) who manages a made-up company (a copy of Cit)
const [P, Co] = [-uidRegion(A) + 1, -uidRegion(A) + 2]
async function makeSignups() {
  for (const [uid, from, name] of [[P, A, 'zzperson'], [Co, C, 'zzcompany']] as const) {
    for (const t of ['users', 'u_company']) await q(`DELETE FROM ${t} WHERE uid = ?`, [uid])
    await q('CREATE TEMPORARY TABLE IF NOT EXISTS t_u LIKE users'); await q('DELETE FROM t_u')
    await q('INSERT INTO t_u SELECT * FROM users WHERE uid = ?', [from])
    await q('UPDATE t_u SET uid = ?, name = ?', [uid, name])
    await q('INSERT INTO users SELECT * FROM t_u')
  }
  await q('INSERT INTO u_company (uid) VALUES (?)', [Co])
  await ops.relate(q, [{ main: Co, other: P, permission: 'manage' }])
}
await fresh(); await ops.clearSignups(q); await makeSignups()
same('signups', norm(await php('signups')), norm(await ops.signups(q)))
await php('clearSignups'); const leftPhp = norm(await q(`SELECT uid FROM users WHERE uid IN (?, ?) UNION SELECT uid FROM u_company WHERE uid = ? UNION SELECT reid FROM u_relations WHERE main = ?`, [P, Co, Co, Co]))
await makeSignups(); await ops.clearSignups(q); const leftNode = norm(await q(`SELECT uid FROM users WHERE uid IN (?, ?) UNION SELECT uid FROM u_company WHERE uid = ? UNION SELECT reid FROM u_relations WHERE main = ?`, [P, Co, Co, Co]))
same('clearSignups', leftPhp, leftNode)

await fresh(); await ops.mfaOn(q, A)
const res = await fetch(process.env.PUBLIC_PHP_BASE_URL!.replace(/\/?$/, '/cgpay/signin'), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CG-Internal-Token': process.env.PHP_SSO_SECRET! }, body: JSON.stringify({ identifier: 'NEWZPA', password: 'k', label: 'compare', deviceKey: 'compare-test-ops', ip: '127.0.0.1' }) })
const { mfa } = await res.json() as { mfa?: string }
if (!mfa) throw new Error('no MFA handle from /cgpay/signin')
same('passcode', String((await php('passcode', { handle: mfa })).nonce), ops.passcode(mfa))

await php('initialize')
console.log(bad ? `${bad} DIFFERENT` : 'ALL SAME')
process.exit(bad ? 1 : 0)
