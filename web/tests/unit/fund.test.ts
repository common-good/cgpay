import { describe, it, expect, beforeEach, vi } from 'vitest'

// saveFund against a fake database: the account row, the customer relations, pending bank transfers and the bank list.
let me: Record<string, unknown>, rels: Record<string, unknown>[], pending: boolean
const calls: [string, ...unknown[]][] = []
vi.mock('../../src/lib/server/db', () => ({ default: { query: async (sql: string) => [
  sql.includes('u_relations') ? rels : sql.includes('txs2_bank') ? (pending ? [{}] : []) : sql.includes('r_banks') ? [{}] : [me]
] } }))
vi.mock('../../src/lib/server/acct-data', () => ({
  parseData: (v: unknown) => v ?? {},
  inTx: async (f: (c: object) => Promise<unknown>) => f({}),
  updateAcct: async (uid: number, f: object) => { calls.push(['update', uid, f]) },
  setRelBit: async (main: number, other: number, k: string, on: boolean) => { calls.push(['rel', main, other, k, on]) },
  stepDone: async (uid: number, step: string) => { calls.push(['done', uid, step]) }
}))
const { saveFund, fundInput } = await import('../../src/lib/server/fund')

const CO = 1n << 6n
const acct = (flags = 0n) => ({ uid: 5, flags, steps: 0n, risks: 0n, floor: 0, activated: 0, state: 'MA', fullName: 'A', data: {} }) as never
const input = (b: Record<string, unknown>) => fundInput({ routingNumber: '211870281', bankAccount: '1234', achMin: '50', target: '0', saveWeekly: '0', ...b })

describe('saveFund', () => {
  beforeEach(() => {
    calls.length = 0; rels = []; pending = false
    me = { jid: 0, balance: 0, floor: 0, country: 1228, flags: '0', data: {}, minimum: 0, saveWeekly: 0, secure: {}, vsecure: {} }
  })

  it('connects a bank (US prefix, last 4, bank to be verified again) and sets a company cashout', async () => {
    expect(await saveFund(acct(CO), 9, false, input({ connect: true, cashout: 1 }))).toBe(true)
    expect(calls).toEqual([
      ['update', 5, { bankOk: false }],
      ['update', 5, { refill: false, cashoutW: true, cashoutM: false, minimum: 0, achMin: 50, saveWeekly: 0, bankAccount: 'USkk2118702811234', last4bank: '1234' }],
      ['done', 5, 'fund']
    ])
  })

  it('turns off an autopay the member unchecks, and leaves the others', async () => {
    me.vsecure = { bankAccount: 'x' }
    rels = [{ uid: 7, fullName: 'Co A', auto: 1 }, { uid: 8, fullName: 'Co B', auto: 1 }, { uid: 9, fullName: 'Co C', auto: 0 }]
    await saveFund(acct(), 9, false, input({ autopay: [8] }))
    expect(calls.filter(c => c[0] === 'rel')).toEqual([['rel', 7, 5, 'autopay', false]])
  })

  it('will not disconnect while a transfer from the bank is pending', async () => {
    me.vsecure = { bankAccount: 'x' }
    pending = true
    await expect(saveFund(acct(), 9, false, input({ op: 'remove' }))).rejects.toThrow('cancel your pending transfers')
    expect(calls).toEqual([])
  })

  it('forgets the target when the bank goes, and keeps achMin', async () => {
    Object.assign(me, { vsecure: { bankAccount: 'x' }, minimum: 100, saveWeekly: 5, data: { achMin: 30 } })
    await saveFund({ ...acct(), data: { achMin: 30 } } as never, 9, false, input({ op: 'remove' }))
    expect(calls[1]).toEqual(['update', 5, { refill: false, cashoutW: false, cashoutM: false, minimum: 0, achMin: 30, saveWeekly: 0, bankAccount: '', last4bank: '' }])
  })

  it('wants a target no lower than the balance when in debt, and a minimum transfer of at least $10', async () => {
    me.balance = -40
    await expect(saveFund(acct(), 9, false, input({ connect: true, refills: true, target: '-50' }))).rejects.toThrow('less than -$40')
    await expect(saveFund(acct(), 9, false, input({ connect: true, refills: true, target: '100', achMin: '5' }))).rejects.toThrow('at least $10')
  })
})
