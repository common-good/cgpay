import { describe, it, expect, beforeEach, vi } from 'vitest'
import { serialize } from '../../src/lib/server/phpser'

type Row = { flags: string; steps: string; activated: number; data: string | null }
let row: Row
const sqls: string[] = []
const calls: [string, unknown[]][] = []
const conn = {
  beginTransaction: vi.fn(async () => {}), commit: vi.fn(async () => {}), rollback: vi.fn(async () => {}), release: vi.fn(),
  query: vi.fn(async (sql: string) => { sqls.push(sql); return [[row]] }),
  execute: vi.fn(async (sql: string, p: unknown[]) => { sqls.push(sql); calls.push([sql, p]); return [{}] })
}
vi.mock('../../src/lib/server/db', () => ({ default: { getConnection: async () => conn, query: async () => [[]] } }))

const { updateAcct, setBit, stepDone, skipStep, getAcct, AcctError } = await import('../../src/lib/server/acct-data')
const OK = String(1 << 2)
const set = (flags: string, data: Record<string, unknown> = {}, extra: Partial<Row> = {}) =>
  (row = { flags, steps: '0', activated: 0, data: serialize(data as never), ...extra })
const changes = () => calls.filter(([s]) => s.startsWith('INSERT INTO `changes`')).map(([, p]) => p.slice(3))

describe('acct-data', () => {
  beforeEach(() => { calls.length = 0; vi.clearAllMocks() })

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
    await expect(updateAcct(5, { name: 'x' }, 9)).rejects.toThrow(AcctError)
    await expect(updateAcct(5, { pass: 'x' }, 9)).rejects.toThrow(/not supported/)
    expect(calls).toEqual([])
    expect(conn.rollback).toHaveBeenCalled()
  })

  it('marks a step done and takes it out of stepsLeft', async () => {
    set('0', { task: 'person', stepsLeft: ['preferences', 'donate', 'fund'], legalName: 'A' })
    const next = await stepDone(5, 'preferences')
    expect(next).toBe('donate')
    expect(calls[0]).toEqual(['UPDATE `users` SET steps = steps | CAST(? AS UNSIGNED), data = ? WHERE uid = ?',
      [String(1 << 10), serialize({ stepsLeft: ['donate', 'fund'], task: 'person', legalName: 'A' }), 5]])
    expect(changes()).toEqual([])
  })

  it('puts a skipped step last, keeping the other data in place, and skips nothing when it is the only step left', async () => {
    set('0', { task: 'person', stepsLeft: ['contact', 'preferences', 'donate'], legalName: 'A' })
    expect(await skipStep(5, 'contact')).toBe('preferences')
    expect(calls[0]).toEqual(['UPDATE `users` SET data = ? WHERE uid = ?', [serialize({ task: 'person', stepsLeft: ['preferences', 'donate', 'contact'], legalName: 'A' }), 5]])
    calls.length = 0
    set('0', { task: 'person', stepsLeft: ['donate'] })
    expect(await skipStep(5, 'donate')).toBe('donate')
    expect(await skipStep(5, 'fund')).toBe('donate')
    expect(calls).toEqual([])
  })

  it('leaves task and member alone when the last step is done (PHP finishes the task)', async () => {
    set('0', { task: 'person', stepsLeft: ['preferences'] })
    expect(await stepDone(5, 'preferences')).toBeUndefined()
    expect(calls[0][1]).toEqual([String(1 << 10), serialize({ stepsLeft: [], task: 'person' }), 5])
  })

  it('writes exactly users.flags, users.steps, users.data and inserts into changes', async () => {
    set(OK, { stepsLeft: ['preferences'] })
    await updateAcct(5, { roundup: true, snap: 1 }, 9)
    await stepDone(5, 'preferences')
    for (const s of sqls.filter(s => !/^SELECT/.test(s))) {
      expect(s).toMatch(/^(UPDATE `users` SET (flags|data|steps = steps \| CAST\(\? AS UNSIGNED\), data) = |INSERT INTO `changes` \(`table`, rid, created, field, oldValue, newValue, changedBy\) VALUES )/)
    }
    expect(sqls.some(s => /^SELECT .* FROM `users` WHERE uid = \? FOR UPDATE$/.test(s))).toBe(true)
  })

  it('getAcct is undefined for an unknown account', async () => {
    expect(await getAcct(5)).toBeUndefined()
  })
})
