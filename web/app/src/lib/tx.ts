// Transactions on the bundled screens: amount rules, the proof the server checks, and the queue that survives a closed app.
import type { Device } from '$lib/app-shell'
import { store } from '../storage'
import { TX_TIMEOUT_MS, type Identity } from './api'
import { call, token } from './auth'
import { noCardCode, type Card } from './qr'
import { env } from './env'
import { now } from './clock'

export const ONLINE_LIMIT = 10000 // the most any account can be charged on the app
export const money = (n: number | string) => (+n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export type Tx = { actorId: string, otherId: string, amount: string, description: string, created: number, proof: string, offline: boolean, pending: boolean, manager?: string, managerProof?: string, dupOk?: boolean, cash?: boolean, tip?: string, undo?: boolean, error?: string, cat?: number }

export const OFFLINE_LIMIT = 250 // how much an account not seen before can be charged without the server's word on what it has

const sha256 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('')

/** The reason to refuse an amount, or '' if it is fine. */
export const checkAmount = (a: number, limit: number) =>
  a > ONLINE_LIMIT ? `CGPay transactions are limited to $${money(ONLINE_LIMIT)}`
  : a > limit ? `This transaction is limited to $${money(limit)}.`
  : a <= 0 ? 'The amount must be greater than zero.' : ''

/**
 * The transaction as the server wants it, with proof that this device made it (a hash of the amount, the accounts and the other's card code).
 * A payment from a cash register unlocked by a manager's card (manager) also carries that card's proof, since the server may see the register locked by the time it arrives.
 */
export async function makeTx(d: Device, card: Card, paying: boolean, amount: number, description: string, manager?: Card | null): Promise<Tx> {
  const actorId = noCardCode(d.accountId), amt = (paying ? -amount : amount).toFixed(2), created = Math.floor(now() / 1000)
  const proofWith = (code: string) => sha256(actorId + amt + card.acct + code + created)
  const tx: Tx = { actorId, otherId: card.acct, amount: amt, description, created, proof: await proofWith(card.code), offline: true, pending: !(paying || d.isCo) }
  return paying && manager ? { ...tx, manager: manager.acct, managerProof: await proofWith(manager.code) } : tx
}

/**
 * A transfer between the account and its bank, sent like a transaction with the bank's account (see PHP's bankTx), so it waits in the queue offline.
 * amount: positive from the bank, negative to it; cat: the category a sponsored account must give. The bank has no card code, so the proof has none.
 */
const TRANSFER = 'bank transfer'
export async function makeTransfer(d: Device, bankId: string, amount: number, cat?: number): Promise<Tx> {
  const actorId = noCardCode(d.accountId), amt = amount.toFixed(2), created = Math.floor(now() / 1000)
  return { actorId, otherId: bankId, amount: amt, description: TRANSFER, created, proof: await sha256(actorId + amt + bankId + created), offline: true, pending: false, ...(cat ? { cat } : {}) }
}

/**
 * Send a transfer with the bank at once if there is a connection, else keep it to go out with the rest of the queue.
 * error: the server's reason when it refused (the transfer is then forgotten here: the sheet shows the reason); queued: it waits for a connection.
 */
export async function sendTransfer(t: Tx): Promise<{ error: string, queued: boolean }> {
  const k = await enqueue(t)
  await flush().catch(() => {})
  const left = await store.get<Tx>(k)
  if (left?.error) await unqueue(k)
  return { error: left?.error ? REASONS[left.error] ?? left.error : '', queued: !!left && !left.error }
}

const key = (t: Tx) => `tx:${t.created}:${t.proof.slice(0, 8)}${t.undo ? ':u' : ''}`

/** Keep the transaction until the server has it. Returns its key. */
export async function enqueue(t: Tx) {
  const k = key(t)
  await roomFor(() => store.set(k, t))
  await store.set(recentKey(), [...await recent(), { k, other: t.otherId, amount: t.amount, at: Date.now() }]).catch(() => {})
  return k
}

/** Keep a changed transaction (a tip added) in place of the one queued with this key, before it is sent. */
export const requeue = (k: string, t: Tx) => roomFor(() => store.set(k, t))

/** Forget a transaction that was never sent (undone, or refused and shown). */
export async function unqueue(k: string) {
  await store.del(k)
  await store.set(recentKey(), (await recent()).filter(r => r.k !== k)).catch(() => {})
}

// The last transaction this phone made, for 15 minutes, so it can still be undone after it went to the server (per env, like the queue).
export const UNDO_MS = 15 * 60_000
export type Last = { k: string, tx: Tx, name: string, at: number }
const lastKey = () => `last:${env()}`

export const keepLast = (k: string, tx: Tx, name: string) => store.set(lastKey(), { k, tx, name, at: now() }).catch(() => {}) // tx: a plain object (a Svelte state proxy cannot be stored)

/** The last transaction, while it can still be undone. */
export async function lastTx() { const l = await store.get<Last>(lastKey()).catch(() => undefined); return l && now() - l.at < UNDO_MS ? l : null }

/**
 * Undo the last transaction: forget it if it never went out, otherwise queue its reversal, the same transaction with the amount negated,
 * which the server's proof check recognizes as an undo (as for the old app). Returns false when it is too late.
 */
export async function undoLast() {
  const l = await lastTx()
  if (!l) return false
  await store.del(lastKey())
  if (await store.get(l.k)) await unqueue(l.k)
  else await enqueue({ ...l.tx, amount: (-l.tx.amount).toFixed(2), undo: true, dupOk: undefined, error: undefined })
  return true
}

// The transactions this phone made in the server's duplicate window, so the app can ask before a likely duplicate.
// The server's own check is too late for that: the app sends only after Done (or, offline, much later), when the goods are gone.
const DUP_MS = 3 * 60_000 // the server's DUPTX_SECS
type Recent = { k: string, other: string, amount: string, at: number }
const recentKey = () => `recent:${env()}`
const recent = async (now = Date.now()) => ((await store.get<Recent[]>(recentKey())) ?? []).filter(r => now - r.at < DUP_MS)

/** This phone made a transaction with the same account for the same amount (and direction) within the server's duplicate window. */
export const twin = async (t: Tx) => (await recent()).some(r => r.other === t.otherId && r.amount === t.amount)

let running: Promise<boolean> | null = null, next: Promise<boolean> | null = null
const balances = new Map<string, number>() // the other account's balance after a sent transaction, by its key (none when kept secret)

/** The other account's balance once the server took the transaction with this key, if the server said. */
export const balanceAfter = (k: string) => balances.get(k)

/**
 * Send every queued transaction, each on its own. One the server refuses is marked with the reason, to be shown once (see refusals): the server keeps it too, and tells the account.
 * No answer, the server's own server unavailable, or a sign-in that no longer works stops the run (the rest would fail the same way; returns true), and they go out next time.
 * Any other answer (a fault on the server) leaves the transaction to go out next time, without holding up the others.
 * Never two runs at once, or a transaction could go out twice: a call during a run waits for it, then all such calls share one more run (for what was queued meanwhile).
 */
export function flush(): Promise<boolean> {
  if (!running) return running = sendAll().finally(() => running = null)
  return next ??= running.then(() => { next = null; return flush() })
}

/** The server's own refusal, which it keeps (not an error page, or a fault on the way): no, with the reason (a no without one is still a no, so it is not sent again forever). */
const refusal = (status: number, data: Record<string, unknown>) => (status === 200 && data.ok === false) || (status === 400 && !!data.message) || (status === 403 && ['bad-actor', 'locked'].includes(String(data.error)))

async function sendAll() {
  for (const [k, t] of await store.all<Tx>('tx:')) {
    if (t.error) continue
    let r
    try { r = await call('tx', { token: await token(), ...t }, TX_TIMEOUT_MS) } catch { return true }
    const { status, data } = r
    if (status === 401 || data.error === 'unavailable') return true
    if (status === 200 && data.ok === true) { await store.del(k); await seen(t.otherId, t.created * 1000); if (typeof data.balance === 'number') balances.set(k, data.balance) }
    else if (refusal(status, data)) await store.set(k, { ...t, error: String(data.message || data.error || 'refused') })
  }
  return false
}

/** How many queued transactions still wait for the server (not counting refused ones). */
export const waiting = async () => (await store.all<Tx>('tx:')).filter(([, t]) => !t.error).length

/** When the oldest transaction still waiting to send was made (unix seconds), or 0. The server refuses one more than 90 days old. */
export async function oldestWaiting() { const c = (await store.all<Tx>('tx:')).filter(([, t]) => !t.error).map(([, t]) => t.created); return c.length ? Math.min(...c) : 0 }

const REASONS: Record<string, string> = { refused: 'No reason was given.', 'bad-actor': 'You may not act for that account.', locked: 'This device is a cash register. Only a manager can pay from it.' }

/** The refused transactions, each as its key and what to tell the member. Forget each (unqueue) once shown: the server keeps them. */
export async function refusals(): Promise<[string, string][]> {
  const out: [string, string][] = []
  for (const [k, t] of await store.all<Tx>('tx:')) if (t.error) {
    const name = (await store.get<Saved>(profileKey(t.otherId)))?.who.name || t.otherId
    const when = new Date(t.created * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    const what = t.description === TRANSFER ? `Transfer of $${money(Math.abs(+t.amount))} ${+t.amount < 0 ? 'to' : 'from'} your bank` : `${+t.amount < 0 ? 'Payment' : 'Charge'} of $${money(Math.abs(+t.amount))} to ${name}`
    out.push([k, `${what} on ${when}: ${REASONS[t.error] ?? t.error}`])
  }
  return out
}

// What is kept of accounts seen before, for when the server cannot be reached, per env (an account number may mean another account on another server):
// a profile and, for an account charged, a small copy of its photo. The profile is kept with a hash of the card code, so a different code gets neither,
// and the profile with when the account was last used (t: seen online, or a transaction with it accepted). Both are only a convenience,
// so they go together, the least used first, when the phone is out of space, and after a year unused.
type Saved = { who: Identity, h: string, t?: number }
const DAY = 86_400_000, YEAR = 365 * DAY
const profileKey = (acct: string) => `acct:${env()}:${acct}`
const photoKey = (acct: string) => `photo:${env()}:${acct}`
const idOf = (k: string) => k.slice(k.indexOf(':') + 1) // env:account

export const cacheProfile = async (c: Card, who: Identity) => roomFor(async () => store.set(profileKey(c.acct), { who, h: await sha256(c.code), t: Date.now() })).catch(() => {})
export const cachePhoto = async (c: Card, jpeg: Uint8Array) => roomFor(() => store.set(photoKey(c.acct), jpeg)).catch(() => {})

/** The photo kept for this card, as an address an img can show ('' if none, or if its profile was kept for another card code). */
export async function offlinePhoto(c: Card) {
  const p = await store.get<Saved>(profileKey(c.acct)), jpeg = p?.h === await sha256(c.code) && await store.get<Uint8Array<ArrayBuffer>>(photoKey(c.acct))
  return jpeg ? URL.createObjectURL(new Blob([jpeg], { type: 'image/jpeg' })) : ''
}

// A transaction with the account was accepted: its profile counts as used then, unless it was seen online since.
async function seen(acct: string, when: number) {
  const p = await store.get<Saved>(profileKey(acct))
  if (p && (p.t ?? 0) < when) await store.set(profileKey(acct), { ...p, t: when }).catch(() => {})
}

// The accounts with anything kept, least recently used first (a photo whose profile is gone, first of all). Reads every profile.
async function byUse() {
  const t = new Map((await store.all<Saved>('acct:')).map(([k, p]) => [idOf(k), p.t ?? 0]))
  const ids = new Set([...t.keys(), ...(await store.keys('photo:')).map(idOf)])
  return [...ids].map(id => [id, t.get(id) ?? 0] as const).sort(([, a], [, b]) => a - b)
}
const forget = async (id: string) => { await store.del(`acct:${id}`); await store.del(`photo:${id}`) }

/** Forget the accounts not used for a year. At most once a day, since it reads every profile. */
export async function dropUnused(now = Date.now()) {
  if ((await store.get<number>('unusedChecked') ?? 0) > now - DAY) return
  for (const [id, t] of await byUse()) if (t < now - YEAR) await forget(id)
  await store.set('unusedChecked', now).catch(() => {})
}

/** Write; if that fails (the phone may be out of space), forget the two least recently used accounts kept and try once more. */
async function roomFor(write: () => Promise<void>) {
  try { return await write() } catch { /* make room below */ }
  for (const [id] of (await byUse()).slice(0, 2)) await forget(id)
  await write()
}

/** The profile to go by when offline: the one saved earlier for this card, else a blank one with the offline limit. */
export async function offlineProfile(c: Card): Promise<Identity> {
  const saved = await store.get<Saved>(profileKey(c.acct))
  return saved && saved.h === await sha256(c.code) ? saved.who : { name: '', agent: '', location: '', limit: OFFLINE_LIMIT, selling: [], isell: [] }
}
