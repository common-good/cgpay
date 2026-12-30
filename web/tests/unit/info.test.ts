import { describe, it, expect } from 'vitest'
import { canUndo, mark, undoKind, undoNotice, UNDO_SECS, type InfoTx } from '../../src/lib/info'

const T = 1_800_000_000
const tx = (o: Partial<InfoTx> = {}): InfoTx => ({ xid: 5, pending: false, amount: -12.5, counterparty: 'Citre', description: 'coffee', created: T, byMe: true, ...o })

describe('canUndo', () => {
  it('for 15 minutes after the transaction', () => {
    expect(canUndo(tx(), T + UNDO_SECS - 1)).toBe(true)
    expect(canUndo(tx(), T + UNDO_SECS)).toBe(false)
  })
  for (const k of ['pending', 'reversal', 'reversed', 'refundAsked', 'disputed', 'bank'] as const)
    it(`not when ${k}`, () => expect(canUndo(tx({ [k]: true }), T + 1)).toBe(false))
})

describe('what undo does and shows', () => {
  it('a payment made, money received, a charge made on the account', () => {
    expect(undoKind(tx())).toBe('pay')
    expect(undoKind(tx({ amount: 30, byMe: false }))).toBe('back')
    expect(undoKind(tx({ amount: 30, byMe: true }))).toBe('back')
    expect(undoKind(tx({ byMe: false }))).toBe('dispute')
  })
  it('marks', () => {
    expect(mark(tx())).toBe('')
    expect(mark(tx({ reversal: true }))).toBe('reversal')
    expect(mark(tx({ refundAsked: true }))).toBe('refund requested')
  })
  it('notices', () => {
    expect(undoNotice(tx(), { ok: true, outcome: 'reversed' }).text).toBe('The payment of $12.50 to Citre has been reversed.')
    expect(undoNotice(tx(), { ok: true, outcome: 'requested' }).text).toBe('Citre has been asked to refund the $12.50.')
    expect(undoNotice(tx({ amount: 30, byMe: false }), { ok: true, outcome: 'reversed' }).text).toBe('You gave the $30.00 back to Citre.')
    expect(undoNotice(tx(), { ok: false, message: 'already reversed' })).toEqual({ kind: 'error', text: 'already reversed' })
  })
})
