import { describe, it, expect } from 'vitest'
import { CA_COUNTRY_ID, badZip, normalizeCase, parseAddr, poAddress, tenure } from '../../src/lib/contact-validation'

// Expected values are what PHP's own functions return (u\parseAddr, u\badZip, u\normalizeCase, u\poAddress, w\tenure), run on a local checkout.
describe('contact checks, as PHP makes them', () => {
  it('splits a mailing address into street, city, state and zip', () => {
    expect(parseAddr('2 Elm St., Amherst, MA 01002')).toEqual(['2 Elm St.', 'Amherst', 'MA', '01002'])
    expect(parseAddr('PO Box 5, Ashfield, ma 01330')).toEqual(['PO Box 5', 'Ashfield', 'MA', '01330'])
    expect(parseAddr('1 A St, B, Ontario')).toEqual(['1 A St', 'B', 'ER', ''])
    expect(parseAddr('x/y/z 01002')).toEqual(['x', 'y', 'ER', '01002'])
    expect(parseAddr('just a street')).toEqual(['', '', '', 'just a street'])
    expect(parseAddr('7 C Ave, Town, MA 01002 US')).toEqual(['7 C Ave', 'Town', 'MA', '01002'])
    expect(parseAddr('5 B Rd, Greenfield, 01301')).toEqual(['', '5 B Rd', 'Greenfield', '01301']) // PHP leaves the state " Greenfield"
  })

  it('takes a US zip of 5 digits and maybe 4 more, and a Canadian postal code', () => {
    for (const z of ['01002', '01002-1234']) expect(badZip(z)).toBeNull()
    for (const z of ['0100', 'ab', '', '01002 1234']) expect(badZip(z)).not.toBeNull()
    for (const z of ['K1A 0B1', 'K1A0B1']) expect(badZip(z, CA_COUNTRY_ID)).toBeNull()
    expect(badZip('D1A 0B1', CA_COUNTRY_ID)).not.toBeNull()
  })

  it('capitalizes a value typed all in one case, and leaves mixed case alone', () => {
    expect(['2 elm st.', 'BEA TWO', 'McDonald', 'POB 5', '', "o'neil\tx"].map(normalizeCase)).toEqual(['2 Elm St.', 'Bea Two', 'McDonald', 'POB 5', '', "O'neil\tX"])
  })

  it('knows a post office box', () => {
    expect(['PO Box 5', 'pob 5', '5 Boxer Rd', '1 Main St', 'Post box 2'].map(poAddress)).toEqual([true, true, false, false, true])
  })

  it('counts months at the address, and wants some', () => {
    expect(tenure('2', '3')).toEqual([27, null])
    expect(tenure('', '4')).toEqual([4, null])
    expect(tenure('1.5', '')).toEqual([18, null])
    for (const [y, m] of [['0', '0'], ['x', '1']]) expect(tenure(y, m)[0]).toBeNull()
  })
})
