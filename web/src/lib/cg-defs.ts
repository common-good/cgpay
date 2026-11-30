// Constants mirrored from the PHP app (cgmembers rcredits/defs.inc). PHP stays the source of truth until it retires;
// tests/unit/cg-defs.test.ts compares this file with defs.inc whenever a cg checkout is found, so drift is caught.
// Names match PHP's. Nothing secret belongs here.

const w = (s: string) => s.split(/[\s,]+/).filter(Boolean)

// users.flags bits: the bit number is the index (defs.inc B_LIST)
export const B_LIST = 'member confirmed ok carded ided refill co draws roundup nonudge nosearch depends bankOk mfa balFirst contactable partner paper secret underage debt reinvest savings cashoutW cashoutM iclubq u26 u27 u28 influencer admin'
export const BITS = w(B_LIST)
export const B: Record<string, number> = Object.fromEntries(BITS.map((k, i) => [k, i]))
export const bitMask = (...ks: string[]) => ks.reduce((m, k) => m | (1n << BigInt(bitNum(k))), 0n)
export function bitNum(k: string) {
  if (!(k in B)) throw new Error(`unknown flag bit: ${k}`)
  return B[k]
}
export const hasBit = (flags: bigint | number | string, k: string) => (BigInt(flags) >> BigInt(bitNum(k)) & 1n) === 1n
export const setBit = (flags: bigint | number | string, k: string, on = true) => on ? BigInt(flags) | bitMask(k) : BigInt(flags) & ~bitMask(k)

// Membership steps: the bit number in users.steps is the index; a "name:url" entry names a non-default page
export const S_ALL = 'signup:signup, verifyemail, verifyid, ssn, fund, contact, agree:community/agreement, donate:community/donate, invite:community/invite, proxies, preferences, company, photo, discount:community/discount, backing, stepup:community/stepup, crumbs:community/crumbs, work, partnersteptwo, partnerend, food, wantsPrint, printed'
const STEP_ITEMS = w(S_ALL).map(s => s.split(':'))
export const STEPS = STEP_ITEMS.map(([k]) => k)
export const STEP_URL: Record<string, string> = Object.fromEntries(STEP_ITEMS.map(([k, u]) => [k, u ?? `settings/${k}`]))
export const stepNum = (k: string) => {
  const i = STEPS.indexOf(k)
  if (i < 0) throw new Error(`unknown step: ${k}`)
  return i
}
export const S_ONESTEP = 1 + 64

// Steps each task needs, in the order they are offered
export const S_PERSON = w('signup agree verifyid photo contact preferences donate fund verifyemail')
export const S_CARD = S_PERSON
export const S_APP = w('signup agree verifyid photo contact preferences verifyemail')
export const S_CO = w('signup fund contact backing photo donate company crumbs verifyemail')
export const S_COAPP = w('signup contact photo company verifyemail')
export const S_SELL = [...S_CARD, 'ssn', 'crumbs']
export const S_VOTE = [...S_CARD, 'backing', 'work', 'invite', 'proxies']
export const S_PARTNER = w('signup fund partnersteptwo partnerend')
export const TASK_STEPS: Record<string, string[]> = { person: S_PERSON, card: S_CARD, app: S_APP, co: S_CO, coapp: S_COAPP, sell: S_SELL, vote: S_VOTE, partner: S_PARTNER }
export const taskSteps = (task: string) => TASK_STEPS[task] ?? []

// Account fields and where they live
export const DATA_FLDS = w('legalName shortName newAccount by calling wants giftPot giftCoupons notifyNowBy signupCo stepsDone stepsLeft task achMin pinThreshold lastiCode tenure moves mediaConx getAppData appData snap fundBy isSavings idVerifiedBy partnerInfo otherAssets otherLiabilities fyEnd iintent wentNeg lastBounce lastDup')
export const PSECURE_FLDS = w('phone email')
export const VSECURE_FLDS = w('federalId dob bankAccount altId')
export const SECURE_FLDS = w('pw2 vKeyPw ssnData address postalAddr faxetc emailCode cardCode cardCode2 pin question answer idProof oneTimePass last4bank yob')
export const CO_FLDS = w('coType website logo description shortDesc selling coFlags gross zips employees payrollStart payrollEnd staleNudge contact contactTitle mission activities checksIn checksOut founded target targetStart giftThanks')

export const NOTICE_DFTS = 'offer:d,need:d,tip:w,in:i,out:i,misc:d'
export const NOTICE_DFTS_CTTY = 'offer:n,need:n,tip:n,in:d,out:d,misc:d'
export const R_REGION_MAX = 3000000000
