import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CO_TYPES, coInput, validateCo } from '../../src/lib/signup-co'

const ok = { coType: '3', fullName: "Jan's Bakery", legalName: '', email: 'jb@example.com', zip: '01301', phone: '413-555-0198', selling: 'bread', founded: '2020-01-15', federalId: '04-3849283', sellCG: true, agreementAccepted: true }
const bad = (o: object) => Object.keys(validateCo(coInput({ ...ok, ...o })))

describe('the company form', () => {
  it('takes good answers', () => expect(bad({})).toEqual([]))
  it('names each field that is missing or wrong', () => {
    expect(bad({ coType: '0' })).toEqual(['coType']) // personal is not a company's type
    expect(bad({ coType: '99' })).toEqual(['coType'])
    expect(bad({ fullName: ' ', federalId: '123', founded: '2020-02-31', selling: '', agreementAccepted: 'yes' })).toEqual(['fullName', 'selling', 'founded', 'federalId', 'agreementAccepted'])
    expect(bad({ founded: '2999-01-01' })).toEqual(['founded'])
  })
  it('drops what is not text', () => expect(coInput({ fullName: { a: 1 }, code: 7 })).toMatchObject({ fullName: '', code: '' }))

  const defs = process.env.CG_DEFS_PATH || resolve(__dirname, '../../../../cg/cgmembers/rcredits/defs.inc')
  it.skipIf(!existsSync(defs))("lists PHP's kinds of company in PHP's order", () => {
    const list = /define\('CO_TYPES', t\('([^']*)'\)\)/.exec(readFileSync(defs, 'latin1'))![1].split(/, */)
    expect(['', ...list.slice(1)]).toEqual(CO_TYPES)
  })
})
