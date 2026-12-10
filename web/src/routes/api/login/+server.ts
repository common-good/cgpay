import { json, error } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import pool from '$lib/server/db'
import { checkPassword } from '$lib/server/password'
import { dbg, phpLookup, phpSso } from '$lib/server/php-login'
import { setSsoCookies } from '$lib/server/sso-cookies'
import { rateLimit } from '$lib/server/rate-limit'
import type { RowDataPacket } from 'mysql2'

type UserRow = RowDataPacket & { uid: number; name: string; pass: string }

// A real-looking hash to verify against when the username doesn't exist.
// Keeps response time roughly constant whether the user is real or not, so attackers
// can't enumerate valid usernames via timing.
const DUMMY_HASH = '$argon2id$v=19$m=19456,t=2,p=1$6lg7j+kZbSmze5eFOk0H+w$gmSoaGhe/5w8R1ed5eTcQftHpwyfYKtUQbht+xk0DqI' // argon2id of a random string nobody knows

const DEFAULT_MENU = ['Dashboard', 'History', 'Community', 'Settings']

export const POST: RequestHandler = async ({ request, getClientAddress, cookies }) => {
  const ip = getClientAddress()
  const rl = rateLimit(`login:${ip}`)
  if (!rl.ok) {
    throw error(429, `Too many attempts. Try again in ${rl.retryAfterSec}s.`)
  }

  const body = await request.json().catch(() => null)
  // Accept `identifier` (new field name — works for account code / name / email
  // / phone) and the legacy `name` for backwards compat with older clients.
  const identifier = body?.identifier ?? body?.name
  dbg('incoming request:', {
    keys: body ? Object.keys(body) : null,
    identifier,
    passwordType: typeof body?.password,
    passwordLength: typeof body?.password === 'string' ? body.password.length : null
  })
  if (!body || typeof identifier !== 'string' || typeof body.password !== 'string') {
    throw error(400, 'identifier and password required')
  }

  // PHP owns the identifier-resolution rules (encrypted email, QID translation,
  // short codes, phone). Returns the uid (or null on no match).
  const uid = await phpLookup(identifier)

  // Lookup the user record by uid. Skipped (and the dummy hash used) when the
  // lookup didn't find anyone — keeps response time roughly constant whether
  // the identifier is real or not.
  let user: UserRow | undefined
  if (uid !== null) {
    const [rows] = await pool.query<UserRow[]>(
      'SELECT id AS uid, name, pass FROM upeople WHERE id = ? LIMIT 1',
      [uid]
    )
    user = rows[0]
  }

  // Always run checkPassword so timing doesn't reveal whether the identifier
  // matched anyone.
  const ok = await checkPassword(body.password, user?.pass || DUMMY_HASH) // || so a company's empty hash takes as long as a real one

  dbg('auth check:', {
    uid,
    userFound: !!user,
    storedHashPrefix: user?.pass?.slice(0, 3),
    storedHashLength: user?.pass?.length,
    passwordOk: ok
  })

  if (!user || !ok) {
    throw error(401, 'Invalid account ID or password.')
  }

  // Hand off to PHP — this also resolves the user's menu categories
  const sso = await phpSso(user.uid)

  if (sso) setSsoCookies(cookies, sso)

  // Identity is now derived from the SSO cookie on every subsequent request
  // (see +layout.server.ts + /cgpay/whoami). No JWT to return.
  return json({
    name: user.name,
    menu: sso?.menu ?? DEFAULT_MENU
  })
}
