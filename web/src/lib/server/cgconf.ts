// The few values node needs from PHP's config.json (cgmembers-frame config/config.json): the encryption keys and Stripe's publishable key.
// Only the named keys are kept (for V, only its public key and iv); the rest of the file (R keys, privk, other secrets) is dropped
// as soon as it is parsed. Never log or return these values.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { dev } from '$app/environment'
import { env } from '$env/dynamic/private'

export const CRY_TYPES = ['C', 'H', 'P', 'S'] as const
export type CryType = (typeof CRY_TYPES)[number] | 'V'
export type CryHow = { hows: string[]; pw: Buffer; iv: Buffer }

let hows: Partial<Record<CryType, CryHow>> | null = null
let stripePublic = ''

// Path to config.json: CG_CONFIG_PATH, or (dev only) the sibling cgmembers-frame checkout.
export function confPath() {
  if (env.CG_CONFIG_PATH) return env.CG_CONFIG_PATH
  if (dev) return resolve(process.cwd(), '../../cg/config/config.json')
  throw new Error('CG_CONFIG_PATH is not set')
}

function load() {
  const path = confPath()
  let conf
  const where = env.CG_CONFIG_PATH ? 'at CG_CONFIG_PATH' : 'in the cg checkout beside this repo (or set CG_CONFIG_PATH)'
  try { conf = JSON.parse(readFileSync(path, 'utf8')) } catch { throw new Error(`cannot read config.json ${where}`) }
  setCryConf(conf?.db?.encryption)
  stripePublic = typeof conf?.stripePublic === 'string' ? conf.stripePublic : ''
}

/** Stripe's publishable key for this env (PHP's stripePublic), for Stripe.js in the browser; '' if there is none. */
export function stripePublicKey() {
  if (!hows) load()
  return stripePublic
}

/**
 * Keep the C, H, P and S entries of a db.encryption object ([steps, pw, iv], pw and iv in base64), and the V entry
 * if there is one (its pw is the public key; the private key is not in that entry), and nothing else.
 * PHP lets an entry refer to another type's entry by its letter (see u\cry); that works here only among these.
 * Called by load(), and directly by tests and tools that bring their own keys.
 */
export function setCryConf(enc: Record<string, unknown>) {
  const at = (t: string, i: number) => (enc?.[t] as unknown[] | undefined)?.[i]
  const raw = (t: string, i: number) => {
    const v = at(t, i)
    if (typeof v !== 'string' || !enc[v]) return v
    if (!(CRY_TYPES as readonly string[]).includes(v)) throw new Error(`config.json db.encryption.${t} refers to ${v}`)
    return at(v, i)
  }
  const res: Partial<Record<CryType, CryHow>> = {}
  for (const t of [...CRY_TYPES, ...(enc?.V ? ['V' as const] : [])]) {
    const [h, pw, iv] = [0, 1, 2].map(i => raw(t, i))
    const bad = () => new Error(`config.json db.encryption.${t} is missing or malformed`)
    if (![h, pw, iv].every(v => typeof v === 'string' && v)) throw bad()
    if (iv === 'NONCE') throw new Error(`config.json db.encryption.${t}: node does not handle a NONCE iv`) // PHP makes a nonce per value; node would use the word as the iv
    res[t] = { hows: (h as string).split(' '), pw: Buffer.from(pw as string, 'base64url'), iv: Buffer.from(iv as string, 'base64url') }
    if (res[t].pw.length < 4) throw bad() // an empty xor mask would store plaintext; rot reads 4 bytes
  }
  hows = res
}

export function cryHow(t: CryType): CryHow {
  if (!hows) load()
  const res = hows![t]
  if (!res) throw new Error(`config.json has no db.encryption.${t}`)
  return res
}
