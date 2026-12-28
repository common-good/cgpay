import type { APIRequestContext } from '@playwright/test'
import { reset, phpQ, type Q } from './test-reset'
import * as ops from './test-ops'
import { insertVotes, voteRows } from './votes'

// The scenarios' test data, done in node as PHP's test endpoint (testops() in cgmembers rcredits/forms/api.inc) did it, signed in as PHP's own DB user:
// initialize (reset to the default test accounts), update, insert ("txs" or "tx_requests", between test accounts), relate, admins, rows, signups and
// clearSignups (accounts made by signing up), mfaOn, noPhoto, passcode, demo (test-reset.ts, test-ops.ts). legacyMove still calls PHP's legacy app API.
const API = (process.env.TEST_API_URL ?? 'http://localhost/cg/cgmembers/api/').replace(/\/?$/, '/')
const API_VERSION = '40206' // a version fixVersion() in cgmembers rcredits/forms/api.inc accepts, for the legacy app's endpoints

export class TestDb {
  constructor(private request: APIRequestContext) {}

  /** Reset the test accounts to the defaults. */
  initialize() { return reset() }

  /** Update rows of the users, app_tokens (by uid: all that member's tokens) or u_company table (coFlags by name). Each row must include uid. */
  update(table: 'users' | 'app_tokens' | 'u_company', rows: Record<string, unknown>[]) {
    return ops.update(table, rows)
  }

  /** Add transactions or invoices between test accounts, made the way the PHP features make them (txs: uid1, uid2, amt, for1, for2; tx_requests: payer, payee, amount, purpose), invitations (r_invites: inviter, email, code), democratic events (r_events) with their questions (r_questions), options (r_options) and ballots (r_ballots), or proxies (r_proxies: person, proxy, priority). */
  insert(table: 'txs' | 'tx_requests' | 'r_invites' | ops.EventTable | 'r_proxies', rows: Record<string, unknown>[]) {
    const own = { txs: ops.insertTxs, tx_requests: ops.insertRequests, r_invites: ops.insertInvites, r_proxies: ops.insertProxies }
    return table in own ? own[table as keyof typeof own](phpQ(), rows) : ops.insertEvents(phpQ(), table as ops.EventTable, rows)
  }

  /** Relate test accounts: each row has main, other and permission (a name like "manage"). Initialize removes them again. */
  relate(rows: Record<string, unknown>[]) { return ops.relate(phpQ(), rows) }
  admins(rows: Record<string, unknown>[]) { return ops.admins(phpQ(), rows) }

  /** Members' votes, decrypted, one row per voter and option (votes.ts). */
  votes() { return voteRows(phpQ()) }
  insertVotes(rows: Record<string, unknown>[]) { return insertVotes(phpQ(), rows) }

  /** All the test accounts' records in a table (txs, tx_requests, grants, app_tokens, app_migrations, users without its encrypted columns, txs2, tx_disputes, or the changes made to the users), in key order. */
  rows(table: string): Promise<Record<string, unknown>[]> { return ops.rows(phpQ(), table) }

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
  signups(): Promise<Record<string, unknown>[]> { return ops.signups(phpQ()) }

  /** Delete the accounts made by signing up (the fixture does this before every scenario). */
  clearSignups() { return ops.clearSignups(phpQ()) }

  /** Turn multi-factor authentication on for a test account (initialize turns it off). */
  mfaOn(uid: number) { return ops.mfaOn(phpQ(), uid) }

  /** Take a test account's photo away (initialize puts it back). */
  noPhoto(uid: number) { return ops.noPhoto(phpQ(), uid) }

  /** Make the server act as demo (cards of the other kind, no MFA) or stop; initialize turns it off. */
  demo(on: boolean) { return ops.demo(phpQ(), on) }

  /** The passcode PHP emailed for a store app sign-in, read from the sign-in's MFA handle. */
  passcode(handle: string) { return ops.passcode(handle) }

  /** All test-account transactions, ordered by xid. */
  txs(): Promise<Record<string, unknown>[]> { return this.rows('txs') }
}
