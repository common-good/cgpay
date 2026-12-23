// The dashboard's data for the account in use (balance, recent transactions, bank info), from /api/app/info, kept on the phone with when it came,
// so the dashboard and the Transfer sheet still show it offline ("as of" that time).
import type { Device } from '$lib/app-shell'
import type { InfoResponse } from '$lib/info'
import { store } from '../storage'
import { call, token } from './auth'
import { noCardCode } from './qr'
import { env } from './env'

/** What the app says when something needs the server and there is no connection. */
export const UNAVAILABLE = 'Not available: the internet cannot be reached right now.'

export type Kept = { info: InfoResponse, at: number } // at: when it came (ms)
const real = (i?: Partial<InfoResponse>) => Array.isArray(i?.txs) // not a proxy's error page, which can come with status 200 too
const key = (d: Device) => `info:${env()}:${noCardCode(d.accountId)}`

/** The server's data now (kept for later), or what was kept when the server cannot be reached; null with neither. */
export async function dashData(d: Device): Promise<Kept & { live: boolean } | null> {
  try {
    const { status, data } = await call('info', { token: await token(), actorId: noCardCode(d.accountId) })
    if (status === 200 && real(data)) { const k = { info: data as InfoResponse, at: Date.now() }; await store.set(key(d), k).catch(() => {}); return { ...k, live: true } }
  } catch { /* no connection: what was kept */ }
  const k = await store.get<Kept>(key(d)).catch(() => undefined)
  return k && real(k.info) ? { ...k, live: false } : null
}

/** Ask the server to do something for the account (undo, transfer-cancel): its answer, or null when it cannot be reached. */
export async function ask(d: Device, op: 'undo' | 'transfer-cancel', params: object): Promise<Record<string, unknown> | null> {
  try { return (await call(op, { token: await token(), actorId: noCardCode(d.accountId), ...params })).data } catch { return null }
}
