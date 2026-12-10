// Stripe Identity, for the SSN check of the identity step: node starts an id_number VerificationSession, the member types
// name, birth date and SSN into Stripe's screen (Stripe.js on the identity page, also in the store app's WebView), and the
// outcome comes back both when the screen closes (the page asks, checkNow) and by Stripe's webhook (/api/stripe/identity);
// ssn-check.ts records it. Settings (never in the repo): STRIPE_IDENTITY_KEY, a restricted key that can write Identity
// sessions and read recent detailed results (only such a key reads the SSN back), and STRIPE_IDENTITY_WEBHOOK_SECRET.
// Every env in test mode gets every test-mode event, so a session carries its env's host (metadata.site) and others are ignored.

import Stripe from 'stripe'
import { env } from '$env/dynamic/private'
import { env as pub } from '$env/dynamic/public'
import { getAcct, type Acct, type Data } from './acct-data'
import { stripePublicKey } from './cgconf'
import { MAX_TRIES, currentCheck, newCheck, record, type IdSession } from './ssn-check'
import { StepError } from './steps'

type Session = IdSession & { client_secret?: string | null }
type Sessions = {
  create(p: { type: 'id_number', metadata: Record<string, string> }): Promise<Session>
  retrieve(id: string, p?: { expand: string[] }): Promise<Session>
}
const EXPAND = ['verified_outputs.id_number', 'verified_outputs.dob']
const EVENTS = ['verified', 'requires_input', 'processing', 'canceled'].map(k => `identity.verification_session.${k}`)
export const NO_TRIES = 'Stripe could not verify you. Type your social security number below instead.'

// E2E runs (E2E_FAKE_STRIPE=1, never in production): sessions live in memory, and a signed test event sets one's outcome,
// also ahead of the session (armed, while the member has no check yet): the next one created takes it
const fake = () => env.E2E_FAKE_STRIPE === '1' && process.env.NODE_ENV !== 'production'
const fakes = new Map<string, Session & { armed?: boolean }>()
const fakeSessions: Sessions = {
  create: async ({ metadata }) => {
    const id = `vs_fake_${metadata.uid}`
    const old = fakes.get(id)
    fakes.set(id, { ...old?.armed ? old : { status: 'requires_input' }, armed: false, id, metadata, client_secret: `${id}_secret` })
    return fakes.get(id)!
  },
  retrieve: async id => fakes.get(id) ?? { id, status: 'requires_input' }
}

let real: Sessions | null = null
const sessions = () => fake() ? fakeSessions : real ??= new Stripe(env.STRIPE_IDENTITY_KEY!).identity.verificationSessions as unknown as Sessions
const site = () => pub.PUBLIC_PHP_BASE_URL ? new URL(pub.PUBLIC_PHP_BASE_URL).host : ''

export const checkOn = () => !!env.STRIPE_IDENTITY_KEY || fake()

/**
 * The client secret Stripe's screen needs: of the member's open check, or of a new one; none if Stripe already has the
 * member's answers. given: the birth date (YYYY-MM-DD) and SSN's last 4 the member typed, for record() to compare; save: what
 * the member typed, saved only with a check opened for it.
 */
export async function startCheck(a: Acct, given: { dob: string, ssn4: string }, save: Data = {}, by = a.uid) {
  const cur = await currentCheck(a.uid)
  if (cur?.status === 'verified') throw new StepError('Your identity is already verified.')
  const tries = (cur?.tries ?? 0) + (cur?.status === 'mismatch' ? 1 : 0)
  if (tries >= MAX_TRIES) throw new StepError(NO_TRIES)
  if (cur && ['open', 'failed', 'processing'].includes(cur.status)) {
    const s = await sessions().retrieve(cur.id)
    if (s.status === 'processing' || s.status === 'verified') return { secret: '', key: '' } // Stripe has the answers: the page asks how it went (checkNow)
    if (s.status === 'requires_input' && s.client_secret) {
      await newCheck(a.uid, cur.id, given, cur, save, by)
      return { secret: s.client_secret, key: fake() ? '' : stripePublicKey() }
    }
  }
  const s = await sessions().create({ type: 'id_number', metadata: { uid: String(a.uid), site: site() } })
  await newCheck(a.uid, s.id, given, { tries }, save, by)
  return { secret: s.client_secret!, key: fake() ? '' : stripePublicKey() }
}

export async function checkNow(a: Acct) {
  const cur = await currentCheck(a.uid)
  return cur ? record(await sessions().retrieve(cur.id, { expand: EXPAND }), a) : null
}

export class BadSignature extends Error {}

// The event's own copy of the session lacks the verified outputs (they must be expanded), so it is asked for again
export async function webhook(raw: string, sig: string | null) {
  const secret = env.STRIPE_IDENTITY_WEBHOOK_SECRET
  let e: Stripe.Event
  try {
    if (!secret || !sig) throw new Error('no secret or signature')
    e = Stripe.webhooks.constructEvent(raw, sig, secret)
  } catch (er) {
    throw new BadSignature(er instanceof Error ? er.message : String(er))
  }
  if (!EVENTS.includes(e.type)) return
  const s = e.data.object as unknown as Session
  if (s.metadata?.site !== site()) return
  if (fake()) fakes.set(s.id, { ...fakes.get(s.id), ...s, armed: !await currentCheck(Number(s.metadata.uid)) })
  const a = await getAcct(Number(s.metadata.uid))
  if (a) await record(await sessions().retrieve(s.id, { expand: EXPAND }), a)
}
