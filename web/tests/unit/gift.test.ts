import { describe, it, expect, beforeEach, vi } from 'vitest'

// saveGift against a fake database and a fake PHP: what node writes, and what it asks PHP to do.
let running: Record<string, unknown>[], php: { ok: boolean, message: string }
const calls: unknown[][] = []
vi.mock('../../src/lib/server/db', () => ({ default: {
  query: async (sql: string) => [sql.includes('variable') ? [{ value: Buffer.from('i:9;') }] : running],
  execute: async (sql: string, args: unknown[]) => { calls.push([sql.replace(/ \(.*/, '').replace(/ SET .*/, ''), ...args]); return [{}] }
} }))
vi.mock('../../src/lib/server/acct-data', () => ({
  inTx: async (f: (c: object) => Promise<unknown>) => f({ execute: async (sql: string, args: unknown[]) => { calls.push([sql.replace(/ \(.*/, ''), ...args]); return [{ insertId: 77 }] } }),
  stepDone: async (uid: number, step: string) => { calls.push(['done', uid, step]) }
}))
vi.mock('../../src/lib/server/php-gift', () => ({ phpGift: async (b: object) => { calls.push(['php', b]); return php } }))
const { saveGift, giftView, giftInput } = await import('../../src/lib/server/gift')

const acct = (activated = 0, flags = 0n) => ({ uid: 5, flags, steps: 0n, risks: 0n, floor: 0, activated, state: 'MA', fullName: 'A', data: { task: 'person', stepsLeft: ['donate'] } }) as never
const input = (b: Record<string, unknown>) => giftInput({ amtChoice: 50, amount: '', period: 'year', honor: 'honor', honored: '', ...b })
const T = expect.any(Number)

describe('saveGift', () => {
  beforeEach(() => { calls.length = 0; running = []; php = { ok: true, message: 'Thanks!' } })

  it('writes a new recurring gift, asks PHP for its first payment, notes the honor, and marks the step done', async () => {
    expect(await saveGift(acct(), input({ honor: 'memory', honored: 'Jane Do' }))).toBe('Thanks!')
    expect(calls).toEqual([
      ['INSERT INTO tx_timed', 5, 9, 50, 'year', 1024, T],
      ['php', { uid: 5, amount: 50, period: 'year', recursId: 77, honor: 'memory', honored: 'Jane Do' }],
      ['INSERT INTO r_honors', 5, 'memory', 'Jane Do', T],
      ['done', 5, 'donate']
    ])
  })

  it('takes an amount of "other", and a zero gift with nothing to replace just finishes the step', async () => {
    await saveGift(acct(), input({ amtChoice: -1, amount: '$12.50', period: 'month' }))
    expect(calls[0]).toEqual(['INSERT INTO tx_timed', 5, 9, 12.5, 'month', 1024, T])
    calls.length = 0
    expect(await saveGift(acct(), input({ amtChoice: -1, amount: '0', honored: 'Jane' }))).toBe('')
    expect(calls).toEqual([['done', 5, 'donate']])
  })

  it('asks PHP to end the earlier recurring gift for a zero gift, writing nothing itself', async () => {
    running = [{ id: 3, period: 'year', amount: 25 }]
    await saveGift(acct(), input({ amtChoice: -1, amount: '0' }))
    expect(calls).toEqual([['php', { uid: 5, amount: 0, period: 'year', recursId: null, honor: '', honored: '' }], ['done', 5, 'donate']])
  })

  it('ends the new rule and keeps the step when the payment fails', async () => {
    php = { ok: false, message: 'Not enough funds.' }
    await expect(saveGift(acct(), input({}))).rejects.toThrow('Not enough funds.')
    expect(calls.map(c => c[0])).toEqual(['INSERT INTO tx_timed', 'php', 'UPDATE tx_timed'])
  })

  it('allows a one-time gift only for an active account that has a recurring gift, and checks the amount and honor', async () => {
    await expect(saveGift(acct(), input({ period: 'once' }))).rejects.toThrow('Missing a required field: when')
    running = [{ id: 3, period: 'year', amount: 25 }]
    await saveGift(acct(1), input({ period: 'once' }))
    expect(calls[0]).toEqual(['php', { uid: 5, amount: 50, period: 'once', recursId: null, honor: '', honored: '' }])
    await expect(saveGift(acct(), input({ amtChoice: 7 }))).rejects.toThrow('Choose an amount.')
    await expect(saveGift(acct(), input({ amtChoice: -1, amount: '-5' }))).rejects.toThrow('negative')
    await expect(saveGift(acct(), input({ honor: 'x', honored: 'Jane' }))).rejects.toThrow('honor or in memory')
  })
})

describe('giftView', () => {
  beforeEach(() => { running = [] })

  it('offers recurring periods only, suggests $50 (a company $250), and names the gift a new one replaces', async () => {
    const v = await giftView(acct())
    expect(v.periods.map(([k]) => k)).toEqual(['year', 'quarter', 'month', 'week', 'day'])
    expect([v.amtChoice, v.period, v.was]).toEqual([50, 'year', null])
    running = [{ id: 3, period: 'month', amount: 25 }]
    const w = await giftView(acct(1, 1n << 6n))
    expect(w.periods.at(-1)![0]).toBe('once')
    expect([w.amtChoice, w.period, w.was]).toEqual([250, 'month', { period: 'monthly', amount: 25 }])
  })
})
