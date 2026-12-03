// The dashboard's data (GET /api/me/info), as the web app and the store app show it.
import { fmtMoney } from './money'

export type InfoTx = {
  xid: number              // 0 for pending invoices
  pending: boolean
  amount: number           // signed: positive = received, negative = paid
  counterparty: string     // best name of the other party
  description: string
  created: number          // unix seconds
  byMe?: boolean           // this account made it (paid, or charged); else the other party did
  reversal?: boolean       // it reverses another transaction
  reversed?: boolean       // another transaction reverses it
  refundAsked?: boolean    // its payee has been asked to refund it (a refund request not declined)
  disputed?: boolean       // this account disputes it (a charge someone else made on it)
  bank?: boolean           // a transfer to or from a bank (canceled on the Transfer sheet, not undone)
}

export type InfoSummary = {
  pendingPay: number          // $ I owe (sum of pending tx_requests where I'm payer)
  pendingReceive: number      // $ owed to me (sum of pending tx_requests where I'm payee)
  pendingPayCount: number     // how many of each (the list in txs may show fewer)
  pendingReceiveCount: number
  pendingTransferIn: number   // $ coming to my bank (sum of txs2 where payee=me, completed=0)
  pendingTransferOut: number  // $ leaving my bank (sum of txs2 where payer=me, completed=0)
}

export type InfoResponse = {
  uid: number
  name: string       // bestName: fullName falling back to login name
  loginName: string  // raw users.name (the login handle)
  balance: number
  sponsored: boolean // true when this is a fiscally sponsored partner (u_company.coFlags bit CO_SPONSORED)
  summary: InfoSummary
  txs: InfoTx[]
  asOf: number       // the server's time of the answer (unix seconds), to correct the device's clock
}

export const UNDO_SECS = 15 * 60 // how long a transaction shows the undo icon: the server's UNDO_WINDOW, in which a payment the payee's balance covers is reversed at once

/** The undo icon shows on a completed transaction for UNDO_SECS after it, unless it is a reversal, a bank transfer or already undone (reversed, refund asked, disputed). */
export const canUndo = (t: InfoTx, nowSecs: number) => !t.pending && !t.reversal && !t.bank && !mark(t) && t.xid > 0 && nowSecs < t.created + UNDO_SECS

/** The word after a transaction's description in Recent activity: what became of it. */
export const mark = (t: InfoTx) => t.reversal ? 'reversal' : t.reversed ? 'reversed' : t.refundAsked ? 'refund requested' : t.disputed ? 'disputed' : ''

/** What undoing it does: pay (a payment this account made: reversed, or a refund asked), back (money that came to it: given back), dispute (a charge someone else made on it). */
export const undoKind = (t: InfoTx) => t.amount >= 0 ? 'back' : t.byMe ? 'pay' : 'dispute'

/** The answer to an undo (POST /api/me/undo, /api/app/undo): the server's outcome, or ok false with its reason. */
export type UndoResult = { ok: boolean, outcome?: 'reversed' | 'requested' | 'disputed', message?: string }


/** The notice after an undo: what the server did, in the words of the confirmation the member saw. */
export function undoNotice(t: InfoTx, r: UndoResult): { kind: 'info' | 'error', text: string, icon?: string } {
  const amt = fmtMoney(Math.abs(t.amount)), who = t.counterparty
  if (!r.ok) return { kind: 'error', text: r.message || 'That could not be undone.' }
  const text = r.outcome === 'requested' ? `${who} has been asked to refund the ${amt}.`
    : r.outcome === 'disputed' ? `The charge from ${who} is marked disputed, and ${who} has been told.`
    : undoKind(t) === 'pay' ? `The payment of ${amt} to ${who} has been reversed.` : `You gave the ${amt} back to ${who}.`
  return { kind: 'info', text, icon: 'undo' }
}
