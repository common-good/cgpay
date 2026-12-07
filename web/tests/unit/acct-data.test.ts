import { describe, it, expect, beforeEach, vi } from 'vitest'
import { serialize, serializeBytes, unserialize } from '../../src/lib/server/phpser'
import fx from '../fixtures/php/cry.json'

vi.mock('$env/dynamic/private', () => ({ env: {} }))
vi.mock('$app/environment', () => ({ dev: false }))
const { setCryConf } = await import('../../src/lib/server/cgconf')
const { cry, decry } = await import('../../src/lib/server/cry')
const { deV } = await import('../support/de-v')

type Row = { flags: string; steps: string; activated: number; data: string | null; secure?: Buffer | null; vsecure?: Buffer | null; [k: string]: unknown }
let row: Row
const sqls: string[] = []
const calls: [string, unknown[]][] = []
const conn = {
  beginTransaction: vi.fn(async () => {}), commit: vi.fn(async () => {}), rollback: vi.fn(async () => {}), release: vi.fn(),
  query: vi.fn(async (sql: string) => { sqls.push(sql); return [[row]] }),
  execute: vi.fn(async (sql: string, p: unknown[]) => { sqls.push(sql); calls.push([sql, p]); return [{}] })
}
vi.mock('../../src/lib/server/db', () => ({ default: { getConnection: async () => conn, query: async () => [[]] } }))

const { updateAcct, setBit, stepDone, skipStep, addStep, setRelBit, getAcct, AcctError } = await import('../../src/lib/server/acct-data')
const OK = String(1 << 2)
const set = (flags: string, data: Record<string, unknown> = {}, extra: Partial<Row> = {}) =>
  (row = { flags, steps: '0', activated: 0, data: serialize(data as never), ...extra })
const changes = () => calls.filter(([s]) => s.startsWith('INSERT INTO `changes`')).map(([, p]) => p.slice(3))
const blob = (v: object) => cry('S', serializeBytes(v as never))
const written = (k: string) => unserialize(decry('S', calls.find(([s]) => s === `UPDATE \`users\` SET ${k} = ? WHERE uid = ?`)![1][0] as Buffer)) as Record<string, unknown>
const risk = () => calls.filter(([s]) => s.includes('SET risks')).map(([s, p]) => [s.includes('risks |') ? 'on' : 'off', p[0]])
const HASBANK = String(1 << 3)

describe('acct-data', () => {
  beforeEach(() => { calls.length = 0; vi.clearAllMocks(); setCryConf(fx.cryHows) })

  it('sets and clears flag bits with SQL bit operations, in a transaction', async () => {
    set('0')
    await updateAcct(5, { roundup: true, paper: false }, 9)
    const [sql, p] = calls[0]
    expect(sql).toBe('UPDATE `users` SET flags = (flags | CAST(? AS UNSIGNED)) & ~CAST(? AS UNSIGNED) WHERE uid = ?')
    expect(p).toEqual([String(1 << 8), String(1 << 17), 5])
    expect(conn.beginTransaction).toHaveBeenCalled()
    expect(conn.commit).toHaveBeenCalled()
  })

  it('writes nothing when nothing changes', async () => {
    set(String(1 << 8))
    await setBit(5, 'roundup', true, 9)
    expect(calls).toEqual([])
  })

  it('logs changes (flags, snap) by the agent only when the account is ok or activated', async () => {
    set(OK)
    await updateAcct(5, { roundup: true, snap: 1 }, 9)
    expect(changes()).toEqual([['flags', OK, String((1 << 2) + (1 << 8)), 9], ['snap', '', '1', 9]])
    calls.length = 0
    set('0', {}, { activated: 123 })
    await setBit(5, 'paper', true, 9)
    expect(changes()).toEqual([['flags', '0', String(1 << 17), 9]])
    calls.length = 0
    set('0')
    await updateAcct(5, { roundup: true, snap: 1 }, 9)
    expect(changes()).toEqual([])
  })

  it('skips a change row for an equal value (PHP compares loosely)', async () => {
    set(OK, { snap: '1' })
    await updateAcct(5, { snap: 1 }, 9)
    set(OK, {})
    await updateAcct(5, { snap: 0 }, 9)
    expect(changes()).toEqual([])
  })

  it('puts new data first and keeps the other keys', async () => {
    set('0', { legalName: 'A B', task: 'person' })
    await updateAcct(5, { snap: 1 }, 9)
    expect(calls[0]).toEqual(['UPDATE `users` SET data = ? WHERE uid = ?', [serialize({ snap: 1, legalName: 'A B', task: 'person' }), 5]])
  })

  it('refuses fields it does not write', async () => {
    set('0')
    await expect(updateAcct(5, { notes: 'x' }, 9)).rejects.toThrow(AcctError)
    await expect(updateAcct(5, { pass: 'x' }, 9)).rejects.toThrow(/not supported/)
    expect(calls).toEqual([])
    expect(conn.rollback).toHaveBeenCalled()
  })

  it('sets the birth year and the underage bit with a person\'s birth date, as PHP does', async () => {
    const dob = Math.floor(Date.UTC(2010, 5, 15, 4) / 1000) // 2010-06-15 in New York
    set('0', {}, { secure: blob({}), vsecure: blob({}) })
    await updateAcct(5, { dob }, 9)
    expect(written('secure')).toEqual({ yob: 2010 })
    expect(written('vsecure')).toEqual({ dob })
    expect(calls[0][1]).toEqual([String(1 << 19), '0', 5])
    calls.length = 0
    set(String(1 << 19), {}, { secure: blob({}), vsecure: blob({}) })
    await updateAcct(5, { dob: dob - 40 * 365 * 86400 }, 9)
    expect(calls[0][1]).toEqual(['0', String(1 << 19), 5])
  })

  it('leaves a company\'s birth year and underage bit alone', async () => {
    set(String(1 << 6), {}, { vsecure: blob({}) })
    await updateAcct(5, { dob: 1e9 }, 9)
    expect(written('vsecure')).toEqual({ dob: 1e9 })
    expect(calls.some(([s]) => s.includes('SET secure') || s.includes('SET flags'))).toBe(false)
  })

  it('adds a step at the end of the steps left, unless it is there or done', async () => {
    set('0', { task: 'person', stepsLeft: ['contact'] })
    await addStep(5, 'ssn')
    expect(unserialize(calls[0][1][0] as string)).toEqual({ task: 'person', stepsLeft: ['contact', 'ssn'] })
    calls.length = 0
    set('0', { stepsLeft: ['ssn'] })
    await addStep(5, 'ssn')
    row.steps = String(1 << 3)
    row.data = serialize({ stepsLeft: [] })
    await addStep(5, 'ssn')
    expect(calls).toEqual([])
  })

  it('writes a secure field into the S-encrypted array, new values first, and logs it S-encrypted', async () => {
    set(OK, {}, { secure: blob({ cardCode: 'C1', address: '1 Old St' }) })
    await updateAcct(5, { address: '2 New St', last4bank: '1234' }, 9)
    expect(written('secure')).toEqual({ address: '2 New St', last4bank: '1234', cardCode: 'C1' })
    expect(changes().map(([f, o, n]) => [f, decry('S', o as Buffer).toString(), decry('S', n as Buffer).toString()])).toEqual([['address', '1 Old St', '2 New St']])
  })

  it('decrypts secure and vsecure only when writing them (other writes need no keys)', async () => {
    set('0', {}, { secure: Buffer.from('`!Snot an array'), vsecure: Buffer.from('`!Snot an array') })
    await updateAcct(5, { roundup: true, snap: 1 }, 9)
    await expect(updateAcct(5, { address: 'x' }, 9)).rejects.toThrow()
  })

  it('keeps vsecure values plain (inside S) before activation, and sets the hasBank risk from bankAccount', async () => {
    set('0', {}, { vsecure: blob({ federalId: '123456789' }) })
    await updateAcct(5, { bankAccount: 'USkk0110000001234' }, 9)
    expect(written('vsecure')).toEqual({ bankAccount: 'USkk0110000001234', federalId: '123456789' })
    expect(risk()).toEqual([['on', HASBANK]])
    calls.length = 0
    set('0', {}, { vsecure: blob({ bankAccount: 'USkk0110000001234' }) })
    await updateAcct(5, { bankAccount: '' }, 9)
    expect(risk()).toEqual([['off', HASBANK]])
    expect(changes()).toEqual([])
  })

  it('V-encrypts every vsecure value once the account is activated, keeping values already V', async () => {
    const already = cry('V', '987654321')
    set('0', {}, { activated: 123, vsecure: blob({ federalId: '123456789', altId: already }) })
    await updateAcct(5, { bankAccount: 'USkk0110000001234' }, 9)
    const v = written('vsecure') as Record<string, Buffer>
    expect(Object.keys(v)).toEqual(['bankAccount', 'federalId', 'altId'])
    expect(deV(v.bankAccount).toString()).toBe('USkk0110000001234')
    expect(deV(v.federalId).toString()).toBe('123456789')
    expect(v.altId).toEqual(already)
    expect(risk()).toEqual([['on', HASBANK]])
  })

  it('logs a vsecure field V-encrypted, even unchanged (PHP compares it with "(encrypted)")', async () => {
    set('0', {}, { activated: 123, vsecure: blob({ bankAccount: 'USkk0110000001234' }) })
    await updateAcct(5, { bankAccount: 'USkk0110000001234' }, 9)
    const [[f, o, n, by]] = changes()
    expect([f, by]).toEqual(['bankAccount', 9])
    expect([deV(o as Buffer).toString(), deV(n as Buffer).toString()]).toEqual(['USkk0110000001234', 'USkk0110000001234'])
  })

  it('logs changes when altId is set, even before the account is ok', async () => {
    set('0')
    await updateAcct(5, { altId: 'D1234567' }, 9)
    expect(changes().map(([f, o, n]) => [f, o, deV(n as Buffer).toString()])).toEqual([['altId', '', 'D1234567']])
  })

  it('writes plain columns as they are and email and phone P-encrypted, logging them as PHP does', async () => {
    set(OK, {}, { fullName: 'Dee Four', city: 'Atown', email: cry('P', 'd@example.com'), phone: cry('P', '+14135550004') } as Partial<Row>)
    await updateAcct(5, { fullName: 'Dee Five', city: 'Atown', email: 'e@example.com', phone: '+14135550004' }, 9)
    const [sql, p] = calls.find(([s]) => s.startsWith('UPDATE `users` SET `fullName`'))!
    expect(sql).toBe('UPDATE `users` SET `fullName` = ?, `city` = ?, `email` = ?, `phone` = ? WHERE uid = ?')
    expect(p).toEqual(['Dee Five', 'Atown', cry('P', 'e@example.com'), cry('P', '+14135550004'), 5])
    expect(changes()).toEqual([['fullName', 'Dee Four', 'Dee Five', 9], ['email', cry('P', 'd@example.com'), cry('P', 'e@example.com'), 9]])
  })

  it('marks a step done and takes it out of stepsLeft', async () => {
    set('0', { task: 'person', stepsLeft: ['preferences', 'donate', 'fund'], legalName: 'A' })
    const next = await stepDone(5, 'preferences')
    expect(next).toBe('donate')
    expect(calls[0]).toEqual(['UPDATE `users` SET steps = steps | CAST(? AS UNSIGNED), data = ? WHERE uid = ?',
      [String(1 << 10), serialize({ stepsLeft: ['donate', 'fund'], task: 'person', legalName: 'A' }), 5]])
    expect(changes()).toEqual([])
  })

  it('puts a skipped step last, keeping the other data in place, and refuses to skip the only step left', async () => {
    set('0', { task: 'person', stepsLeft: ['contact', 'preferences', 'donate'], legalName: 'A' })
    expect(await skipStep(5, 'contact')).toBe('preferences')
    expect(calls[0]).toEqual(['UPDATE `users` SET data = ? WHERE uid = ?', [serialize({ task: 'person', stepsLeft: ['preferences', 'donate', 'contact'], legalName: 'A' }), 5]])
    calls.length = 0
    set('0', { task: 'person', stepsLeft: ['donate'] })
    await expect(skipStep(5, 'donate')).rejects.toThrow(AcctError)
    expect(await skipStep(5, 'fund')).toBe('donate')
    expect(calls).toEqual([])
  })

  it('puts the bank and target fields of a joint account in the master and zeroes them in the slave, except achMin', async () => {
    set('0', { achMin: 50 }, { jid: 3, minimum: 0, saveWeekly: 0 })
    await updateAcct(5, { minimum: 200, achMin: 30, refill: true, roundup: true }, 9)
    const writes = calls.filter(([s]) => s.startsWith('UPDATE `users`')).map(([s, p]) => [s.replace(/ WHERE.*/, ''), p.at(-1)])
    expect(writes).toEqual([
      ['UPDATE `users` SET `minimum` = ?', 5],
      ['UPDATE `users` SET flags = (flags | CAST(? AS UNSIGNED)) & ~CAST(? AS UNSIGNED)', 3], ['UPDATE `users` SET `minimum` = ?', 3], ['UPDATE `users` SET data = ?', 3],
      ['UPDATE `users` SET flags = (flags | CAST(? AS UNSIGNED)) & ~CAST(? AS UNSIGNED)', 5]
    ])
    expect(calls.find(([s, p]) => s.includes('`minimum`') && p.at(-1) === 3)![1]).toEqual([200, 3])
  })

  it('drops a step without doing it (skipStepLonger), but never the last one left', async () => {
    set('0', { task: 'person', stepsLeft: ['fund', 'donate'] })
    expect(await skipStep(5, 'fund', true)).toBe('donate')
    expect(calls[0][1]).toEqual([serialize({ task: 'person', stepsLeft: ['donate'] }), 5])
    calls.length = 0
    set('0', { task: 'person', stepsLeft: ['fund'] })
    await expect(skipStep(5, 'fund', true)).rejects.toThrow(AcctError)
    expect(calls.filter(([s]) => s.startsWith('UPDATE'))).toEqual([])
  })

  it('sets and clears a relation bit with SQL bit operations', async () => {
    await setRelBit(7, 5, 'autopay', true)
    await setRelBit(7, 5, 'autopay', false)
    expect(calls).toEqual([['UPDATE u_relations SET flags = flags | ? WHERE main = ? AND other = ?', [8, 7, 5]], ['UPDATE u_relations SET flags = flags & ~? WHERE main = ? AND other = ?', [8, 7, 5]]])
    expect(() => setRelBit(7, 5, 'nope', true)).toThrow(AcctError)
  })

  it('leaves task and member alone when the last step is done (PHP finishes the task)', async () => {
    set('0', { task: 'person', stepsLeft: ['preferences'] })
    expect(await stepDone(5, 'preferences')).toBeUndefined()
    expect(calls[0][1]).toEqual([String(1 << 10), serialize({ stepsLeft: [], task: 'person' }), 5])
  })

  it('writes exactly users.flags, users.steps, users.risks, users.data, users.secure, users.vsecure and inserts into changes', async () => {
    set(OK, { stepsLeft: ['preferences'] })
    sqls.length = 0
    await updateAcct(5, { roundup: true, snap: 1, address: 'x', bankAccount: '', fullName: 'x', email: 'x@example.com' }, 9)
    await stepDone(5, 'preferences')
    for (const s of sqls.filter(s => !/^SELECT/.test(s))) {
      expect(s).toMatch(/^(UPDATE `users` SET (flags|data|secure|vsecure|steps = steps \| CAST\(\? AS UNSIGNED\), data) = |UPDATE `users` SET risks = risks [|&] |UPDATE `users` SET (`(fullName|name|zip|state|city|country|latitude|longitude|source|phone|email)` = \?(, |(?= WHERE)))+ WHERE uid = \?$|INSERT INTO `changes` \(`table`, rid, created, field, oldValue, newValue, changedBy\) VALUES )/)
    }
    expect(sqls.filter(s => /SET (secure|vsecure|risks)/.test(s))).toHaveLength(3)
    expect(sqls.some(s => /^SELECT .* FROM `users` WHERE uid = \? FOR UPDATE$/.test(s))).toBe(true)
  })

  it('getAcct is undefined for an unknown account', async () => {
    expect(await getAcct(5)).toBeUndefined()
  })
})
