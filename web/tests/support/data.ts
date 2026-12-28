import { createHash } from 'node:crypto'
import { expect } from '@playwright/test'
import type { App } from '../steps/fixtures'
import { rowProblems } from './compare'
import { tableData, type Shape } from './table'
import { resolve } from './magic'
import resetCodes from './reset-codes'
import { acct } from './accounts'
import { readable, writable } from './users'
import appCodes from './app-codes'
import { trustDevices } from './signin-codes'

// Data in the test database (through the PHP test endpoint, see test-db.ts) and scenario variables.
type Rows = Record<string, unknown>[]

const readers: Record<string, (app: App) => Promise<Rows>> = { grants: app => app.testDb.rows('grants'), txs: app => app.testDb.rows('txs'), tx_requests: app => app.testDb.rows('tx_requests'), txs2: app => app.testDb.rows('txs2'), tx_disputes: app => app.testDb.rows('tx_disputes'), signups: app => app.testDb.signups(), app_tokens: app => app.testDb.rows('app_tokens'), app_migrations: app => app.testDb.rows('app_migrations'), app_codes: () => appCodes.rows(), reset_codes: () => resetCodes.rows(), votes: app => app.testDb.votes(), users: async app => readable(await app.testDb.rows('users')), changes: app => app.testDb.rows('changes'),
  ...Object.fromEntries('u_company u_relations u_photo tx_timed r_honors signin_codes device_trust tin_checks r_invites r_user_industries r_proxies r_events r_questions r_options r_ballots'.split(' ').map(t => [t, (app: App) => app.testDb.rows(t)])) }
const writers: Record<string, (app: App, rows: Rows) => Promise<unknown>> = {
  users: (app, rows) => app.testDb.update('users', writable(rows)), app_tokens: (app, rows) => app.testDb.update('app_tokens', rows), u_company: (app, rows) => app.testDb.update('u_company', rows), app_codes: (_, rows) => appCodes.update(rows), u_relations: (app, rows) => app.testDb.relate(rows), admins: (app, rows) => app.testDb.admins(rows), reset_codes: (app, rows) => resetCodes.insert(rows, app.now),
  u_photo: async (app, rows) => { for (const r of rows) { if (String(r.hasPhoto) !== '0') throw new Error('these "u_photo" rows: can only take a photo away (hasPhoto 0)'); await app.testDb.noPhoto(Number(r.uid)) } },
  txs: (app, rows) => app.testDb.insert('txs', rows), tx_requests: (app, rows) => app.testDb.insert('tx_requests', rows), device_trust: (app, rows) => trustDevices(rows, app.now), votes: (app, rows) => app.testDb.insertVotes(rows), ...Object.fromEntries((['r_invites', 'r_events', 'r_questions', 'r_options', 'r_ballots', 'r_proxies'] as const).map(t => [t, (app: App, rows: Rows) => app.testDb.insert(t, rows)])) }

// Retry a data check for a while: some writes land after the screen moves on (the app uploads queued transactions in the background; reset-request answers before the code is made).
const settled = (check: () => Promise<void>) => expect(check).toPass({ timeout: 10_000, intervals: [250, 500, 1000] })

async function read(app: App, name: string): Promise<Rows> {
  const reader = readers[name]
  if (!reader) throw new Error(`"${name}" cannot be read. Can read: ${Object.keys(readers).join(', ')}.`)
  return await reader(app)
}

export default {
  /** Set records ("users", "app_tokens", "app_codes" and "reset_codes": each row has the uid, a nickname works, and the fields to change), add relations ("u_relations": main, other, permission), take photos away ("u_photo": uid, hasPhoto 0), or trust browsers ("device_trust": uid, key). */
  async setThese(app: App, name: string, table: { raw(): string[][] }) {
    const write = writers[name]
    if (!write) throw new Error(`these "${name}" rows: cannot be set. Can set: ${Object.keys(writers).join(', ')}.`)
    await write(app, tableData(table, 'rows', app) as Rows)
  },

  /**
   * Define a variable. The value is evaluated now (so %now-2d is fixed from here on), except account
   * nicknames, which wait until the variable is used and the field is known.
   */
  setVar(app: App, name: string, value: unknown) {
    app.vars.set(name, resolve(value, undefined, app, { nicknames: false }))
  },

  /** Define a variable as the SHA-256 (hex) of a text, as the store app makes a transaction's proof (see app/src/lib/tx.ts). */
  setVarHash(app: App, name: string, value: unknown) {
    app.vars.set(name, createHash('sha256').update(String(resolve(value, undefined, app, { nicknames: false }))).digest('hex'))
  },

  /** Define a variable from a table, read in the given shape (see table.ts). Nicknames wait until the variable is used. */
  setVarTable(app: App, name: string, table: { raw(): string[][] }, shape: Shape) {
    app.vars.set(name, tableData(table, shape, app, { nicknames: false }))
  },

  /**
   * The legacy app on a phone ("Bea", or "Bea/Cit" for Bea acting for Citre) asks to move to the store app, with the legacy settings in more (selfServe, payOk).
   * Its one-time code is kept in var "moved".
   */
  async legacyMove(app: App, who: string, table?: { raw(): string[][] }) {
    const [agent, account = agent] = who.split('/')
    const more = table ? tableData(table, 'row', app) as Record<string, string> : {}
    const r = await app.testDb.legacyMove(acct(agent).fullName, acct(account).fullName, more)
    if (!r.code) throw new Error(`legacy app on "${who}" asks to move: ${JSON.stringify(r)}`)
    app.vars.set('moved', r.code)
  },

  /** The app has this many records ("txs", "tx_requests", "grants", "app_tokens", "app_codes", "reset_codes", and "signups": the accounts made by signing up). */
  async soCount(app: App, name: string, n: number) {
    await settled(async () => {
      const got = (await read(app, name)).length
      if (got !== n) throw new Error(`count "${name}" is ${n}: got ${got}.`)
    })
  },

  /** The app has all of these records (and maybe more), comparing only the columns the table lists ("txs", "tx_requests", "grants", "reset_codes", and "signups": the accounts made by signing up, see TestDb.signups). */
  async soThese(app: App, name: string, table: { raw(): string[][] }) {
    const want = tableData(table, 'rows', app) as Rows
    await settled(async () => {
      const problems = rowProblems(await read(app, name), want, app)
      if (problems.length) throw new Error(`these "${name}" rows: ${problems.join('; ')}`)
    })
  }
}
