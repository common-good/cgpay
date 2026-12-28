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

// users.risks bits: the bit number is the index in K_ACCT_RISKS (names before the colons)
export const K_ACCT_RISKS = 'adminOk:-0.3,trusted:-4,UNUSED:-3,hasBank:-3,geography:4,cashCo:2,new:5,moves:3,rents:10,badConx:2,homeCo:20,shady:3,miser:5,UNUSED2:1,addrOff:5,ssnOff:1,dobOff:4,poBox:5,fishy:2,moreIn:2,moreOut:2,bigDay:1,bigWeek:1,big7Week:1,bigYear:2'
export const RISKS = K_ACCT_RISKS.split(',').map(s => s.split(':')[0])
export function riskNum(k: string) {
  const i = RISKS.indexOf(k)
  if (i < 0) throw new Error(`unknown risk bit: ${k}`)
  return i
}
export const hasRisk = (risks: bigint | number | string, k: string) => (BigInt(risks) >> BigInt(riskNum(k)) & 1n) === 1n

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
export const S_PERSON = w('signup agree verifyid contact preferences donate fund verifyemail')
export const S_CARD = [...S_PERSON, 'photo']
export const S_APP = w('signup agree verifyid photo contact preferences verifyemail')
export const S_CO = w('signup fund contact donate company verifyemail')
export const S_COAPP = w('signup contact company verifyemail')
export const S_SELL = [...S_CARD, 'ssn', 'crumbs']
export const S_VOTE = [...S_CARD, 'backing', 'work', 'invite', 'proxies']
export const S_PARTNER = w('signup fund') // partner signup is gone; an account begun that way finishes with these
export const S_DROPPED = w('partnersteptwo partnerend') // steps no page offers any more
export const TASK_STEPS: Record<string, string[]> = { person: S_PERSON, card: S_CARD, app: S_APP, co: S_CO, coapp: S_COAPP, sell: S_SELL, vote: S_VOTE, partner: S_PARTNER }
export const taskSteps = (task: string) => TASK_STEPS[task] ?? []

// Account fields and where they live
export const DATA_FLDS = w('legalName shortName newAccount by calling wants giftPot giftCoupons notifyNowBy signupCo stepsDone stepsLeft task achMin pinThreshold lastiCode tenure moves mediaConx getAppData appData snap fundBy isSavings idVerifiedBy partnerInfo otherAssets otherLiabilities fyEnd iintent wentNeg lastBounce lastDup closing zapped shareVotes')
export const PSECURE_FLDS = w('phone email')
export const VSECURE_FLDS = w('federalId dob bankAccount altId')
export const SECURE_FLDS = w('pw2 vKeyPw ssnData address postalAddr faxetc emailCode cardCode cardCode2 pin question answer idProof oneTimePass last4bank yob')
export const R_MONEY_FLDS = 'balance rewards floor giftPot committed'
export const MASTER_FLDS = w('minimum achMin savingsAdd saveWeekly hasBank bankAccount last4bank fundBy isSavings refill draws wentNeg lastBounce') // kept only in a joint account's master

// The donate page (defs.inc GIFT_LEVELS; -1 is "other"), and the periods of a recurring gift (PERIODS, PERIODLY)
export const GIFT_LEVELS: [number, string][] = [[2500, 'Slate .... $2,500'], [1000, 'Glass .... $1,000'], [500, 'Iron ....... $500'], [250, 'Oak ........ $250'],
  [100, 'Two Bricks . $100'], [50, 'One Brick ... $50'], [25, 'Half Brick .. $25'], [-1, 'Water ... (other)']]
export const INDIVIDUAL_GIFT = 50
export const COMPANY_GIFT = 250
export const B_GIFT = 10 // a transaction flag (tx_timed.flags), not an account flag
// Photo sizes (the card photo, its thumb, and a company's larger picture)
export const R_PHOTO_WIDTH = 300
export const R_PHOTO_HEIGHT = 400
export const CO_PHOTO_FACTOR = 3
export const THUMB_FACTOR = 12
export const FACE_ASPECT = [3, 4]
export const CO_ASPECT = [4, 3]
export const PERIODS = w('once day week month quarter year forever')
export const PERIODLY = w('once daily weekly monthly quarterly yearly always')
export const R_HIDE_CHANGES = w(R_MONEY_FLDS + ' pw2 vKeyPw ssnData changes init login access activated data secure vsecure stepsDone steps stepsLeft lastiCode pass oneTimePass notes picture photo thumb trust risk risks stats getAppData appData special last4bank lastip tickle payrollStart payrollEnd wentNeg') // fields whose changes are not logged
export const A_LIST = w('ach activate changeUid chargeFrom close code deleteAcct deletePhoto editNotes editTx export followup generalInvite helpSignup makeCtty makeRules makeAdmin makeVAdmin manageAccts manageVote mutualAid nonmemberTx panel payFrom printCards printChecks recheckSsn reconcile region reverseBankTx seeAccts seeCanonic seeChanges seeDeposits seeSecure seeSsn seeTxInfo setCredit setStepDone showVotes stopCtty stopServer ten99 v verifyId whileDown') // admin permissions: the bit number in admins.can is the index
export const REL_FLAGS = w('employee owner customer autopay r4 r5 r6 draw')
export const REL_FLDS = w('main other otherNum permission code')
export const CO_FLDS = w('coType website logo description shortDesc selling coFlags gross zips employees payrollStart payrollEnd staleNudge contact contactTitle mission activities checksIn checksOut founded target targetStart giftThanks')

export const NOTICE_DFTS = 'offer:d,need:d,tip:w,in:i,out:i,misc:d'
export const NOTICE_DFTS_CTTY = 'offer:n,need:n,tip:n,in:d,out:d,misc:d'
export const R_REGION_MAX = 3000000000

// The legal entity and its mailing address, printed on the electronic-statements disclaimer
export const CGF_LEGALNAME = 'Society to Benefit Everyone, Inc.'
export const CGF_POSTALADDR = 'PO Box 21, Ashfield, MA 01330'
