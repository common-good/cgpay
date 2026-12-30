// The store app's sign-in: node checks it (signin.ts), then PHP makes the token and the device credentials (/cgpay/issue).
// By what the member typed and the password, by a scanned card (when the app switches to or from demo), and the emailed
// passcode. The replies and error codes are the ones PHP's own sign-in gave, so the app needs no new build.

import { appPhp, type Body, type Reply } from './app-api'
import { phpAccount, type Account } from './php-login'
import { addressBlocked, addressFailed, appSignin, confirm, type AppCtx, type Why } from './signin'

const STATUS: Record<Why | 'bad-card' | 'password-needed', number> = {
  'bad-login': 401, flooding: 429, 'not-ok': 403, 'weak-admin-password': 403, unavailable: 502, 'bad-handle': 401, 'bad-code': 401, expired: 401, 'bad-card': 401, 'password-needed': 401
}
const no = (error: keyof typeof STATUS): Reply => ({ status: STATUS[error], data: { error } })
const str = (v: unknown) => typeof v === 'string' ? v : typeof v === 'number' ? String(v) : ''
const yes = (v: unknown) => v === true || (v !== false && v !== 0 && !['', '0', 'false'].includes(str(v))) // as PHP's "$v and $v !== '0'", plus JSON's false

/** Give the app its token, or its passcode handle, or why not. */
async function reply(r: Awaited<ReturnType<typeof appSignin>>, ctx: AppCtx): Promise<Reply> {
  if (!r.ok) return no(r.why)
  if ('mfa' in r) return { status: 200, data: { mfa: r.mfa } }
  return await appPhp('issue', { uid: r.uid, ...ctx, actFor: ctx.actFor ?? '', trust: 0 })
}

const ctxOf = (b: Body, actFor: number | null = null): AppCtx => ({ label: str(b.label), deviceKey: str(b.deviceKey), actFor })

/** /api/app/signin {identifier, password, label, deviceKey}. */
export async function signinByPassword(b: Body, ip: string): Promise<Reply> {
  const identifier = str(b.identifier).trim(), password = str(b.password)
  if (!identifier || !password) return { status: 400, data: { error: 'bad-request' } }
  if (await addressBlocked(ip)) return no('flooding')
  const ctx = ctxOf(b)
  return await reply(await appSignin(await phpAccount(identifier), password, ip, ctx), ctx)
}

/**
 * /api/app/card {qr, password, skipMfa, label, deviceKey}: a company card signs in its cardholder, acting for the company.
 * On demo the card alone is enough (demo money is not real) and skipMfa is honored; elsewhere the cardholder's password is
 * needed too, so a card alone never opens a real account. Bad cards count against the address, so card codes cannot be guessed.
 * PHP's card-lookup refuses an administrator's card (admin-card), except on a developer's own machine.
 */
export async function signinByCard(b: Body, ip: string): Promise<Reply> {
  if (await addressBlocked(ip)) return no('flooding') // before the card lookup, so a blocked address learns nothing about cards
  const r = await appPhp('card-lookup', { qr: str(b.qr).trim() })
  if (r.status !== 200) {
    if (r.data.error === 'bad-card') await addressFailed(ip)
    return r
  }
  const { actFor, demo, ...a } = r.data as Account & { actFor: number | null; demo: boolean }
  const password = demo ? null : str(b.password)
  if (password === '') return no('password-needed')
  const ctx = ctxOf(b, actFor)
  return await reply(await appSignin(a, password, ip, ctx, demo && yes(b.skipMfa)), ctx)
}

/** /api/app/mfa {mfa (the handle), code, trust (skip the passcode on this installation from now on)}. */
export async function signinByCode(b: Body, ip: string): Promise<Reply> {
  const r = await confirm(str(b.mfa), str(b.code), ip, true)
  if (!r.ok) return no(r.why)
  return await appPhp('issue', { uid: r.uid, ...r.ctx!, actFor: r.ctx!.actFor ?? '', trust: yes(b.trust) ? 1 : 0 })
}
