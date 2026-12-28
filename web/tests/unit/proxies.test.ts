import { describe, expect, it } from 'vitest'
import { proxiesErr } from '../../src/lib/proxies'
import { fmtDay, plain } from '../../src/lib/democracy'

describe('proxy choices', () => {
  it('need two different people', () => {
    expect(proxiesErr(5, 6)).toBeNull()
    for (const [a, b] of [[0, 6], [5, 0], [NaN, 6], [5, NaN]]) expect(proxiesErr(a, b)).toContain('both')
    expect(proxiesErr(5, 5)).toContain('different')
  })
})

describe('event text', () => {
  it('shows a day in the site\'s time zone', () => expect(fmtDay(1656820799)).toBe('Jul 2, 2022')) // 23:59:59 Eastern
  it('drops tags, keeps line breaks and a plain less-than', () => {
    expect(plain('<p>One &amp; <b>two</b></p><p>three<br/>four</p>')).toBe('One & two\nthree\nfour')
    expect(plain('if 2 < 3 &lt;b&gt;')).toBe('if 2 < 3 <b>')
  })
})
