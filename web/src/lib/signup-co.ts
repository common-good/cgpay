// The company form's fields and checks, run in the browser and again by /api/signup-co. PHP (coBad) has the last word: it also checks
// the names against the sanctions list, and what the company sells.

import { validateAgreement, validateEmail, validateFullName, validatePhone, validateZip } from './signup-validation'
import { nyMidnight } from './verifyid-validation'

// Kinds of company: the number stored (users.coType) is the index in PHP's CO_TYPES, whose first, personal, is not a company's
export const CO_TYPES = ['', 'sole proprietor', 'partnership', 'LLC', 'private corporation', 'publicly-traded corporation', 'nonprofit', 'government', 'co-operative',
  'unincorporated association or club', 'estate', 'trust', 'custodian']

const TEXTS = ['coType', 'fullName', 'legalName', 'email', 'zip', 'phone', 'selling', 'founded', 'federalId', 'code'] as const
export type CoInput = Record<typeof TEXTS[number], string> & { sellCG: boolean, agreementAccepted: boolean }
export type CoErrors = Partial<Record<keyof CoInput | 'form', string>>

export const coInput = (b: Record<string, unknown>): CoInput => ({
  ...Object.fromEntries(TEXTS.map(k => [k, typeof b[k] === 'string' ? (b[k] as string).trim().slice(0, 1000) : ''])) as Record<typeof TEXTS[number], string>,
  sellCG: b.sellCG === true, agreementAccepted: b.agreementAccepted === true
})

export function validateCo(v: CoInput, now = new Date()): CoErrors {
  const t = nyMidnight(v.founded), errs: Record<string, string | null> = {
    coType: CO_TYPES[Number(v.coType)] ? null : 'Choose the type of company.',
    fullName: v.fullName ? validateFullName(v.fullName) : "Please enter the company's name.",
    legalName: v.legalName ? validateFullName(v.legalName) : null,
    email: validateEmail(v.email), zip: validateZip(v.zip), phone: validatePhone(v.phone),
    selling: v.selling ? null : 'Please say what the company sells.',
    founded: t === null ? 'Please enter the date the company began.' : t > now.getTime() / 1000 ? 'That date is too late.' : null,
    federalId: v.federalId.replace(/\D/g, '').length === 9 ? null : 'A federal ID number has 9 digits.',
    agreementAccepted: validateAgreement(v.agreementAccepted)
  }
  return Object.fromEntries(Object.entries(errs).filter(([, e]) => e))
}
