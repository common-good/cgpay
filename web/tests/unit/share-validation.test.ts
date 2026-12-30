import { describe, expect, it } from 'vitest'
import { backingAmt, crumbsPct } from '../../src/lib/share-validation'

describe('backing and crumbs checks', () => {
  it('backing: a listed or typed whole amount, at least $1', () => {
    expect(backingAmt(100, '')).toEqual([100, null])
    expect(backingAmt(-1, '$1,500')).toEqual([1500, null])
    for (const [c, a, msg] of [[-1, '', 'at least $1'], [-1, '0', 'at least $1'], [-1, '-5', 'negative'], [-1, '2.50', 'whole number'], [-1, 'lots', 'number'], [-1, '1e12', 'too big'], ['x', '', 'at least $1'], [undefined, undefined, 'at least $1']] as const)
      expect(backingAmt(c, a)[1], `${c} ${a}`).toContain(msg)
  })
  it('crumbs: 0 to 100 percent, to one digit', () => {
    expect(crumbsPct('1.5%')).toEqual([1.5, null])
    expect(crumbsPct('')).toEqual([0, null])
    expect(crumbsPct('100')).toEqual([100, null])
    for (const v of ['101', '-1', '0.55', 'some']) expect(crumbsPct(v)[1], v).toBeTruthy()
  })
})
