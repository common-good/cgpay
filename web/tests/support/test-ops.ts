import { uidOf } from './accounts'
import { uidRegion, mainQid, R_REGION_MAX } from '../../src/lib/server/acct-ids'
import { A_LIST, BITS, RISKS, STEPS, REL_FLAGS, DATA_FLDS, SECURE_FLDS, VSECURE_FLDS, stepNum } from '../../src/lib/cg-defs'
import { cry, decry, CRYPT_FLAG } from '../../src/lib/server/cry'
import { serialize, unserialize, type PhpVal } from '../../src/lib/server/phpser'
import { DEMO_CTTY, EVENT_IDS, setVar, phpTx, firstUnused, cgUid, type Q } from './test-reset'
import { updateAcct } from '../../src/lib/server/acct-data'
import { hashPassword } from '../../src/lib/server/password'

// Test ops done from node instead of PHP's test endpoint (testops() in cgmembers rcredits/forms/api.inc), as PHP does them.
type Rows = Record<string, unknown>[]
const [MIN, MAX] = [uidOf('Abe'), uidOf('Ida')]
const IN = `BETWEEN ${MIN} AND ${MAX}`
const OURS = `BETWEEN ${-uidRegion(MIN)} AND ${MAX}` // the test accounts and the accounts scenarios sign up (the first free uids of their region)
const B_MFA = 13, B_CO = 6 // defs.inc
const CO_FLAGS = 'sellCG,flip,sponsored,ourOwn,,,,,,,,,ccOk,private,atm,,,,,,,,,,,,,,,fast,tip'.split(',') // defs.inc
const PERMISSIONS = 'related read sell refund unused buy manage joint'.split(' ') // B_PERMISSIONS
const TX_STATUSES: Record<string, number> = { canceled: -5, 'no such': -4, delayed: -3, denied: -2, open: -1, approved: 0, paid: 1 } // defs.inc
const REQUEST_FLDS = 'nvid amount flags data payer payee purpose recursId reversesXid status goods created'.split(' ') // what doRequests() keeps
const PERSONS = `uid BETWEEN ${-uidRegion(MIN)} AND ${MIN - 1} AND NOT (flags & ${1 << B_CO}) <> 0` // new personal accounts get the first free uids of the test accounts' region
const SIGNUPS = `uid IN (SELECT uid FROM users WHERE ${PERSONS}) OR uid IN (SELECT main FROM u_relations WHERE other IN (SELECT uid FROM users WHERE ${PERSONS}) OR (other ${IN} AND main NOT ${IN}))` // and the companies they (or the test accounts) opened
const WHERES: Record<string, string> = {
  txs: `uid1 ${IN} AND uid2 ${IN} ORDER BY xid`, grants: `uid ${IN} ORDER BY id`, tx_requests: `payer ${OURS} AND (payee ${OURS} OR payee = :CG) ORDER BY nvid`, // :CG is Common Good's account (gifts)
  app_tokens: `uid ${IN} ORDER BY id`, app_migrations: `uid ${IN} ORDER BY id`, users: `uid ${IN} ORDER BY uid`, txs2: `payee ${IN} ORDER BY txid`, tx_disputes: `uid ${IN} ORDER BY id`,
  changes: `\`table\`='users' AND rid ${IN} ORDER BY id`,
  u_company: `uid ${OURS} ORDER BY uid`, u_relations: `(main ${OURS} OR other ${OURS}) ORDER BY reid`, u_photo: `uid ${OURS} ORDER BY uid`,
  tx_timed: `(\`from\` ${OURS} OR \`to\` ${OURS}) ORDER BY id`, r_honors: `uid ${OURS} ORDER BY id`,
  signin_codes: `uid ${IN} ORDER BY id`, device_trust: `uid ${IN} ORDER BY id`, tin_checks: `uid ${IN} ORDER BY uid`, r_invites: `inviter ${IN} ORDER BY id`, r_user_industries: `uid ${IN} ORDER BY uid, iid`,
  r_proxies: `person ${IN} ORDER BY person, priority`,
  r_events: `id >= ${EVENT_IDS[0]} ORDER BY id`, r_questions: `event >= ${EVENT_IDS[0]} ORDER BY id`, r_options: `question IN (SELECT id FROM r_questions WHERE event >= ${EVENT_IDS[0]}) ORDER BY question, displayOrder, id`,
  r_ballots: `question IN (SELECT id FROM r_questions WHERE event >= ${EVENT_IDS[0]}) ORDER BY question, voter`
}
const FIELDS: Record<string, string> = { // not the encrypted columns: they are not JSON-safe
  txs2: 'txid,amount,payee,created,completed,deposit,channel,xid', users: 'uid,name,fullName,flags,steps,data,activated,tickle,floor,balance,minimum,saveWeekly,backing,backingDate,backingNext,crumbs,signed,signedBy,jid,city,state,zip,latitude,longitude,risks,email,phone,secure,vsecure', // decrypted below
  u_relations: 'main,other,permission,otherNum,flags', u_photo: "uid, (photo IS NOT NULL AND photo<>'') AS hasPhoto, (thumb IS NOT NULL AND thumb<>'') AS hasThumb",
  tx_timed: 'action,`from`,`to`,amount,period,periods,purpose,flags,start,end', r_honors: 'uid,honor,honored', r_invites: 'inviter,invitee,code,invited', tin_checks: 'uid,how,status,tries' // never pair (the SSN)
}

const names = (bits: unknown, list: readonly string[], num = (k: string) => list.indexOf(k)) => list.filter(k => (BigInt(String(bits ?? 0)) >> BigInt(num(k)) & 1n) === 1n)
const just = (o: Record<string, unknown>, ...ks: string[]) => Object.fromEntries(ks.map(k => [k, o[k] ?? '']))
const map = (rs: Rows, f: (r: Record<string, unknown>) => Record<string, unknown>) => rs.map(r => ({ ...r, ...f(r) }))
const inRange = (...uids: unknown[]) => uids.every(u => Number(u) >= -uidRegion(MIN) && Number(u) <= MAX)

const CG_FLDS = ['payer', 'payee', 'from', 'to'] // where the reader says "CG" for Common Good's account

/**
 * The test accounts' records in a table, as PHP's "rows" op gives them (txs calls actorId actorUid), plus relations with their permission
 * and flags by name, and users' email, phone, address, postalAddr and yob decrypted, hasFederalId and hasDob (their values may be V-encrypted),
 * and from ssnData the status of the Stripe check (ssnCheck), the error for the staff (ssnError) and the IRS's TIN Matching answer code (irsCode).
 */
export async function rows(q: Q, table: string): Promise<Rows> {
  if (!WHERES[table]) throw new Error(`test op rows: no table "${table}". Can read: ${Object.keys(WHERES).join(', ')}.`)
  const cg = await cgUid(q)
  const rs = map(await q(`SELECT ${FIELDS[table] ?? '*'} FROM ${table} WHERE ${WHERES[table].replace(':CG', cg)}`), r => Object.fromEntries(CG_FLDS.filter(k => String(r[k]) === cg).map(k => [k, 'CG'])))
  if (table === 'users') return rs.map(({ secure, vsecure, ...r }) => {
    const v = vsecure ? php(decry('S', vsecure as Buffer)) : {}, has = (k: string) => v[k] != null && String(v[k]) !== '' ? 1 : 0
    const sec = secure ? php(decry('S', secure as Buffer)) : {}, ssn = (sec.ssnData ?? {}) as Record<string, { status?: string, code?: number } | string>
    return { ...r, email: r.email ? decry('P', String(r.email)) : '', phone: r.phone ? decry('P', String(r.phone)) : '',
      ...just(sec, 'address', 'postalAddr', 'yob'), hasFederalId: has('federalId'), hasDob: has('dob'),
      ssnCheck: (ssn.stripe as { status?: string } | undefined)?.status ?? '', ssnError: ssn.CGerror ?? '', irsCode: (ssn.irs as { code?: number } | undefined)?.code ?? '' }
  })
  if (table === 'txs') return rs.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k === 'actorId' ? 'actorUid' : k, v])))
  return table === 'u_relations' ? map(rs, r => ({ permission: PERMISSIONS[Number(r.permission)] ?? r.permission, flags: names(r.flags, REL_FLAGS).join(',') })) : rs
}

export async function clearSignups(q: Q) {
  const uids = (await q(`SELECT uid FROM users WHERE ${SIGNUPS}`)).map(r => r.uid)
  if (!uids.length) return
  for (const t of 'sessions r_boxes app_tokens app_codes app_migrations device_trust u_company users'.split(' ')) await q(`DELETE FROM ${t} WHERE uid IN (?)`, [uids])
  await q('DELETE FROM u_relations WHERE main IN (?) OR other IN (?)', [uids, uids])
  await q('DELETE FROM tx_requests WHERE payer IN (?) OR payee IN (?)', [uids, uids])
  await q('DELETE FROM tx_timed WHERE `from` IN (?) OR `to` IN (?)', [uids, uids])
  await q('DELETE FROM r_honors WHERE uid IN (?)', [uids])
}

/** The accounts a scenario made by signing up, and the companies they or the test accounts opened, decoded as PHP's "signups" op gives them. */
export async function signups(q: Q): Promise<Rows> {
  const rs = await q(`SELECT u.*, (SELECT m.fullName FROM u_relations r JOIN users m ON m.uid=r.other WHERE r.main=u.uid AND r.permission >= ? LIMIT 1) AS manager FROM users u WHERE ${SIGNUPS} ORDER BY uid`, [PERMISSIONS.indexOf('manage')])
  return rs.map(r => {
    const data = php(r.data), secure = r.secure ? php(decry('S', r.secure as Buffer)) : {}
    const P = (v: unknown) => v ? decry('P', String(v)) : ''
    return {
      uid: r.uid, qid: mainQid(Number(r.uid)), fullName: r.fullName, zip: r.zip, signed: r.signed, signedBy: r.signedBy, helper: r.helper, source: r.source,
      email: P(r.email), phone: P(r.phone), task: data.task ?? null, flags: names(r.flags, BITS).join(','), risks: names(r.risks, RISKS).join(','),
      steps: names(r.steps, STEPS, stepNum).join(' '), stepsLeft: ((data.stepsLeft ?? []) as string[]).join(' '), code: (secure.oneTimePass as Record<string, unknown>)?.pass ?? '',
      manager: hasCo(r.flags) ? r.manager ?? '' : ''
    }
  })
}
const php = (v: unknown) => { try { return (v ? unserialize(v as string) : {}) as Record<string, unknown> } catch { return {} } }
const hasCo = (flags: unknown) => names(flags, BITS).includes('co')

/** Invitations by test accounts as PHP's invite form makes them: inviter, email, code, and invited (default now). */
export async function insertInvites(q: Q, rs: Rows) {
  for (const r of rs) {
    if (!inRange(r.inviter) || !r.email || !r.code) throw new Error(`test op insert r_invites: bad row ${JSON.stringify(r)}`)
    await q('INSERT INTO r_invites SET ?', [{ inviter: r.inviter, code: r.code, email: cry('P', String(r.email).toLowerCase()), invited: r.invited ?? Math.floor(Date.now() / 1000), zip: r.zip ?? '' }])
  }
}

/** The passcode PHP emailed for a store app sign-in, from the sign-in's MFA handle (PHP's u\cryRay: P-encrypted JSON without its flag). */
export function passcode(handle: string): string {
  return JSON.parse(decry('P', CRYPT_FLAG + handle)).nonce
}

const EVENT_KEYS = { r_events: 'id', r_questions: 'event', r_options: 'question', r_ballots: 'question' }
export type EventTable = keyof typeof EVENT_KEYS

/** Democratic events (default: a vote in the test accounts' community), their questions, options and ballots. Give an event, and a question with options or ballots, an id in EVENT_IDS, so the reset can remove them. */
export async function insertEvents(q: Q, table: EventTable, rs: Rows) {
  for (const r of rs) {
    const id = Number(r[EVENT_KEYS[table]])
    if (!(id >= EVENT_IDS[0] && id <= EVENT_IDS[1])) throw new Error(`test op insert ${table}: ${EVENT_KEYS[table]} has to be from ${EVENT_IDS.join(' to ')}`)
    await q(`INSERT INTO ${table} SET ?`, [table === 'r_events' ? { ctty: DEMO_CTTY, type: 'V', ...r } : r])
  }
}

/** Test accounts' proxies: person, proxy, priority (1 the proxy, 2 the alternate). */
export async function insertProxies(q: Q, rs: Rows) {
  for (const r of rs) {
    if (!inRange(r.person)) throw new Error(`test op insert r_proxies: bad row ${JSON.stringify(r)}`)
    await q('INSERT INTO r_proxies SET ?', [r])
  }
}

/** Relate accounts (test accounts or ones a scenario signed up): each row has main, other and permission by name, as PHP's newRelation() makes them. */
export async function relate(q: Q, rs: Rows) {
  for (const { main, other, permission } of rs) {
    const perm = PERMISSIONS.indexOf(String(permission))
    if (!inRange(main, other) || perm < 0) throw new Error(`test op relate: bad row ${JSON.stringify({ main, other, permission })}`)
    const [{ n }] = await q('SELECT IFNULL(MAX(otherNum), 0) + 1 AS n FROM u_relations WHERE main = ?', [main])
    const start = -uidRegion(Number(main))
    await q('INSERT INTO u_relations SET ?', [{ reid: await firstUnused(q, start), main, other, permission: perm, otherNum: n, created: Math.floor(Date.now() / 1000) }])
  }
}

/** Give test accounts admin permissions as PHP's setAdminBits() does: each row has uid and can (the permissions by name, comma-separated). */
export async function admins(q: Q, rs: Rows) {
  for (const r of rs) {
    const uid = Number(r.uid), ks = String(r.can).split(',').map(k => k.trim()).filter(Boolean)
    if (!(uid >= MIN && uid <= MAX) || ks.some(k => !A_LIST.includes(k))) throw new Error(`test op admins: bad row ${JSON.stringify(r)}`)
    const can = ks.reduce((n, k) => n | 1n << BigInt(A_LIST.indexOf(k)), 0n)
    await q('DELETE FROM admins WHERE uid = ?', [uid])
    await q('INSERT INTO admins SET ?', [{ uid, can: String(can) }])
  }
}

/** Add invoices between test accounts as PHP's doRequests() does: payer, payee, amount, purpose (or for), and optionally status by name, created, goods. */
export async function insertRequests(q: Q, rs: Rows) {
  for (const r of rs) {
    if (![r.payer, r.payee].every(u => Number(u) >= MIN && Number(u) <= MAX) || r.amount === undefined) throw new Error(`test op insert tx_requests: bad row ${JSON.stringify(r)}`)
    const purpose = r.purpose ?? r.for ?? 'this or that', st = r.status
    const row = { status: -1, goods: forCash(String(purpose)) ? 1 : 0, created: Math.floor(Date.now() / 1000), ...r, purpose, ...(st !== undefined && isNaN(Number(st)) ? { status: TX_STATUSES[String(st).toLowerCase()] } : {}) }
    await q('INSERT INTO tx_requests SET ?', [Object.fromEntries(Object.entries(row).filter(([k]) => REQUEST_FLDS.includes(k)))])
  }
}
// goods is an index into PHP's R_WHYS, not a yes/no: FOR_GOODS = 0, FOR_USD = 1.
const forCash = (s: string) => s === '' || /^(|credits|rCredits|USD|automatic transfer|cash|usd)(\W|$)/i.test(s) // PHP's u\forCash: empty or a non-goods word first

const HDR_FLDS = 'xid goods actorId flags actorAgentId channel boxId risk risks recursId reversesXid created'.split(' ') // Tx::TX_FIELDS
const SHARED_FLDS = 'xid entryType rule relType relatedId'.split(' ') // the same in both entries of a pair
const TX_IN = 'uid1 uid2 amt for1 for2 agt1 agt2 cat1 cat2 eid type rel taking'.split(' ')
const TX_APP = 3, E_PRIME = 1 // defs.inc: the channel PHP's test endpoint runs in, and the entry type between two accounts
const no = (v: unknown) => v === undefined || v === null || v === '' || v === '0' || v === 0 || v === false // PHP's falsy (for these values)

/**
 * Add transactions between test accounts as PHP's doTxs() does: uid1 (payer), uid2 (payee), amt, and optionally for1, for2 (or purpose: both, or each before a comma with no space after it),
 * agt1, agt2, created, taking (the payee acted), eid, rel, cat1, cat2, and the header's fields. A header, then the payee's entry and the payer's
 * (its id the payee entry's, negated); the DB's triggers change the balances, and each account's wentNeg date follows its balance as balChange() keeps it.
 */
export async function insertTxs(q: Q, rs: Rows) {
  for (const r0 of rs) {
    const r: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(r0)) if (k !== 'for') r[({ amount: 'amt', payer: 'uid1', payee: 'uid2', purpose: 'for' } as Record<string, string>)[k] ?? k] = v // PHP reads only purpose
    if (![r.uid1, r.uid2].every(u => Number(u) >= MIN && Number(u) <= MAX)) throw new Error(`test op insert txs: bad row ${JSON.stringify(r0)}`)
    if ('for' in r) {
      const f = String(r.for ?? ''), i = f.indexOf(',')
      if (f) [r.for1, r.for2] = i > 0 && f[i + 1] !== ' ' ? [f.slice(0, i), f.slice(i + 1)] : [f, f]
      if (String(r.for2 ?? '').startsWith('undoes:')) r.reversesXid = String(r.for2).slice(7)
      delete r.for
    }
    for (const k of Object.keys(r)) if (no(r[k])) r[k] = 'flags risks goods channel amt id'.split(' ').includes(k) ? 0 : null
    for (const k of ['type', 'risks', 'flags']) if (!no(r[k]) && isNaN(Number(r[k]))) throw new Error(`test op insert txs: give ${k} as a number`)
    const bad = Object.keys(r).filter(k => !TX_IN.includes(k) && !HDR_FLDS.includes(k) && !SHARED_FLDS.includes(k) && k !== 'amount')
    if (bad.length) throw new Error(`test op insert txs: bad fields ${bad.join(',')}`)

    const actorId = no(r.taking) ? r.uid1 : r.uid2
    const info: Record<string, unknown> = { amount: r.amt, created: Math.floor(Date.now() / 1000), flags: 0, for1: 'for1', for2: 'for2', channel: TX_APP, actorId, actorAgentId: actorId, recursId: null, ...r }
    if (!no(r.rel)) info.relatedId = r.rel
    if (no(info.goods)) info.goods = String(info.for2 ?? '').includes('cash') ? 1 : 0 // FOR_USD : FOR_GOODS
    info.entryType = no(r.type) ? E_PRIME : r.type
    info.risks = no(r.risks) ? 0 : r.risks
    const hdr = Object.fromEntries(HDR_FLDS.map(k => [k, info[k] ?? ('xid flags risks channel boxId'.split(' ').includes(k) ? 0 : null)]))
    hdr.created ??= Math.floor(Date.now() / 1000) // Tx's constructor
    const { insertId: xid } = await q('INSERT INTO tx_hdrs SET ?', [no(hdr.xid) ? { ...hdr, xid: undefined } : hdr])
    const shared = { ...Object.fromEntries(SHARED_FLDS.map(k => [k, info[k] ?? null])), xid: no(hdr.xid) ? xid : hdr.xid }
    let id = no(r.eid) ? null : Number(r.eid)
    for (const [sign, uid, agt, description, cat] of [[1, r.uid2, r.agt2, info.for2, r.cat2], [-1, r.uid1, r.agt1, info.for1, r.cat1]] as const) {
      const amount = sign * Number(r.amt)
      const res = await q('INSERT INTO tx_entries SET ?', [{ ...shared, id: sign < 0 ? -id! : id, amount, uid, agentUid: no(agt) ? uid : agt, description, cat: cat ?? null }])
      id ??= res.insertId
      await balChange(q, Number(uid), amount)
    }
  }
}

// PHP's balChange(): note when an account's balance goes below zero (data.wentNeg) and forget it when back at zero or more.
async function balChange(q: Q, uid: number, amount: number) {
  const [{ balance, data, jid }] = await q('SELECT balance, data, jid FROM users WHERE uid = ?', [uid])
  if (Number(jid)) throw new Error('test op insert txs: joint accounts are not done in node')
  const bal = Number(balance), d = php(data) as Record<string, PhpVal>
  let v: number | string
  if (bal - amount >= 0 && no(d.wentNeg)) { if (bal >= 0) return; v = Math.floor(Date.now() / 1000) } else if (bal >= 0) v = ''; else return
  const { wentNeg: _, ...rest } = d
  await q('UPDATE users SET data = ? WHERE uid = ?', [serialize({ wentNeg: v, ...rest }), uid]) // PHP puts an updated data field first
}

/**
 * Change test accounts' users, app_tokens or u_company rows (by uid) as PHP's "update" op does: flag bits by name (a company's coFlags too) and the fields kept in data,
 * secure and vsecure go through the account writer (acct-data's updateAcct, node's port of Acct::update1: encryption, hasBank, the change log);
 * the other columns are set directly, after those.
 */
export async function update(table: string, rs: Rows) {
  if (!['users', 'app_tokens', 'u_company'].includes(table)) throw new Error(`test op update: no table "${table}"`)
  for (let r of rs) {
    if (table === 'users' && 'ssnError' in r) { const { ssnError, ...more } = r; r = { ...more, ssnData: ssnError ? { CGerror: String(ssnError) } : '' } }
    if (table === 'users' && 'argonPass' in r) { const { argonPass, ...more } = r; r = { ...more, pass: argonPass ? await hashPassword(String(argonPass)) : '' } }
    if (table === 'u_company' && typeof r.coFlags === 'string') r = { ...r, coFlags: r.coFlags.split(',').filter(Boolean).reduce((n, k) => n | 1 << CO_FLAGS.indexOf(k.trim()), 0) }
    const uid = Number(r.uid)
    if (!(uid >= MIN && uid <= MAX)) throw new Error(`test op update: ${r.uid} is not a test account`)
    const special = Object.entries(r).filter(([k]) => SPECIAL.includes(k)).map(([k, v]) => [k, BITS.includes(k) ? !no(v) : v] as const)
    const rest = Object.entries(r).filter(([k]) => !SPECIAL.includes(k) && k !== 'uid')
    await phpTx(async c => {
      if (special.length) await updateAcct(uid, Object.fromEntries(special) as Record<string, PhpVal>, 0, c)
      if (rest.length) await c.query(`UPDATE ${table} SET ? WHERE uid = ?`, [Object.fromEntries(rest), uid])
    })
  }
}
const SPECIAL = [...SECURE_FLDS, ...VSECURE_FLDS, ...DATA_FLDS, ...BITS]

export async function mfaOn(q: Q, uid: number) {
  if (!(uid >= MIN && uid <= MAX)) throw new Error(`test op mfaOn: ${uid} is not a test account`)
  await q('UPDATE users SET flags = flags | ? WHERE uid = ?', [1 << B_MFA, uid])
}

export async function noPhoto(q: Q, uid: number) {
  if (!(uid >= MIN && uid <= MAX)) throw new Error(`test op noPhoto: ${uid} is not a test account`)
  await q('DELETE FROM u_photo WHERE uid = ?', [uid])
}

export const demo = (q: Q, on: boolean) => setVar(q, 'testDemo', on ? 1 : 0)
