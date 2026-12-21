import { createHash, createHmac } from 'node:crypto'
import { db } from './raw-db'

// The sign-in passcodes node keeps (signin_codes): only hashes, so a test cannot read the code it emailed. Instead it
// puts a code of its own on the sign-in's row. Must match codeHash() in src/lib/server/signin.ts.
const hash = (uid: unknown, code: string) => {
  const key = process.env.PHP_SSO_SECRET
  if (!key) throw new Error('PHP_SSO_SECRET is not set (it goes in web/.env, which playwright.config.ts loads).')
  return createHmac('sha256', key).update(`signin:${uid}:${code}`).digest('hex')
}

/** Make the passcode of the sign-in with this handle the given one, and give it back. */
export async function setPasscode(handle: string, code = '12345678') {
  const handleHash = createHash('sha256').update(handle).digest('hex')
  const [rows] = await db().execute('SELECT uid FROM signin_codes WHERE handleHash = ?', [handleHash]) as unknown as [{ uid: number }[]]
  if (!rows[0]) throw new Error('passcode emailed: no signin_codes row for the sign-in that asked for one')
  await db().execute('UPDATE signin_codes SET codeHash = ? WHERE handleHash = ?', [hash(rows[0].uid, code), handleHash])
  return code
}

/** Trust browsers as PHP does: each row has the uid and the browser's `key` (its cgDevice cookie); only the key's sha256 is kept. */
export async function trustDevices(rows: Record<string, unknown>[], now: number) {
  for (const { key, ...r } of rows) {
    const row = { created: now, ...r, deviceHash: createHash('sha256').update(String(key)).digest('hex') }
    const ks = Object.keys(row)
    await db().execute(`INSERT INTO device_trust (${ks.join(',')}) VALUES (${ks.map(() => '?').join(',')})`, Object.values(row) as never[])
  }
}
