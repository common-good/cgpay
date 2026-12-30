import { describe, it, expect, beforeEach, vi } from 'vitest'

// IRS TIN Matching checks (tin-check.ts) against the fake IRS and an in-memory tin_checks and tin_log: what is sent and when,
// the IRS's rules (never the same pair twice, a cap per SSN and per member), what an answer does, bulk files and the mailbox.
const env: Record<string, string> = { E2E_FAKE_IRS: '1', PHP_SSO_SECRET: 'unit' }
vi.mock('$env/dynamic/private', () => ({ env }))
type Rec = Record<string, unknown>
let checks: Rec[] = [], log: Rec[] = [], secure: Rec = {}
const calls: unknown[][] = []
const match = (r: Rec, w: Rec) => Object.entries(w).every(([k, v]) => r[k] === v)
vi.mock('../../src/lib/server/data', () => ({
  insert: async (t: string, r: Rec) => { const id = log.length + 1; (t === 'tin_log' ? log : checks).push(t === 'tin_log' ? { id, code: null, tinHash: null, uid: null, ...r } : r); return { insertId: id } },
  update: async (t: string, s: Rec, w: Rec) => { for (const r of t === 'tin_log' ? log : checks) if (match(r, w)) Object.assign(r, s) },
  remove: async (_t: string, w: Rec) => { checks = checks.filter(r => !match(r, w)) }
}))
const q = (sql: string, a: unknown[]): Rec[] => {
  const now = Date.now() / 1000
  if (sql.includes("FROM tin_checks WHERE status='wait'")) {
    const due = checks.filter(r => r.status === 'wait' && Number(r.nextAt) <= Number(a[0]) && (sql.includes('uid=?') ? r.uid === a[1] : true))
    return due.sort((x, y) => Number(x.how === 'backfill') - Number(y.how === 'backfill')).slice(0, Number(a.at(-1)))
  }
  if (sql.includes("status='bulk'")) return checks.filter(r => r.uid === a[0] && r.status === 'bulk')
  if (sql.includes('GROUP BY')) return []
  const sent = log.filter(r => r.kind === (sql.includes("kind='sor'") ? 'sor' : 'sent'))
  if (sql.startsWith('SELECT code')) return sent.filter(r => r.hash === a[0] && r.code !== null)
  if (sql.includes("kind='sor'")) return [{ n: sent.filter(r => r.hash === a[0]).length }]
  const k = /`(\w+)`=\?/.exec(sql)?.[1]
  return [{ n: sent.filter(r => (!k || r[k] === a[0]) && Number(r.created) > now - 86400).length }]
}
vi.mock('../../src/lib/server/db', () => ({ default: { query: async (sql: string, a: unknown[] = []) => [q(sql, a)] } }))
vi.mock('../../src/lib/server/cry', () => ({ cry: (_t: string, s: string) => Buffer.from(`S${s}`), decry: (_t: string, b: Buffer) => b.subarray(1) }))
vi.mock('../../src/lib/server/php-tell', () => ({
  tellAdmin: async (m: string) => { calls.push(['staff', m]) },
  tellMember: async (uid: number, index: string) => { calls.push(['member', uid, index]) }
}))
vi.mock('../../src/lib/server/acct-data', () => ({
  inTx: async (f: (c: unknown) => Promise<unknown>) => f({}),
  secureField: async (_uid: number, k: string) => secure[k],
  updateAcct: async (_uid: number, f: Rec) => { if ('ssnData' in f) secure.ssnData = f.ssnData; calls.push(['update', Object.keys(f)]) },
  stepDone: async (uid: number, step: string) => { calls.push(['done', uid, step]) },
  reopenStep: async (uid: number, step: string) => { calls.push(['reopen', uid, step]) }
}))
const { fakeIrs } = await import('../../src/lib/server/irs')
const { bulkFile, bulkResult, checkSoon, daily, irsName, queueCheck } = await import('../../src/lib/server/tin-check')

const UID = 7, SSN = '123456789'
const settle = () => new Promise(r => setTimeout(r, 20))
const irs = () => (secure.ssnData as Rec)?.irs as Rec | undefined

describe('TIN Matching checks', () => {
  beforeEach(() => {
    checks = []; log = []; secure = {}; calls.length = 0
    Object.assign(fakeIrs, { down: false, sent: [], sor: [] })
    env.IRS_DAILY_MAX = '500'
  })

  it('takes the name as the IRS does', () => {
    expect(irsName("  Zoe  O'Malley-Brown & Sons, Jr.  ")).toBe('Zoe OMalley-Brown & Sons Jr')
    expect(irsName('Renee Muller')).toBe('Renee Muller')
    expect(irsName('x'.repeat(50))).toHaveLength(40)
  })

  it('sends at signup at once; a match is recorded and the ssn step done; the log keeps no SSN and the queue forgets it', async () => {
    await checkSoon(UID, SSN, 'Bea Two')
    await settle()
    expect(fakeIrs.sent).toEqual([SSN])
    expect(irs()).toMatchObject({ code: 0, name: 'Bea Two', how: 'signup' })
    expect(calls).toContainEqual(['done', UID, 'ssn'])
    expect(checks).toEqual([])
    expect(JSON.stringify(log)).not.toContain(SSN)
    expect(log[0]).toMatchObject({ kind: 'sent', uid: UID, code: 0 })
  })

  it('on a no-match: the staff told, the member asked to correct it, the ssn step reopened, and nothing else', async () => {
    await checkSoon(UID, '123450003', 'Bea Two')
    await settle()
    expect(irs()).toMatchObject({ code: 3 })
    expect(calls.filter(c => c[0] !== 'update')).toEqual([
      ['reopen', UID, 'ssn'], ['staff', 'IRS TIN Matching: name and SSN do not match (code 3); the member is asked to correct it'], ['member', UID, 'tin mismatch']
    ])
  })

  it('never sends the same name and SSN twice; the earlier answer is recorded again', async () => {
    await checkSoon(UID, SSN, 'Bea Two'); await settle()
    await checkSoon(UID, SSN, 'BEA  TWO'); await settle()
    expect(fakeIrs.sent).toEqual([SSN])
    expect(checks).toEqual([])
    expect(irs()).toMatchObject({ code: 0 })
  })

  it('sends one SSN, or for one member, at most twice a day; the rest waits a day', async () => {
    for (const name of ['Bea Two', 'Beatrice Two', 'Bea Ann Two']) { await checkSoon(UID, '123450003', name); await settle() }
    expect(fakeIrs.sent).toHaveLength(2)
    expect(checks).toMatchObject([{ uid: UID, status: 'wait' }])
    expect(Number(checks[0].nextAt)).toBeGreaterThan(Date.now() / 1000 + 86000)
    await checkSoon(8, '123450003', 'Someone Else'); await settle()
    expect(fakeIrs.sent).toHaveLength(2) // the same SSN for another member: capped too
  })

  it('retries what the IRS did not answer, later, in the daily run', async () => {
    fakeIrs.down = true
    await checkSoon(UID, SSN, 'Bea Two'); await settle()
    expect(checks).toMatchObject([{ tries: 1 }])
    expect(irs()).toBeUndefined()
    fakeIrs.down = false
    expect(await daily()).toMatchObject({ sent: 0 }) // not due yet (an hour)
    checks[0].nextAt = 0
    expect(await daily()).toMatchObject({ sent: 1, down: 0, sor: 0 })
    expect(irs()).toMatchObject({ code: 0 })
  })

  it('daily: sign-ups before the backfill, up to IRS_DAILY_MAX sends in 24 hours', async () => {
    env.IRS_DAILY_MAX = '2'
    await queueCheck(1, '111111111', 'One Backfill', 'backfill')
    await queueCheck(2, '222222222', 'Two Backfill', 'backfill')
    await queueCheck(3, '333333333', 'Three Signup', 'signup')
    expect(await daily()).toMatchObject({ sent: 2 })
    expect(fakeIrs.sent).toEqual(['333333333', '111111111'])
    expect(await daily()).toMatchObject({ sent: 0 })
  })

  it('writes a bulk file (the API then leaves those alone) and records its result file, skipping lines that fit no check', async () => {
    const file = await bulkFile([{ uid: 1, ssn: '111111111', name: "Al O'Neil" }, { uid: 2, ssn: '222220003', name: 'Bo Two' }])
    expect(file).toBe('2;111111111;Al ONeil;1\r\n2;222220003;Bo Two;2')
    expect(checks.map(r => r.status)).toEqual(['bulk', 'bulk'])
    expect(await daily()).toMatchObject({ sent: 0 })
    const res = await bulkResult('2;111111111;AL ONEIL;1;0\r\n2;222220003;Bo Two;2;3\r\n2;999999999;Bo Two;2;0\r\n2;333333333;Cy;3;0')
    expect(res).toEqual({ recorded: 2, skipped: 2 })
    expect(checks).toEqual([])
    expect(log.map(r => [r.uid, r.code])).toEqual([[1, 0], [2, 3]])
    expect(calls).toContainEqual(['member', 2, 'tin mismatch'])
    expect(await bulkFile([{ uid: 1, ssn: '111111111', name: 'Al ONeil' }])).toBe('') // answered before: never twice
  })

  it('tells the staff of each new IRS mailbox message once, and records bulk results that come in one', async () => {
    await bulkFile([{ uid: 1, ssn: '111111111', name: 'Al One' }])
    fakeIrs.sor = [{ id: 'm1', subject: 'Bulk TIN Matching results', text: '2;111111111;Al One;1;0' }, { id: 'm2', subject: 'Notice' }]
    expect(await daily()).toMatchObject({ sor: 2 })
    expect(await daily()).toMatchObject({ sor: 0 })
    expect(calls.filter(c => c[0] === 'staff')).toEqual([
      ['staff', 'New message in our IRS mailbox: Bulk TIN Matching results (bulk results: 1 recorded, 0 skipped)'], ['staff', 'New message in our IRS mailbox: Notice']
    ])
  })

  it('does nothing while TIN Matching is off', async () => {
    env.E2E_FAKE_IRS = ''
    await checkSoon(UID, SSN, 'Bea Two'); await settle()
    expect(checks).toEqual([])
    expect(await daily()).toEqual({ off: true })
    env.E2E_FAKE_IRS = '1'
  })
})
