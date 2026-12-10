import { describe, it, expect, beforeEach, vi } from 'vitest'
import Stripe from 'stripe'

// The Stripe SSN check: the name and birth date rules, what record() writes, and the client (in its E2E fake mode) and
// webhook, against an in-memory account.
const SECRET = 'whsec_unit'
vi.mock('$env/dynamic/private', () => ({ env: { E2E_FAKE_STRIPE: '1', STRIPE_IDENTITY_WEBHOOK_SECRET: SECRET } }))
vi.mock('$env/dynamic/public', () => ({ env: { PUBLIC_PHP_BASE_URL: 'http://localhost/cg/cgmembers' } }))
vi.mock('../../src/lib/server/cgconf', () => ({ stripePublicKey: () => 'pk_test' }))
const calls: unknown[][] = []
let secure: Record<string, unknown> = {}
vi.mock('../../src/lib/server/php-tell', () => ({ tellAdmin: async (m: string, topic: string) => { calls.push(['tell', topic, m]) } }))
vi.mock('../../src/lib/server/acct-data', () => ({
  inTx: async (f: (c: unknown) => Promise<unknown>) => f({}),
  secureField: async (_uid: number, k: string) => secure[k],
  updateAcct: async (uid: number, f: Record<string, unknown>) => { calls.push(['update', uid, Object.keys(f)]); if ('ssnData' in f) secure.ssnData = f.ssnData },
  stepDone: async (uid: number, step: string) => { calls.push(['done', uid, step]); return 'contact' },
  addStep: async (uid: number, step: string) => { calls.push(['add', uid, step]) },
  getAcct: async (uid: number) => uid === UID ? acct() : undefined
}))
const { nameErr, outcome, record, pending, unchecked } = await import('../../src/lib/server/ssn-check')
const { BadSignature, checkNow, startCheck, webhook } = await import('../../src/lib/server/stripe-identity')

const UID = 26742000017291, SITE = 'localhost'
const acct = () => ({ uid: UID, flags: 0n, steps: 0n, risks: 0n, floor: 0, activated: 0, state: 'MA', fullName: 'Bea Two', data: { legalName: 'Beatrice Ann Two' } }) as never
const check = (o: object = {}) => ({ id: 'vs_1', status: 'open', at: 1, given: '1990-03-04', ssn4: '6789', tries: 0, ...o })
const verified = (o: object = {}) => ({ id: 'vs_1', status: 'verified', metadata: { uid: String(UID), site: SITE }, last_verification_report: 'vr_1',
  verified_outputs: { first_name: 'Beatrice', last_name: 'Two', id_number: '6789', dob: { day: 4, month: 3, year: 1990 } }, ...o })
const failed = (report: string, code = 'id_number_mismatch') => ({ id: 'vs_1', status: 'requires_input', metadata: { uid: String(UID), site: SITE }, last_verification_report: report, last_error: { code, reason: 'No match.' } })
const signed = (o: object, type = 'identity.verification_session.verified') => {
  const payload = JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object: o } })
  return [payload, Stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET })] as const
}

describe('Stripe SSN check', () => {
  beforeEach(() => { calls.length = 0; secure = {} })

  it('matches the verified name to the account name or legal name, as PHP did', () => {
    expect(nameErr('Bea', 'Two', 'Bea Two', 'Bea Two')).toBeNull()
    expect(nameErr('Beatrice Ann', 'Two', 'Bea Two', 'Beatrice Ann Two')).toBeNull()
    expect(nameErr('Ann', 'Two', 'Bea Two', 'Beatrice Ann Two')).toBeNull() // a middle name
    expect(nameErr('Bea', 'Garcia Two', 'Bea Two', 'Bea Two')).toBeNull() // one of several last names
    expect(nameErr('Bea', 'Two', 'Bea Two, Jr.', 'Bea Two Jr')).toBeNull() // a suffix is not the last name
    expect(nameErr('Bea', 'Three', 'Bea Two', 'Bea Two')).toBe('Last name does not match.')
    expect(nameErr('B', 'Two', 'Bea Two', 'Bea Two')).toBe('First name does not match.')
  })

  it('reads a session: verified, or a mismatch of name, birth date or SSN; a failure counts once per attempt', () => {
    expect(outcome(verified(), check(), 'Bea Two', 'Beatrice Two')).toMatchObject({ status: 'verified', name: 'Beatrice Two', dob: '1990-03-04', report: 'vr_1' })
    expect(outcome(verified(), check({ given: '1990-03-05' }), 'Bea Two', 'Beatrice Two')).toMatchObject({ status: 'mismatch', error: 'bad birthdate' })
    expect(outcome(verified({ verified_outputs: { first_name: 'Bea', last_name: 'Two', id_number: '1234' } }), check({ given: '' }), 'Bea Two', 'Bea Two'))
      .toMatchObject({ status: 'mismatch', error: 'SSN does not match.' })
    expect(outcome(verified({ verified_outputs: { first_name: 'Bea', last_name: 'Two', id_number: '123456789' } }), check({ given: '' }), 'Bea Two', 'Bea Two'))
      .toMatchObject({ status: 'verified' }) // should Stripe ever give all 9 digits, the last 4 are compared
    const o = outcome(failed('vr_2'), check({ report: 'vr_1', tries: 1 }), 'Bea Two', 'Bea Two')
    expect(o).toMatchObject({ status: 'failed', tries: 2, code: 'id_number_mismatch', error: 'No match.', report: 'vr_2' })
    expect(outcome(failed('vr_2'), o, 'Bea Two', 'Bea Two').tries).toBe(2)
    expect(outcome({ id: 'vs_1', status: 'requires_input', last_error: null }, check(), 'Bea Two', 'Bea Two').status).toBe('open')
    expect(Object.values(outcome({ id: 'vs_1', status: 'requires_input', last_error: null }, check(), 'Bea Two', 'Bea Two'))).not.toContain(undefined) // no report yet
    expect(outcome({ id: 'vs_1', status: 'processing' }, check(), 'Bea Two', 'Bea Two').status).toBe('processing')
    expect(outcome({ id: 'vs_1', status: 'canceled' }, check(), 'Bea Two', 'Bea Two')).toMatchObject({ status: 'canceled', error: 'The check was canceled.' })
  })

  it('records a verified check: the birth date from Stripe (the SSN is the typed one), both steps done, no error left; then nothing more', async () => {
    secure.ssnData = { CGerror: 'old reason', stripe: check() }
    expect(await record(verified(), acct())).toMatchObject({ status: 'verified' })
    expect(calls).toEqual([['update', UID, ['ssnData', 'dob']], ['done', UID, 'verifyid'], ['done', UID, 'ssn']])
    expect(secure.ssnData).toEqual({ stripe: expect.objectContaining({ status: 'verified', name: 'Beatrice Two', dob: '1990-03-04' }) })
    expect(JSON.stringify(secure.ssnData)).not.toContain('123456789')
    calls.length = 0
    expect(await record(verified(), acct())).toMatchObject({ status: 'verified' })
    expect(calls).toEqual([])
  })

  it('records a failure or a mismatch for the staff, and ignores sessions that are not the member\'s current check', async () => {
    secure.ssnData = { stripe: check() }
    expect(await record(failed('vr_1'), acct())).toMatchObject({ status: 'failed', tries: 1 })
    expect(secure.ssnData).toMatchObject({ CGerror: 'No match.' })
    expect(await record(verified({ verified_outputs: { first_name: 'Al', last_name: 'Smith', id_number: '123456789' } }), acct())).toMatchObject({ status: 'mismatch' })
    expect(calls.at(-1)).toEqual(['tell', 'verifyid', 'Stripe identity check: Last name does not match.'])
    expect(secure.ssnData).toMatchObject({ CGerror: 'Last name does not match.' })
    calls.length = 0
    expect(await record(verified({ id: 'vs_other' }), acct())).toBeNull()
    expect(await record(verified({ metadata: { uid: '1' } }), acct())).toBeNull()
    expect(calls).toEqual([])
  })

  it('while Stripe is processing, marks the identity step done and leaves the ssn step for last', async () => {
    await pending(UID)
    expect(calls).toEqual([['done', UID, 'verifyid'], ['add', UID, 'ssn']])
  })

  it('records a typed SSN as not checked, keeping Stripe\'s reason, and tells the staff', async () => {
    secure.ssnData = { CGerror: 'No match.', stripe: check({ status: 'failed' }) }
    await unchecked(acct(), true)
    expect(secure.ssnData).toMatchObject({ CGerror: 'No match.' })
    expect(calls.at(-1)).toEqual(['tell', 'verifyid', 'SSN not verified (No match.); the member typed it in'])
    secure.ssnData = undefined
    calls.length = 0
    await unchecked(acct(), false)
    expect(secure.ssnData).toEqual({ CGerror: 'No SSN check service.' })
    expect(calls).toEqual([['update', UID, ['ssnData']]])
  })

  it('opens a check, reuses it while open, and stops after three failed tries or once verified', async () => {
    expect(await startCheck(acct(), { dob: '1990-03-04', ssn4: '6789' }, { federalId: '123456789' })).toEqual({ secret: `vs_fake_${UID}_secret`, key: '' })
    expect(calls.at(-1)).toEqual(['update', UID, ['federalId', 'ssnData']]) // what the member typed goes with the check that compares it
    expect(secure.ssnData).toMatchObject({ stripe: { id: `vs_fake_${UID}`, status: 'open', given: '1990-03-04', ssn4: '6789', tries: 0 } })
    await startCheck(acct(), { dob: '1990-03-05', ssn4: '6789' })
    expect(secure.ssnData).toMatchObject({ stripe: { id: `vs_fake_${UID}`, given: '1990-03-05', tries: 0 } })
    secure.ssnData = { stripe: check({ id: `vs_fake_${UID}`, status: 'processing' }) }
    await webhook(...signed(verified({ id: `vs_fake_${UID}`, status: 'processing' }), 'identity.verification_session.processing'))
    calls.length = 0
    expect(await startCheck(acct(), { dob: '1990-03-04', ssn4: '1111' }, { federalId: '999991111' })).toEqual({ secret: '', key: '' }) // Stripe has the answers already
    expect(calls.filter(c => c[0] === 'update')).toEqual([]) // so another SSN typed now is not saved
    expect(secure.ssnData).toMatchObject({ stripe: { id: `vs_fake_${UID}`, status: 'processing' } })
    secure.ssnData = { stripe: check({ id: `vs_fake_${UID}`, status: 'failed', tries: 3 }) }
    await expect(startCheck(acct(), { dob: '1990-03-04', ssn4: '6789' })).rejects.toThrow('Stripe could not verify you')
    secure.ssnData = { stripe: check({ status: 'verified' }) }
    await expect(startCheck(acct(), { dob: '1990-03-04', ssn4: '6789' })).rejects.toThrow('already verified')
  })

  it('takes a webhook call only with a good signature, and records the session it names', async () => {
    await expect(webhook('{}', null)).rejects.toThrow(BadSignature)
    const [payload, sig] = signed(verified({ id: `vs_fake_${UID}` }))
    await expect(webhook(payload.replace('Two', 'Too'), sig)).rejects.toThrow(BadSignature)
    secure.ssnData = { stripe: check({ id: `vs_fake_${UID}` }) }
    await webhook(...signed(verified({ id: `vs_fake_${UID}`, metadata: { uid: String(UID), site: 'pay.elsewhere' } })))
    await webhook(...signed(verified({ id: `vs_fake_${UID}` }), 'customer.created'))
    expect(calls).toEqual([])
    await webhook(payload, sig)
    expect(secure.ssnData).toMatchObject({ stripe: { status: 'verified' } })
    expect(calls.map(c => c[0])).toEqual(['update', 'done', 'done'])
    expect(await checkNow(acct())).toMatchObject({ status: 'verified' })
  })
})
