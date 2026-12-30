// The IRS e-Services APIs, application to application (IRS e-Services API Authorization User Guide): node signs a client
// JWT and a user JWT with Common Good's private key, trades them for an access token, then asks TIN Matching (TINM: one
// name and SSN, answered at once) or lists the Secure Object Repository (SOR: the IRS's mailbox for us). Off until
// IRS_CLIENT_ID is set. E2E_FAKE_IRS=1 (never in production) puts a fake IRS in its place (no network), for tests.

import { randomUUID, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { env } from '$env/dynamic/private'

export const fake = () => env.E2E_FAKE_IRS === '1' && process.env.NODE_ENV !== 'production'
export const irsOn = () => !!env.IRS_CLIENT_ID || fake()

// The IRS did not answer (down, refused, over its limit): try again later
export class IrsDown extends Error {}

export type SorMessage = { id: string, subject: string, text?: string }

const api = () => (env.IRS_API || 'https://api.www4.irs.gov').replace(/\/+$/, '')
const b64 = (v: string | Buffer) => Buffer.from(v).toString('base64url')

// A signed JWT (RS256) with the claims the IRS asks for: valid 15 minutes, with a unique jti
export function jwt(sub: string, key: string, kid: string, clientId: string, aud: string, now = Math.floor(Date.now() / 1000)) {
  const head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }))
  const body = b64(JSON.stringify({ iss: clientId, sub, aud, iat: now, exp: now + 900, jti: randomUUID() }))
  return `${head}.${body}.${b64(sign('sha256', Buffer.from(`${head}.${body}`), key))}`
}

let token: { v: string, until: number } | undefined

async function accessToken() {
  if (token && token.until > Date.now()) return token.v
  const { IRS_CLIENT_ID: id = '', IRS_USER_ID: user = '', IRS_KEY_PATH: path = '', IRS_KID: kid = '' } = env
  const key = readFileSync(path, 'utf8'), aud = `${api()}/auth/oauth/v2/token`
  const r = await call(aud, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt(user, key, kid, id, aud),
      client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer', client_assertion: jwt(id, key, kid, id, aud)
    })
  })
  const v = String(r.access_token ?? '')
  if (!v) throw new IrsDown('no access token')
  token = { v, until: Date.now() + 14 * 60_000 } // the IRS's tokens last 15 minutes
  return v
}

async function call(url: string, init: RequestInit) {
  let res: Response
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) })
  } catch (e) {
    throw new IrsDown(`no answer: ${e}`)
  }
  if (res.status === 401) token = undefined
  if (!res.ok) throw new IrsDown(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`) // 429: a 10-minute blackout
  return await res.json() as Record<string, unknown>
}

const authed = async (path: string, init: RequestInit = {}) =>
  call(`${api()}${path}`, { ...init, headers: { ...init.headers, accept: 'application/json', authorization: `Bearer ${await accessToken()}` } })

/**
 * The IRS's answer code for this name and SSN (0 match, 1 bad TIN, 2 not issued, 3 no match, 4 invalid request,
 * 5 duplicate, 6-8 matched when the type is unknown). Throws IrsDown when there is no answer to record.
 */
export async function tinMatch(tin: string, name: string): Promise<number> {
  if (fake()) return fakeMatch(tin)
  return answerCode(await authed('/esrv/api/tinm/request', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tinType: 'SSN', tin, name }) }))
}

// The IRS has not published the TINM response format: the code is taken from the first field that holds one. Fix this once the IRS gives us the spec.
export function answerCode(r: Record<string, unknown>) {
  for (const k of ['tinMatchCode', 'matchCode', 'responseCode', 'resultCode', 'indicator', 'code']) {
    const v = String(r[k] ?? '')
    if (/^[0-8]$/.test(v)) return Number(v)
  }
  throw new IrsDown(`no answer code in ${JSON.stringify(r).slice(0, 200)}`)
}

// The messages in our SOR mailbox (the IRS's format is not published either: an array, or one under messages or items)
export async function sorMessages(): Promise<SorMessage[]> {
  if (fake()) return [...fakeIrs.sor]
  const r = await authed('/esrv/api/sor/messages', { method: 'GET' })
  const list = Array.isArray(r) ? r : Array.isArray(r.messages) ? r.messages : Array.isArray(r.items) ? r.items : []
  const text = (m: Record<string, unknown>) => [m.text, m.content, m.body].find(v => typeof v === 'string') as string | undefined // a bulk result file, if the list carries it
  return list.map((m: Record<string, unknown>) => ({ id: String(m.id ?? m.messageId ?? ''), subject: String(m.subject ?? m.title ?? m.name ?? ''), text: text(m) })).filter(m => m.id)
}

// The fake IRS: it answers by the SSN's last 4 digits (0003 no match, 0002 not issued, 0004 invalid; anything else a match),
// is down while down is set, and holds the SOR messages a test puts there. sent lists the SSNs asked, in order.
export const fakeIrs = { down: false, sent: [] as string[], sor: [] as SorMessage[] }
const FAKE_CODES: Record<string, number> = { '0002': 2, '0003': 3, '0004': 4 }

function fakeMatch(tin: string) {
  if (fakeIrs.down) throw new IrsDown('the fake IRS is down')
  fakeIrs.sent.push(tin)
  return FAKE_CODES[tin.slice(-4)] ?? 0
}
