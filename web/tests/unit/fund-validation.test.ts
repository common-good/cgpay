import { describe, it, expect } from 'vitest'
import { acctErr, amount, cleanAcct, routingErr } from '../../src/lib/fund-validation'

// Expected values are what PHP's u\badAmount (with '>=0') and u\bankAcctOk return, run on a local checkout.
// The fund page makes an empty amount 0 before checking it, as formConnect_validate does.
describe('fund checks, as PHP makes them', () => {
  it('reads amounts as PHP does, and says what is wrong', () => {
    const cases: [string, number, string | null][] = [
      ['$1,000', 1000, null], [' 25.5 ', 25.5, null], ['', 0, null], ['none', 0, null], ['0.1', 0.1, null], ['.5', 0.5, null], ['1e3', 1000, null], ['+3', 3, null],
      ['abc', 0, 'The amount must be a number.'], ['1.234', 1.234, 'You have too many digits after the decimal point.'], ['-5', -5, 'The amount cannot be negative.']
    ]
    for (const [v, n, err] of cases) expect(amount(v, true), v).toEqual([n, err])
    expect(amount('-5')).toEqual([-5, null])
  })

  it('takes 9-digit routing numbers and 3 to 17 digit account numbers, ignoring dots, dashes and spaces', () => {
    expect(cleanAcct('2118-702.81 ')).toBe('211870281')
    for (const r of ['211870281', '987654321']) expect(routingErr(r)).toBeNull() // the server also looks it up in the bank list
    for (const r of ['21187028', '']) expect(routingErr(r)).not.toBeNull()
    for (const a of ['123', '12345678901234567']) expect(acctErr(a)).toBeNull()
    for (const a of ['12', '123456789012345678', '12a4']) expect(acctErr(a)).not.toBeNull()
  })
})
