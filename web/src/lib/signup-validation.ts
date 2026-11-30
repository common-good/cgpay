// Pure validators for the sign-up form, run in the browser and again by /api/signup. The rules follow PHP's
// (u\badName, emailOkay, u\badPhone, u\badZip, u\okPass), so a form that passes here passes there; uniqueness,
// the criminal-name check and anti-abuse stay on the PHP side. Each field has its own validator, so a page
// that asks for only some of the fields can check just those.

import { pwScore, PW_MIN_SCORE } from './pw-score'

export type SignupInput = {
  fullName: string
  email: string
  phone: string
  zip: string
  country?: number
  agreementAccepted: boolean
}

export type FieldErrors = Partial<Record<keyof SignupInput, string>>

// What PHP's FILTER_VALIDATE_EMAIL accepts, for plain addresses: dot-separated atoms before the @, and
// letter-or-digit-edged domain labels with a top-level domain that is not all digits.
const ATOM = "[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+"
const LABEL = '[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?'
const EMAIL_RE = new RegExp(`^${ATOM}(?:\\.${ATOM})*@(?:${LABEL}\\.)+(?=[A-Za-z0-9-]*[A-Za-z-])${LABEL}$`)
const US_ZIP_RE = /^\d{5}(-\d{4})?$/
const NAME_MAX = 100 // USERNAME_MAX_LENGTH, for the name PHP makes from the full name (its letters and digits)

export function validateFullName(v: string): string | null {
  const name = v.trim()
  if (!name) return 'Please enter your full name.'
  if (name.replace(/[^\p{L}\p{N}]/gu, '').length > NAME_MAX) return `That name is too long: it must be ${NAME_MAX} characters or less.`
  return null
}

export function validateEmail(v: string): string | null {
  const email = v.trim()
  if (!email) return 'Please enter your email address.'
  if (!EMAIL_RE.test(email)) return 'That is not a valid email address.'
  return null
}

// US: 10 digits after an optional 1 or +1, not starting with 0 or 1 (PHP's fmtPhone). Elsewhere: at least 10 digits.
export function validatePhone(v: string, isUS: boolean = true): string | null {
  if (!v.trim()) return 'Please enter your phone number.'
  if (!isUS) return v.replace(/\D/g, '').length < 10 ? 'Please enter your full phone number.' : null
  const n = v.replace(/[() .\/-]/g, '').replace(/^\+?1/, '')
  if (!/^[2-9]\d{9}$/.test(n)) return 'That is not a proper phone number.'
  return null
}

export function validateZip(v: string, isUS: boolean = true): string | null {
  const zip = v.replace(/[^A-Za-z0-9-]/g, '') // what PHP strips before checking
  if (!zip) return 'Please enter your ZIP code.'
  if (isUS && !US_ZIP_RE.test(zip)) return 'That is not a valid US ZIP code.'
  return null
}

export function validateAgreement(accepted: boolean): string | null {
  return accepted ? null : 'You must agree to continue.'
}

export function validateCode(v: string): string | null {
  const code = v.trim()
  if (!code) return 'Please enter the code we emailed you.'
  if (code.length < 4) return 'That code looks too short.'
  return null
}

const MIN_PASSWORD_LEN = 8
/** @param avoid: the member's own words (pwAvoid: name parts, the email's local part), which count as one character each */
export function validatePassword(v: string, avoid: string[] = []): string | null {
  if (!v) return 'Please choose a password.'
  if ([...v].length < MIN_PASSWORD_LEN) return `Password must be at least ${MIN_PASSWORD_LEN} characters.`
  if (pwScore(v, avoid) < PW_MIN_SCORE) return 'You need to choose a password that is harder to guess. Mix capitals, small letters, digits and punctuation, and avoid common words and your name.'
  return null
}

export function validatePasswordConfirm(password: string, confirm: string): string | null {
  if (!confirm) return 'Please confirm your password.'
  if (confirm !== password) return 'Passwords do not match.'
  return null
}

/** Run every validator; returns {} when the form is clean. */
export function validateSignup(input: SignupInput, isUS: boolean = true): FieldErrors {
  const errors: FieldErrors = {}
  const fullName = validateFullName(input.fullName)
  if (fullName) errors.fullName = fullName
  const email = validateEmail(input.email)
  if (email) errors.email = email
  const phone = validatePhone(input.phone, isUS)
  if (phone) errors.phone = phone
  const zip = validateZip(input.zip, isUS)
  if (zip) errors.zip = zip
  const agreement = validateAgreement(input.agreementAccepted)
  if (agreement) errors.agreementAccepted = agreement
  return errors
}
