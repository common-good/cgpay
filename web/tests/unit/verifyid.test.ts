import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// The identity step: its field checks, and what saveVerify writes, against fakes for the database, PHP and the keys.
const dir = mkdtempSync(join(tmpdir(), 'photoids-'))
vi.mock('$app/environment', () => ({ dev: false }))
vi.mock('$env/dynamic/private', () => ({ env: { PHOTOID_DIR: dir } }))
let sanctioned = false
const calls: unknown[][] = []
vi.mock('../../src/lib/server/contact', () => ({ CGF_PHONE: '1', onSanctionsList: async () => sanctioned }))
vi.mock('../../src/lib/server/cry', () => ({ cry: (t: string, v: Buffer) => Buffer.concat([Buffer.from('`!' + t), v]) }))
vi.mock('../../src/lib/server/php-tell', () => ({ tellAdmin: async (m: string, topic: string) => { calls.push(['tell', topic, m]) } }))
let next: string | undefined = 'contact'
vi.mock('../../src/lib/server/acct-data', () => ({
  updateAcct: async (uid: number, f: object, by: number) => { calls.push(['update', uid, f, by]) },
  stepDone: async (uid: number, step: string) => { calls.push(['done', uid, step]); return next },
  addStep: async (uid: number, step: string) => { calls.push(['add', uid, step]) },
  setRisk: async (_c: unknown, uid: number, k: string, on: boolean) => { calls.push(['risk', uid, k, on]) },
  inTx: async (f: (c: unknown) => Promise<unknown>) => f({})
}))
const { dobErr, nyMidnight, ssnErr } = await import('../../src/lib/verifyid-validation')
const { saveVerify, verifyInput, verifyView } = await import('../../src/lib/server/verifyid')
const { checkSsn } = await import('../../src/lib/server/ssn-check')
const { mainQid } = await import('../../src/lib/server/acct-ids')
const { stepNum } = await import('../../src/lib/cg-defs')

const UID = 26742000017291
const acct = (o: object = {}) => ({ uid: UID, flags: 0n, steps: 0n, risks: 0n, floor: 0, activated: 0, state: 'MA', fullName: 'Bea Two', data: { task: 'person', stepsLeft: ['verifyid', 'contact'] }, ...o }) as never
const input = (b: object) => verifyInput({ method: 'ssn', legalName: 'Bea Two', dob: '1990-03-04', federalId: '123-45-6789', ...b })

describe('identity step', () => {
  beforeEach(() => { calls.length = 0; sanctioned = false; next = 'contact' })

  it('makes a birth date midnight in New York, in winter and in summer', () => {
    expect(nyMidnight('1990-01-04')).toBe(Date.UTC(1990, 0, 4, 5) / 1000)
    expect(nyMidnight('1990-07-04')).toBe(Date.UTC(1990, 6, 4, 4) / 1000)
    expect(nyMidnight('1990-02-30')).toBeNull()
    expect(nyMidnight('3/4/1990')).toBeNull()
  })

  it('checks the birth date and the SSN as PHP does', () => {
    const now = new Date('2026-12-06T12:00:00Z')
    expect(dobErr('1990-03-04', now)).toBeNull()
    expect(dobErr('1870-01-01', now)).toBe('That date is too early.')
    expect(dobErr('2027-10-01', now)).toBe('That date is too late.')
    expect(dobErr('', now)).toBe('That is not a valid date.')
    expect(ssnErr('123-45-6789')).toBeNull()
    expect(ssnErr('12345678')).toBe('That is not a valid social security number.')
  })

  it('saves the legal name, birth date and SSN, marks the step done, adds the ssn step and records the check', async () => {
    await saveVerify(acct(), 7, input({ legalName: ' Beatrice  Two ' }))
    expect(calls).toEqual([['update', UID, { legalName: 'Beatrice Two', dob: nyMidnight('1990-03-04'), federalId: '123456789' }, 7], ['done', UID, 'verifyid'],
      ['add', UID, 'ssn'], ['update', UID, { ssnData: { CGerror: 'No SSN check service.' } }, 7]])
  })

  it('adds no ssn step when this was the last step (as PHP)', async () => {
    next = undefined
    await saveVerify(acct(), 7, input({}))
    expect(calls.map(c => c[0])).toEqual(['update', 'done', 'update'])
  })

  it('on a passed check marks both steps done, and marks the birth date off when the records have none', async () => {
    const facts = { ssn: '123456789', legalName: 'Bea Two', fullName: 'Bea Two', dob: 1 }
    await checkSsn(acct(), facts, 7, async () => ({ ok: true }))
    expect(calls).toEqual([['update', UID, { ssnData: {} }, 7], ['done', UID, 'verifyid'], ['done', UID, 'ssn']])
    calls.length = 0
    await checkSsn(acct(), facts, 7, async () => ({ ok: true, dobUnknown: true }))
    expect(calls).toEqual([['update', UID, { ssnData: { CGerror: 'Cannot verify birthdate' } }, 7], ['risk', UID, 'dobOff', true], ['done', UID, 'verifyid'], ['done', UID, 'ssn']])
    calls.length = 0
    await checkSsn(acct(), facts, 7, async () => { throw new Error('down') })
    expect(calls).toEqual([])
  })

  it('saves a photo of an ID encrypted where PHP keeps it, and tells the staff', async () => {
    const jpeg = Buffer.from('fake jpeg')
    await saveVerify(acct(), 7, input({ method: 'id', federalId: '', idType: 'License', file: 'data:image/jpeg;base64,' + jpeg.toString('base64') }))
    expect(readFileSync(join(dir, mainQid(UID)))).toEqual(Buffer.concat([Buffer.from('`!S'), jpeg]))
    expect(calls).toEqual([['update', UID, { legalName: 'Bea Two', dob: nyMidnight('1990-03-04') }, 7], ['tell', 'verifyid', 'ID to verify (License, image/jpeg, 9 bytes)'], ['done', UID, 'verifyid']])
  })

  it('refuses bad input and writes nothing', async () => {
    for (const b of [{ federalId: '123' }, { dob: '1990-13-01' }, { method: 'id' }, { method: 'id', file: 'data:text/plain;base64,eA==' }]) {
      await expect(saveVerify(acct(), 7, input(b))).rejects.toThrow()
    }
    await expect(saveVerify(acct({ flags: 1n << 6n }), 7, input({}))).rejects.toThrow('company')
    expect(calls).toEqual([])
  })

  it('stops a legal name on the sanctions list and tells the staff', async () => {
    sanctioned = true
    await expect(saveVerify(acct(), 7, input({ legalName: 'Bad Guy' }))).rejects.toThrow('There is a problem with your account application')
    expect(calls).toEqual([['tell', 'criminal', 'Legal name flagged as criminal: Bad Guy']])
  })

  it('does not let a member redo the step once the SSN is verified, unless it is next', () => {
    expect(verifyView(acct())).toMatchObject({ legalName: 'Bea Two' })
    const ssnDone = 1n << BigInt(stepNum('ssn'))
    expect(verifyView(acct({ steps: ssnDone, data: { task: 'person', stepsLeft: ['contact'] } }))).toBeNull()
    expect(verifyView(acct({ steps: ssnDone }))).not.toBeNull()
  })
})
