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
let stripeOn = false, cur: object | undefined, answer: object | null = null
vi.mock('../../src/lib/server/ssn-check', () => ({
  MAX_TRIES: 3, currentCheck: async () => cur,
  pending: async (uid: number) => { calls.push(['pending', uid]) }, unchecked: async (_a: unknown, service: boolean) => { calls.push(['unchecked', service]) }
}))
vi.mock('../../src/lib/server/stripe-identity', () => ({
  NO_TRIES: 'Type it instead.', checkOn: () => stripeOn, checkNow: async () => answer,
  startCheck: async (a: { data: { legalName: string } }, given: object, save: object, by: number) => { calls.push(['start', a.data.legalName, given, save, by]); return { secret: 's', key: 'k' } }
}))
const { dobErr, nyMidnight, ssnErr } = await import('../../src/lib/verifyid-validation')
const { checkVerify, saveVerify, startVerify, verifyInput, verifyView } = await import('../../src/lib/server/verifyid')
const { mainQid } = await import('../../src/lib/server/acct-ids')
const { stepNum } = await import('../../src/lib/cg-defs')

const UID = 26742000017291
const acct = (o: object = {}) => ({ uid: UID, flags: 0n, steps: 0n, risks: 0n, floor: 0, activated: 0, state: 'MA', fullName: 'Bea Two', data: { task: 'person', stepsLeft: ['verifyid', 'contact'] }, ...o }) as never
const input = (b: object) => verifyInput({ method: 'ssn', legalName: 'Bea Two', dob: '1990-03-04', federalId: '123-45-6789', ...b })

describe('identity step', () => {
  beforeEach(() => { calls.length = 0; sanctioned = false; next = 'contact'; stripeOn = false; cur = undefined; answer = null })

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
      ['add', UID, 'ssn'], ['unchecked', false]])
  })

  it('adds no ssn step when this was the last step (as PHP)', async () => {
    next = undefined
    await saveVerify(acct(), 7, input({}))
    expect(calls.map(c => c[0])).toEqual(['update', 'done', 'unchecked'])
  })

  it('with the Stripe check on, takes a typed SSN only after a try, and records it as not checked by Stripe', async () => {
    stripeOn = true
    await expect(saveVerify(acct(), 7, input({}))).rejects.toThrow('Verify with Stripe first')
    cur = { id: 'vs_1', status: 'failed', tries: 1 }
    await saveVerify(acct(), 7, input({}))
    expect(calls.map(c => c[0])).toEqual(['update', 'done', 'add', 'unchecked'])
    expect(calls.at(-1)).toEqual(['unchecked', true])
  })

  it('saves the legal name, birth date and SSN, then opens the Stripe check with the birth date and the SSN\'s last 4', async () => {
    await expect(startVerify(acct(), 7, input({}))).rejects.toThrow('Type your social security number')
    stripeOn = true
    expect(await startVerify(acct(), 7, input({ legalName: 'Beatrice Two' }))).toEqual({ secret: 's', key: 'k' })
    expect(calls).toEqual([['start', 'Beatrice Two', { dob: '1990-03-04', ssn4: '6789' }, { legalName: 'Beatrice Two', dob: nyMidnight('1990-03-04'), federalId: '123456789' }, 7]])
    calls.length = 0
    await expect(startVerify(acct(), 7, input({ federalId: '12345' }))).rejects.toThrow('not a valid social security number')
    calls.length = 0
    await expect(startVerify(acct(), 7, input({ dob: '' }))).rejects.toThrow('not a valid date')
    expect(calls).toEqual([])
  })

  it('says how the Stripe check stands: done when verified or processing (the ssn step then waits), else why and whether to try again', async () => {
    expect(await checkVerify(acct())).toEqual({ status: 'none' })
    answer = { status: 'verified', tries: 0 }
    expect(await checkVerify(acct())).toEqual({ status: 'verified', done: true })
    answer = { status: 'processing', tries: 0 }
    expect(await checkVerify(acct())).toEqual({ status: 'processing', done: true })
    expect(calls).toEqual([['pending', UID]])
    answer = { status: 'failed', tries: 1, error: 'No match.' }
    expect(await checkVerify(acct())).toEqual({ status: 'failed', error: 'No match.', retry: true })
    answer = { status: 'failed', tries: 3, error: 'No match.' }
    expect(await checkVerify(acct())).toEqual({ status: 'failed', error: 'No match. Type it instead.', retry: false })
    answer = { status: 'mismatch', tries: 2, error: 'Last name does not match.' }
    expect(await checkVerify(acct())).toMatchObject({ status: 'mismatch', error: expect.stringMatching(/^Stripe verified someone.*Type it instead\.$/), retry: false })
    answer = { status: 'open', tries: 0 }
    expect(await checkVerify(acct())).toEqual({ status: 'open', retry: true })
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

  it('does not let a member redo the step once the SSN is verified, unless it is next', async () => {
    expect(await verifyView(acct())).toMatchObject({ legalName: 'Bea Two', stripe: false, tried: false })
    const ssnDone = 1n << BigInt(stepNum('ssn'))
    expect(await verifyView(acct({ steps: ssnDone, data: { task: 'person', stepsLeft: ['contact'] } }))).toBeNull()
    expect(await verifyView(acct({ steps: ssnDone }))).not.toBeNull()
  })
})
