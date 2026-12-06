import type { APIRequestContext } from '@playwright/test'
import { reset, keepCopy, phpQ, type Q } from './test-reset'
import * as ops from './test-ops'

// Client for the PHP cgmembers "test" API endpoint (testops() in
// cgmembers/rcredits/forms/api.inc). It refuses to run on production/stage.
//
// Ops: initialize (reset to the default test accounts), update (users table
// only), insert ("txs" or "tx_requests", between test accounts), rows, signups and clearSignups (accounts made by signing up), mfaOn, noPhoto, passcode, demo. Same protocol the old app's tests used.
// Node does initialize, rows, clearSignups, signups, mfaOn, noPhoto, demo, relate, passcode and the inserts itself (test-reset.ts, test-ops.ts) when it can reach the DB as PHP does; TEST_OPS=php leaves them to PHP.
const API = (process.env.TEST_API_URL ?? 'http://localhost/cg/cgmembers/api/').replace(/\/?$/, '/')

// Must match the format fixVersion() in cgmembers/rcredits/forms/api.inc accepts.
// Bump this when a PHP code path adds a new `+$version >= N` gate the tests need
// to exercise. Grep cgmembers for `$version >=` or `+$version` to find current gates.
const DEFAULT_TEST_API_VERSION = '40206'
const API_VERSION = process.env.TEST_API_VERSION ?? DEFAULT_TEST_API_VERSION

let loggedVersion = false

export class TestDb {
  constructor(private request: APIRequestContext) {}

  private async post(op: string, args: Record<string, string> = {}) {
    if (!loggedVersion) {
      console.log(`[test-db] using PHP test API version ${API_VERSION} (override with TEST_API_VERSION)`)
      loggedVersion = true
    }
    const res = await this.request.post(API + 'test', { form: { version: API_VERSION, op, ...args } })
    if (!res.ok()) throw new Error(`test endpoint "${op}" failed: HTTP ${res.status()} ${await res.text()}`)
    const text = await res.text()
    // exitJson returns JSON; exitJust (errors) may not. Surface anything that isn't ok.
    try {
      const json = JSON.parse(text)
      if (json && json.ok === 0) throw new Error(`test endpoint "${op}" refused: ${text}`)
      return json
    } catch (e) {
      if (e instanceof SyntaxError) throw new Error(`test endpoint "${op}" returned non-JSON: ${text.slice(0, 200)}`)
      throw e
    }
  }

  // Node does the op when it can reach the DB as PHP does, else PHP.
  private via<T>(node: (q: Q) => Promise<T>, op: string, args?: Record<string, string>): Promise<T> { const q = phpQ(); return q ? node(q) : this.post(op, args) }

  /** Reset the test accounts to the defaults: node does it once PHP has made them. */
  async initialize() {
    if (phpQ() && await reset()) return
    await this.post('initialize')
    await keepCopy()
  }

  /** Update rows of the users table, or the app_tokens table (by uid: all that member's tokens). Each row must include uid. */
  update(table: 'users' | 'app_tokens', rows: Record<string, unknown>[]) {
    return this.post('update', { table, keyedValues: JSON.stringify(rows) })
  }

  /** Add transactions or invoices between test accounts, made the way the PHP features make them (txs: uid1, uid2, amt, for1, for2; tx_requests: payer, payee, amount, purpose). */
  insert(table: 'txs' | 'tx_requests', rows: Record<string, unknown>[]) {
    const args = { table, keyedValues: JSON.stringify(rows) }
    return this.via(q => (table === 'txs' ? ops.insertTxs : ops.insertRequests)(q, rows), 'insert', args)
  }

  /** Relate test accounts: each row has main, other and permission (a name like "manage"). Initialize removes them again. */
  relate(rows: Record<string, unknown>[]) { return this.via(q => ops.relate(q, rows), 'relate', { rows: JSON.stringify(rows) }) }

  /** All the test accounts' records in a table (txs, tx_requests, grants, app_tokens, app_migrations, users without its encrypted columns, txs2, tx_disputes, or the changes made to the users), in key order. */
  rows(table: string): Promise<Record<string, unknown>[]> { return this.via(q => ops.rows(q, table), 'rows', { fieldList: '*', table }) }

  /**
   * The legacy app on a phone signs in (password k) and picks the account with this name, as it did (/api/accounts), then asks to move
   * to the store app (/api/migrate) with its deviceId, actorId and card code, plus more (selfServe, payOk). Returns the reply: {code, link} or {error}.
   */
  async legacyMove(identifier: string, name: string, more: Record<string, string> = {}) {
    const form = (f: Record<string, string>) => ({ form: { version: API_VERSION, ...f } })
    const res = await this.request.post(API + 'accounts', form({ identifier, password: 'k' }))
    const a = ((await res.json().catch(() => ({}))).accounts ?? []).find((a: { name: string }) => a.name === name)
    if (!a) throw new Error(`legacy app: ${identifier} has no account "${name}" (HTTP ${res.status()})`)
    return (await this.request.post(API + 'migrate', form({ deviceId: a.deviceId, actorId: a.accountId, cardCode: a.cardCode, ...more }))).json()
  }

  /** The accounts a scenario made by signing up, decoded: email, phone, flags and risks by name, steps and stepsLeft by name, and the emailed one-time code. */
  signups(): Promise<Record<string, unknown>[]> { return this.via(ops.signups, 'signups') }

  /** Delete the accounts made by signing up (the fixture does this before every scenario). */
  clearSignups() { return this.via(ops.clearSignups, 'clearSignups') }

  /** Turn multi-factor authentication on for a test account (initialize turns it off). */
  mfaOn(uid: number) { return this.via(q => ops.mfaOn(q, uid), 'mfaOn', { uid: String(uid) }) }

  /** Take a test account's photo away (initialize puts it back). */
  noPhoto(uid: number) { return this.via(q => ops.noPhoto(q, uid), 'noPhoto', { uid: String(uid) }) }

  /** Make the server act as demo (cards of the other kind, no MFA) or stop; initialize turns it off. */
  demo(on: boolean) { return this.via(q => ops.demo(q, on), 'demo', { on: on ? '1' : '0' }) }

  /** The passcode PHP emailed for a store app sign-in, read from the sign-in's MFA handle. */
  async passcode(handle: string): Promise<string> { return phpQ() ? ops.passcode(handle) : (await this.post('passcode', { handle })).nonce }

  /** All test-account transactions, ordered by xid. */
  txs(): Promise<Record<string, unknown>[]> { return this.rows('txs') }
}
