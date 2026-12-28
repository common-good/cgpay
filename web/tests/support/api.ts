import Stripe from 'stripe'
import type { App } from '../steps/fixtures'
import { uidOf } from './accounts'
import { rowProblems } from './compare'
import { tableData } from './table'
import { phpQ } from './test-reset'

// Calls to the app's own JSON endpoints, and checks of what came back.
type Rows = Record<string, unknown>[]

// { errors: { code: 'x' } } becomes { 'errors.code': 'x' }, and { txs: [a, b] } also gives 'txs.length' (2) and 'txs.0.amount' ..., so a table can name any field.
function flat(o: Record<string, unknown>, prefix = ''): Record<string, unknown> {
  return Object.entries(o).reduce((m, [k, v]) => Array.isArray(v) ? { ...m, [prefix + k]: v, [`${prefix}${k}.length`]: v.length, ...flat({ ...v } as Record<string, unknown>, `${prefix}${k}.`) }
    : v && typeof v === 'object' ? { ...m, ...flat(v as Record<string, unknown>, `${prefix}${k}.`) } : { ...m, [prefix + k]: v }, {})
}

const E2E_STRIPE_SECRET = 'whsec_e2e' // STRIPE_IDENTITY_WEBHOOK_SECRET of the test server (playwright.config.ts)

// A call to one of the app's endpoints as PHP makes it (server to server, with the shared secret)
async function asPhp(app: App, path: string, data: object = {}) {
  const res = await app.page.request.post(`/api/${path}`, { headers: { 'x-cg-internal-token': process.env.PHP_SSO_SECRET ?? '' }, data })
  if (!res.ok()) throw new Error(`/api/${path} said ${res.status()} ${await res.text()}`)
  return await res.json()
}

export default {
  /** Post the row to /api/<path>, signed in as whoever the browser is; the reply is kept for the Then steps. */
  async post(app: App, path: string, table: { raw(): string[][] }) {
    const from = app.page.url(), headers: Record<string, string> = from.startsWith('http') ? { origin: new URL(from).origin } : {} // as a browser would
    const res = await app.page.request.post(`/api/${path}`, { data: tableData(table, 'row', app) as object, headers })
    app.reply = { http: res.status(), ...flat(await res.json().catch(() => ({}))) }
  },

  /**
   * Stripe's answer to who's identity check, as Stripe's webhook sends it (signed), with the row's status (verified,
   * requires_input, processing, canceled), and for verified the person found (first, last, dob, ssn), for requires_input
   * the error code. The test server's fake Stripe keeps it, so it is also the answer to a check the member starts later.
   */
  async stripeAnswers(app: App, who: string, table: { raw(): string[][] }) {
    const r = tableData(table, 'row', app) as Record<string, string>, uid = String(uidOf(who))
    const [year, month, day] = String(r.dob ?? '').split('-').map(Number)
    const session = { id: `vs_fake_${uid}`, object: 'identity.verification_session', status: r.status, metadata: { uid, site: new URL(process.env.PUBLIC_PHP_BASE_URL!).host },
      last_verification_report: `vr_${Date.now()}`, last_error: r.code ? { code: r.code, reason: `Stripe says ${r.code}.` } : null,
      verified_outputs: r.status === 'verified' ? { first_name: r.first, last_name: r.last, id_number: String(r.ssn), dob: { year, month, day } } : null }
    const payload = JSON.stringify({ id: `evt_${Date.now()}`, object: 'event', type: `identity.verification_session.${r.status}`, data: { object: session } })
    const res = await app.page.request.post('/api/stripe/identity', { headers: { 'content-type': 'application/json', 'stripe-signature': Stripe.webhooks.generateTestHeaderString({ payload, secret: E2E_STRIPE_SECRET }) }, data: payload })
    if (!res.ok()) throw new Error(`Stripe answers: the webhook said ${res.status()} ${await res.text()}`)
  },

  /** The test server's fake IRS (TIN Matching) does not answer, or answers again. */
  async irsDown(app: App, down: boolean) { await asPhp(app, 'tin/fake', { down }) },

  /** The daily IRS run (PHP's cron starts it), with every check waiting for it due now. */
  async irsDaily(app: App) {
    await phpQ()(`UPDATE tin_checks SET nextAt=0 WHERE uid BETWEEN ${uidOf('Abe')} AND ${uidOf('Ida')}`)
    app.reply = flat(await asPhp(app, 'tin/daily', { wait: true }))
  },

  /** PHP's hourly cron has node count the votes that have ended. */
  async countVotes(app: App) { app.reply = await asPhp(app, 'democracy/close') },

  /** Define a variable as a field of the last reply (named as in reply row:), to send in a later post. */
  setVarFromReply(app: App, name: string, field: string) {
    if (!app.reply || !(field in app.reply)) throw new Error(`var "${name}" is reply "${field}": the last reply has no ${field}.`)
    app.vars.set(name, app.reply[field])
  },

  /** The last reply has these fields (http, the HTTP status, and any field of the JSON, dotted for nested ones). */
  soReply(app: App, table: { raw(): string[][] }) {
    if (!app.reply) throw new Error('reply row: there is no reply yet. Use post "..." first.')
    const problems = rowProblems([app.reply] as Rows, [tableData(table, 'row', app)] as Rows, app)
    if (problems.length) throw new Error(`reply row: ${problems.join('; ')}`)
  }
}
