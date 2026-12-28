// Generic write layer for tables node owns. Server-only. Uses the shared pool, so the DB user
// needs INSERT/UPDATE/DELETE on each allowlisted table (and nothing wider).

import pool from './db'

type Op = 'insert' | 'update' | 'remove'
type Row = Record<string, string | number | null>
type Where = Record<string, string | number | null | { gt: number }>

// ALLOWLIST: the only tables this module may touch, and how. A table with no entry is refused.
// Before adding one, confirm the table has no side effects that PHP handles in its own
// wrappers (db\insert, db\update, db\del in cg-db.inc): encrypted fields, change tracking,
// soft deletes through the *_all views (DELETED_BY_VIEW), balance recomputation.
// If it has any, do not add it here; give it its own code.
// Never add `users`, tx_* or *_all tables. A unit test fails if you do.
// columns: what node may write; keys: what it may only match on in a where (the DB user's UPDATE grant covers columns alone).
export const ALLOWLIST: Record<string, { ops: Op[]; columns: string[]; keys?: string[] }> = {
  // Reviewed: no encrypted columns, no `modified`, not in TRACK_DELETED or DELETED_BY_VIEW, no triggers. Node only signs tokens out; PHP makes and slides them.
  app_tokens: {
    ops: ['update'],
    columns: ['revoked', 'trusted'],
    keys: ['id', 'uid']
  },
  // Same review. Node only marks a one-time code used (PHP makes the codes).
  app_codes: {
    ops: ['update'],
    columns: ['usedAt'],
    keys: ['codeHash', 'expires']
  },
  reset_codes: {
    ops: ['insert', 'update', 'remove'],
    columns: ['id', 'uid', 'codeHash', 'expires', 'tries', 'channel', 'created', 'usedAt']
  },
  // Drupal's flood control, shared with PHP's password checks (signin.ts). No triggers; expired rows are purged by Drupal's cron.
  flood: {
    ops: ['insert', 'remove'],
    columns: ['event', 'identifier', 'timestamp', 'expiration']
  },
  // Same review as app_tokens. Node makes and spends the sign-in passcodes (only hashes); PHP never reads them.
  signin_codes: {
    ops: ['insert', 'update'],
    columns: ['uid', 'handleHash', 'codeHash', 'expires', 'tries', 'ctx', 'created', 'usedAt'],
    keys: ['id']
  },
  // Same review. Node trusts a browser and marks the trust used; PHP's security page and a new password remove rows.
  device_trust: {
    ops: ['insert', 'update'],
    columns: ['uid', 'deviceHash', 'created', 'lastUsed'],
    keys: ['id']
  },
  // Same review. IRS TIN Matching (tin-check.ts): node makes, retries and removes the checks waiting for the IRS, and logs what it sent.
  tin_checks: {
    ops: ['insert', 'update', 'remove'],
    columns: ['uid', 'pair', 'how', 'status', 'tries', 'nextAt', 'created']
  },
  tin_log: {
    ops: ['insert', 'update'],
    columns: ['kind', 'hash', 'tinHash', 'uid', 'code', 'created'],
    keys: ['id']
  },
  // Same review (u_company keeps deleted rows, but node only updates it). The company step (company-step.ts), as Acct::setCo
  // and setCategories write them: the company's own fields, its flags, and its categories (replaced whole).
  u_company: {
    ops: ['update'],
    columns: ['description', 'shortDesc', 'website', 'selling', 'employees', 'gross', 'staleNudge', 'giftThanks', 'founded', 'coFlags'],
    keys: ['uid']
  },
  r_user_industries: {
    ops: ['insert', 'remove'],
    columns: ['uid', 'iid']
  },
  // Same review. A member's choice of proxy (priority 1) and alternate (2) (proxies.ts), as Acct::proxy writes them.
  r_proxies: {
    ops: ['insert', 'update'],
    columns: ['person', 'proxy', 'priority']
  },
  // Same review. Democratic events, their questions and the options (event-edit.ts). PHP's code only reads these now, except the results of votes cast in PHP.
  r_events: {
    ops: ['insert', 'update'],
    columns: ['ctty', 'type', 'event', 'details', 'start', 'end'],
    keys: ['id']
  },
  r_questions: {
    ops: ['insert', 'update', 'remove'],
    columns: ['event', 'type', 'text', 'detail', 'linkDiscussion', 'budget', 'minVeto', 'optOrder', 'result', 'created'],
    keys: ['id']
  },
  r_options: {
    ops: ['insert', 'update', 'remove'],
    columns: ['question', 'text', 'detail', 'displayOrder', 'minimum', 'maximum', 'mandatory', 'modified', 'created'],
    keys: ['id']
  },
  // Same review. Who voted (PHP's table) and, encrypted and without saying who, how (node's own) (ballots.ts).
  r_ballots: {
    ops: ['insert', 'remove'],
    columns: ['question', 'voter', 'proxy', 'created']
  },
  r_sealed_ballots: {
    ops: ['insert', 'update', 'remove'],
    columns: ['id', 'question', 'votes']
  }
}

export function isForbidden(table: string) {
  return table === 'users' || table.startsWith('tx_') || table.endsWith('_all')
}

export class DataError extends Error {}

// Throw unless table is allowlisted for op, every column set is writable, and every column in the where is writable or a key.
function check(table: string, op: Op, set: Row, where: Where = {}) {
  if (isForbidden(table) || !Object.hasOwn(ALLOWLIST, table)) throw new DataError(`table not allowed: ${table}`)
  const entry = ALLOWLIST[table]
  if (!entry.ops.includes(op)) throw new DataError(`${op} not allowed on ${table}`)
  const ok = (k: string, key: boolean) => entry.columns.includes(k) || (key && !!entry.keys?.includes(k))
  for (const [row, key] of [[set, false], [where, true]] as const) {
    for (const k of Object.keys(row)) if (!ok(k, key)) throw new DataError(`column not allowed on ${table}: ${k}`)
  }
}

function assignments(row: Row, joiner: string) {
  const keys = Object.keys(row)
  return { sql: keys.map(k => `\`${k}\` = ?`).join(joiner), values: keys.map(k => row[k]) }
}

// A null in a where must be IS NULL: `col` = NULL matches nothing. {gt: n} is `col` > n.
function conditions(row: Where) {
  const keys = Object.keys(row), v = (k: string) => row[k]
  const op = (k: string) => v(k) === null ? 'IS NULL' : typeof v(k) === 'object' ? '> ?' : '= ?'
  return { sql: keys.map(k => `\`${k}\` ${op(k)}`).join(' AND '), values: keys.map(k => v(k)).filter(x => x !== null).map(x => typeof x === 'object' ? (x as { gt: number }).gt : x) }
}

export async function insert(table: string, row: Row) {
  check(table, 'insert', row)
  const keys = Object.keys(row)
  if (!keys.length) throw new DataError('insert needs at least one column')
  const sql = `INSERT INTO \`${table}\` (${keys.map(k => `\`${k}\``).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`
  const [res] = await pool.execute(sql, keys.map(k => row[k]))
  return res as { insertId: number; affectedRows: number }
}

export async function update(table: string, set: Row, where: Where) {
  check(table, 'update', set, where)
  if (!Object.keys(set).length) throw new DataError('update needs at least one column to set')
  if (!Object.keys(where).length) throw new DataError('update needs a where')
  const s = assignments(set, ', ')
  const w = conditions(where)
  const [res] = await pool.execute(`UPDATE \`${table}\` SET ${s.sql} WHERE ${w.sql}`, [...s.values, ...w.values])
  return res as { affectedRows: number }
}

export async function remove(table: string, where: Where) {
  check(table, 'remove', {}, where)
  if (!Object.keys(where).length) throw new DataError('remove needs a where')
  const w = conditions(where)
  const [res] = await pool.execute(`DELETE FROM \`${table}\` WHERE ${w.sql}`, w.values)
  return res as { affectedRows: number }
}
