// What closing an account does, in the words the close-account page and the store app's Close my account screen both show.
// The outcomes are PHP's (Acct::closeOutcome and Acct::close in cgmembers-frame): check first, then close.

export type CloseInfo = { outcome: string, name: string, qid: string, co: boolean, balance: number, unpaid: number, last4: string, companies: string }

const usd = (n: number) => `$${Math.abs(n).toFixed(2)}`
const bank = (i: CloseInfo) => i.last4 ? `your bank account ending ${i.last4}` : 'your bank account'
const KEPT = 'It has transactions, so the law requires Common Good to keep their records (at least 5 years). Closing turns the account off: no one can pay or charge it, and you can no longer sign in to CGPay with it. You can still sign in on the Common Good website to see its history, or to ask to reopen it.'

/** What closing would do, for the confirm screen (outcome from a check). */
export function closePlan(i: CloseInfo): string {
  const acct = i.co ? `${i.name}'s account` : 'your account'
  switch (i.outcome) {
    case 'delete': return `Closing deletes ${acct}: it has no transactions, so nothing about it needs to be kept. Its information is erased within 30 days.`
    case 'close': return KEPT
    case 'refund': return `${KEPT} The balance of ${usd(i.balance)} goes to ${bank(i)} when you close.`
    case 'nobank': return `${KEPT} The balance is ${usd(i.balance)} and no bank account is connected. Connect one to get the money back, or give it to Common Good.`
    case 'draw': return `The balance is -${usd(i.balance)}. Closing means bringing it up to zero, so we will draw ${usd(i.balance)} from ${bank(i)}. Is that bank account still right? If not, change it first. The account closes by itself when the money arrives (usually within 5 business days). If your bank returns the draw, the account stays open, or opens again, until the balance is settled. ${KEPT}`
    case 'nobankneg': return `The balance is -${usd(i.balance)}. Closing means bringing it up to zero, so connect a bank account first.`
    case 'unpaid': return `There ${i.unpaid === 1 ? 'is 1 approved payment' : `are ${i.unpaid} approved payments`} not yet paid. Pay or cancel ${i.unpaid === 1 ? 'it' : 'them'} first (on the Common Good website: History, then Pending payments).`
    case 'onlymanager': return `You are the only manager of ${i.companies}. Close ${i.companies.includes(',') ? 'those companies' : 'that company'} first, or add another manager. Or ask us, and Common Good staff will contact you.`
    case 'waiting': return 'Closing is already under way: it waits for the money from your bank account.'
    case 'closed': return 'This account is already closed.'
    default: return 'Closing is not possible just now. Try again later.'
  }
}

/** What happened, after closing (outcome from close). */
export function closeDone(i: CloseInfo): string {
  switch (i.outcome) {
    case 'deleted': return 'The account is deleted. Its information is erased within 30 days. Thank you for trying Common Good.'
    case 'closed': return 'The account is closed. We emailed you the details. Thank you for being part of Common Good.'
    case 'drawing': return `We asked your bank for ${usd(i.balance)}. The account closes by itself when the money arrives, and we will email you then. If your bank returns the draw, the account stays open until the balance is settled.`
    case 'onlymanager': return 'Your request is on its way to Common Good staff, who will contact you.'
    default: return closePlan(i)
  }
}

/** Whether close finished; otherwise nothing changed, and notDone says why. */
export const isDone = (outcome: string) => ['deleted', 'closed', 'drawing', 'onlymanager'].includes(outcome)
export const notDone = (outcome: string) => outcome === 'failed' ? 'Closing did not work just now. Common Good staff have been told and will contact you.' : 'Choose what to do with the balance first.'

/** The outcomes that let the member go on and close (with the choice to send, if any). */
export const canClose = (outcome: string) => ['delete', 'close', 'refund', 'nobank', 'draw', 'onlymanager'].includes(outcome)
export const needsBank = (outcome: string) => ['nobank', 'nobankneg', 'draw'].includes(outcome)
