import { describe, it, expect } from 'vitest'
import {
  validateFullName, validateEmail, validatePhone, validateZip,
  validateAgreement, validateSignup,
  validateCode, validatePassword, validatePasswordConfirm
} from '../../src/lib/signup-validation'

describe('validateFullName', () => {
  it('rejects empty', () => { expect(validateFullName('')).not.toBeNull() })
  it('rejects whitespace only', () => { expect(validateFullName('   ')).not.toBeNull() })
  it('accepts a single name, as PHP does', () => { expect(validateFullName('Chris')).toBeNull() })
  it('rejects more than 100 letters and digits', () => { expect(validateFullName('a'.repeat(101))).not.toBeNull() })
  it('counts only letters and digits toward the limit', () => { expect(validateFullName('a '.repeat(100))).toBeNull() })
  it('accepts first + last', () => { expect(validateFullName('Chris Schwab')).toBeNull() })
  it('accepts middle name', () => { expect(validateFullName('Chris A Schwab')).toBeNull() })
})

describe('validateEmail', () => {
  it('rejects empty', () => { expect(validateEmail('')).not.toBeNull() })
  it('rejects no @', () => { expect(validateEmail('chris.example.com')).not.toBeNull() })
  it('rejects no domain', () => { expect(validateEmail('chris@')).not.toBeNull() })
  it('rejects no TLD', () => { expect(validateEmail('chris@example')).not.toBeNull() })
  it('accepts well-formed', () => { expect(validateEmail('chris@example.com')).toBeNull() })
  it('accepts plus-addressing', () => { expect(validateEmail('chris+test@example.com')).toBeNull() })
  // Each of these was checked against PHP's filter_var(FILTER_VALIDATE_EMAIL).
  it.each(['a..b@x.com', '.a@x.com', 'a.@x.com', 'a@-x.com', 'a@x-.com', 'a b@x.com', 'a@x..com', 'a@1.2.3.4', 'u\u00fc@x.com'])('rejects %s, as PHP does', e => { expect(validateEmail(e)).not.toBeNull() })
  it.each(['a@b.c', 'a@x.c0m', 'x@x.museum'])('accepts %s, as PHP does', e => { expect(validateEmail(e)).toBeNull() })
})

describe('validatePhone', () => {
  it('rejects empty', () => { expect(validatePhone('')).not.toBeNull() })
  it('rejects fewer than 10 digits', () => { expect(validatePhone('555-1234')).not.toBeNull() })
  it('accepts 10 digits bare', () => { expect(validatePhone('5551234567')).toBeNull() })
  it('accepts 10 digits with formatting', () => { expect(validatePhone('(555) 123-4567')).toBeNull() })
  it('accepts a leading 1 or +1', () => { expect(validatePhone('+1 555 123 4567')).toBeNull(); expect(validatePhone('1-555-123-4567')).toBeNull() })
  it('rejects a US number starting with 0 or 1', () => { expect(validatePhone('013-555-0199')).not.toBeNull() })
  it('rejects 11 digits without a leading 1', () => { expect(validatePhone('25551234567')).not.toBeNull() })
  it('rejects letters', () => { expect(validatePhone('555-CALL-NOW')).not.toBeNull() })
  it('accepts 10+ digits outside the US', () => { expect(validatePhone('+44 20 7946 0958', false)).toBeNull() })
})

describe('validateZip', () => {
  it('rejects empty when US', () => { expect(validateZip('')).not.toBeNull() })
  it('rejects 4-digit when US', () => { expect(validateZip('1234')).not.toBeNull() })
  it('accepts 5-digit when US', () => { expect(validateZip('02139')).toBeNull() })
  it('accepts ZIP+4 when US', () => { expect(validateZip('02139-1234')).toBeNull() })
  it('ignores spaces and punctuation, as PHP does', () => { expect(validateZip(' 021 39 ')).toBeNull() })
  it('accepts arbitrary when non-US', () => { expect(validateZip('M5V 3L9', false)).toBeNull() })
  it('still rejects empty when non-US', () => { expect(validateZip('', false)).not.toBeNull() })
})

describe('validateAgreement', () => {
  it('rejects unchecked', () => { expect(validateAgreement(false)).not.toBeNull() })
  it('accepts checked', () => { expect(validateAgreement(true)).toBeNull() })
})

describe('validateSignup', () => {
  const good = {
    fullName: 'Chris Schwab',
    email: 'chris@example.com',
    phone: '5551234567',
    zip: '02139',
    agreementAccepted: true
  }

  it('clean on a well-formed input', () => {
    expect(validateSignup(good)).toEqual({})
  })

  it('collects multiple errors', () => {
    const errs = validateSignup({ fullName: '', email: 'bad', phone: '', zip: '', agreementAccepted: false })
    expect(Object.keys(errs).sort()).toEqual(['agreementAccepted', 'email', 'fullName', 'phone', 'zip'])
  })

  it('skips US zip format when outsideUS', () => {
    const errs = validateSignup({ ...good, zip: 'M5V 3L9' }, false)
    expect(errs.zip).toBeUndefined()
  })
})

describe('validateCode', () => {
  it('rejects empty', () => { expect(validateCode('')).not.toBeNull() })
  it('rejects whitespace only', () => { expect(validateCode('   ')).not.toBeNull() })
  it('rejects fewer than 4 chars', () => { expect(validateCode('abc')).not.toBeNull() })
  it('accepts 4-char word code', () => { expect(validateCode('tree')).toBeNull() })
  it('accepts 6-digit numeric code', () => { expect(validateCode('123456')).toBeNull() })
  it('accepts code with surrounding whitespace', () => { expect(validateCode('  tree  ')).toBeNull() })
})

describe('validatePassword', () => {
  it('rejects empty', () => { expect(validatePassword('')).not.toBeNull() })
  it('rejects 7 chars', () => { expect(validatePassword('aB1!cde')).not.toBeNull() })
  it('accepts 8 chars of all four kinds', () => { expect(validatePassword('aB1!cdef')).toBeNull() })
  it('rejects a weak password', () => { expect(validatePassword('newpass99')).not.toBeNull() })
  it('accepts a long passphrase', () => { expect(validatePassword('a very long passphrase here')).toBeNull() })
  it('rejects a password leaning on a common word', () => { expect(validatePassword('Password123!')).not.toBeNull() })
  it('rejects a password leaning on the member\'s name', () => { expect(validatePassword('Zelda!2Phasezero', ['Zelda', 'Phasezero'])).not.toBeNull() })
  it('accepts a strong password', () => { expect(validatePassword('Tr0ub4dor&3xyz!')).toBeNull() })
})

describe('validatePasswordConfirm', () => {
  it('rejects empty confirm', () => { expect(validatePasswordConfirm('abc12345', '')).not.toBeNull() })
  it('rejects mismatch', () => { expect(validatePasswordConfirm('abc12345', 'abc12346')).not.toBeNull() })
  it('accepts match', () => { expect(validatePasswordConfirm('abc12345', 'abc12345')).toBeNull() })
})
