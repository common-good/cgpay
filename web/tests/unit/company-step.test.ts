import { describe, expect, it } from 'vitest'
import { cleanSelling, companyErr } from '../../src/lib/company-validation'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fetchPublic, isPublicIp } from '../../src/lib/server/fetch-public'

const ok = { shortDesc: 'groceries', selling: 'food', employees: '4', gross: '85000', founded: '2020-05-01', staleNudge: '7' }

describe('company step fields', () => {
  it('keeps the selling lines PHP keeps, lowercased', () => {
    expect(cleanSelling(' Food \n\nCash\nrefund\nUSD in (cash)\nusd OUT\nnone\nGifts')).toEqual({ lines: ['food', 'gifts'] })
    expect(cleanSelling('cash')).toEqual({ error: 'Please say what you sell.' })
    expect('error' in cleanSelling('x'.repeat(26))).toBe(true)
  })

  it('checks the required fields and their ranges', () => {
    expect(companyErr(ok)).toBeNull()
    expect(companyErr({ ...ok, shortDesc: ' ' })).toMatch(/short description/)
    expect(companyErr({ ...ok, shortDesc: 'x'.repeat(36) })).toMatch(/limited to 35/)
    expect(companyErr({ ...ok, employees: '-1' })).toMatch(/employee count/)
    expect(companyErr({ ...ok, staleNudge: '366' })).toMatch(/0 to 365/)
    expect(companyErr({ ...ok, gross: '12.345' })).toMatch(/annual gross/)
    expect(companyErr({ ...ok, founded: '2020-02-30' })).toMatch(/not a valid date/)
    expect(companyErr({ ...ok, founded: '2999-01-01' })).toMatch(/out of range/)
  })
})

describe('fetching what a member names by URL', () => {
  it('takes only public addresses', () => {
    for (const ip of ['8.8.8.8', '151.101.1.69', '2606:4700::6810:84e5']) expect(isPublicIp(ip), ip).toBe(true)
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::7f00:1', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::a00:1', 'nonsense'])
      expect(isPublicIp(ip), ip).toBe(false)
  })

  it('never reaches a server on this machine, by address or by a name that resolves to it', async () => {
    const srv = createServer((_, res) => res.end('secret')).listen(0, '127.0.0.1')
    await new Promise(r => srv.once('listening', r))
    const port = (srv.address() as AddressInfo).port
    try {
      for (const u of [`http://127.0.0.1:${port}/`, `http://localhost:${port}/`, `http://[::ffff:127.0.0.1]:${port}/`]) expect(await fetchPublic(u), u).toBeNull()
    } finally { srv.close() }
  })
})
