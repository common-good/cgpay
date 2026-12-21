// The store app's token service: node is a thin proxy to PHP's /cgpay/{demo,device,account,enter,redeem,lock,unlock,revoke,identity,photo,tx,undo,transfer-cancel,bank-info}
// endpoints (PHP owns the tokens and the transaction engine). The sign-in itself (signin, mfa, card) is node's: app-signin.ts.
// No cookies in or out; the app keeps the token itself. CORS for the app's origins is in hooks.server.ts (appCors).

import { json, type RequestHandler } from '@sveltejs/kit'
import { callPhp, PhpCallError } from './php-client'
import { rateLimit } from './rate-limit'

const NO_STORE = { 'Cache-Control': 'no-store' }

/** The error code PHP sent, or one made from its status. Never anything else, so internals do not leak to the app. */
const errCode = (status: number, body: unknown) => (body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string') ? (body as { error: string }).error : status === 400 ? 'bad-request' : 'failed'

/** A malformed transaction's reason, as the old transaction API words it for the app ("bad proof"): a short line of plain text, never a page. */
const reason = (status: number, body: unknown) => status === 400 && typeof body === 'string' && /^[\w ,.'"%$-]{1,80}$/.test(body.trim()) ? { message: body.trim() } : {}

export type Body = Record<string, string | number | boolean>
export type Reply = { status: number; data: Record<string, unknown> }

/** The app's JSON body, with only these fields, and only where they are strings, numbers or booleans. Null when it is not a JSON object. */
export async function appBody(request: Request, fields: string[]): Promise<Body | null> {
  const b = await request.json().catch(() => null)
  if (!b || typeof b !== 'object') return null
  const body: Body = {}
  for (const f of fields) if (['string', 'number', 'boolean'].includes(typeof b[f])) body[f] = b[f]
  return body
}

/** Ask PHP's /cgpay/<op> with this body, and give back what to tell the app: PHP's answer, or an error code (never PHP's internals). */
export async function appPhp(op: string, body: Body): Promise<Reply> {
  try {
    const r = await callPhp<Record<string, unknown>>(`cgpay/${op}`, { body })
    return r.ok ? { status: 200, data: r.data } : { status: [400, 401, 403, 404, 406, 429].includes(r.status) ? r.status : 502, data: { error: errCode(r.status, r.body), ...reason(r.status, r.body) } }
  } catch (e) {
    if (!(e instanceof PhpCallError)) throw e
    console.error(`[app-${op}]`, e.message)
    return { status: 502, data: { error: 'unavailable' } }
  }
}

/**
 * Read the app's body (only these fields) and answer it with f, given the member's address.
 * limit: also count the call against a per-address limit under this name (sign-in steps, where someone may be guessing).
 */
export async function appDo(request: Request, ip: string, fields: string[], f: (b: Body, ip: string) => Promise<Reply>, limit = '') {
  if (limit) {
    const rl = rateLimit(`app-${limit}:${ip}`)
    if (!rl.ok) return { status: 429, data: { error: 'flooding', retryAfterSec: rl.retryAfterSec } }
  }
  const b = await appBody(request, fields)
  return b ? await f(b, ip) : { status: 400, data: { error: 'bad-request' } }
}

/**
 * Ask PHP's /cgpay/<op>, passing on only these fields of the app's JSON body (plus the member's address, for PHP's flood control).
 * limit: also count the call against a per-address limit (sign-in steps, where someone may be guessing).
 */
export const appCall = (op: string, request: Request, ip: string, fields: string[], limit = false) =>
  appDo(request, ip, fields, b => appPhp(op, { ip, ...b }), limit ? op : '')

/** A POST handler that answers /api/app/... with f (see appDo). */
export const appHandler = (fields: string[], f: (b: Body, ip: string) => Promise<Reply>, limit = ''): RequestHandler => async ({ request, getClientAddress }) => {
  const { status, data } = await appDo(request, getClientAddress(), fields, f, limit)
  return json(data, { status, headers: NO_STORE })
}

/** A POST handler that proxies /api/app/<op> to PHP (see appCall). */
export const appProxy = (op: string, fields: string[], limit = false): RequestHandler => appHandler(fields, (b, ip) => appPhp(op, { ip, ...b }), limit ? op : '')
