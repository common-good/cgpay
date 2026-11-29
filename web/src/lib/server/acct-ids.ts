// Account ids and names, ported from cgmembers (rcredits/cg-util.inc n2a a2n shortName fmtPhone,
// cg.inc uidRegion uniqueName, classes/qo.class uid2 and id). Pure functions only: allocating a new uid
// (regionalInsert, firstUnusedId) is not here. Checked against PHP output in tests/unit/acct-ids.test.ts.
//
// Differences from PHP, all deliberate:
// - n2a and a2n handle bases up to 36 (PHP's base 62 has a digit-table quirk we do not copy)
// - asciiOnly follows glibc iconv ASCII//TRANSLIT as measured on a developer machine (C.UTF-8) for Latin-1 and
//   Latin Extended-A (U+00A0-U+017F: accents, ligatures, common symbols). Beyond that range node gives "?" (so
//   shortName drops the character) where glibc gives letters: hooked and barred letters of Latin Extended-B,
//   currency signs, vulgar fractions, letterlike symbols. The server's locale could also translate some
//   characters differently (a German locale turns umlauts into "ae" style pairs).

import { randomBytes, createHash } from 'node:crypto'

export const R_REGION_MAX = 3_000_000_000
const TEMP_NAME_PREFIX = 'unknown '
const NAME_DELETIONS = ['Inc.', 'LLC', 'Co.', 'P.C.', 'Corp.', 'LLP']
const A = 65

/**
 * Alphabetic form of a non-negative integer: A is zero, B is 1, ... For base 36 or 16 digits come first (0-9 then A-Z).
 * For bases 27 to 35 the digits 1-9 follow Z (no zero). len > 0 is the exact length (high digits dropped, A-padded);
 * len <= 0 means at least -len characters.
 */
export function n2a(n: number, len: number, base = 26): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`n2a: bad number ${n}`)
  if (base < 2 || base > 36) throw new RangeError(`n2a: bad base ${base}`)
  let s = ''
  for (let i = 0; len > 0 ? i < len : n > 0 || i < -len; i++) {
    const d = n % base
    s = (base === 36 || base === 16 ? (d < 10 ? String(d) : String.fromCharCode(A + d - 10)) : d < 26 ? String.fromCharCode(A + d) : String(d + 1 - 26)) + s
    n = Math.trunc(n / base)
  }
  return s
}

/** The integer for an alphabetic string made by n2a (in base 27 to 35, "0" is read as "O"). */
export function a2n(s: string, base = 26): number {
  if (base < 2 || base > 36) throw new RangeError(`a2n: bad base ${base}`)
  if (base > 26 && base < 36) s = s.toUpperCase().replaceAll('0', 'O')
  let n = 0
  for (const ch of s) {
    const c = ch.charCodeAt(0)
    n = n * base + (base === 36 || base === 16 ? c - (c >= A ? A - 10 : 48) : c - (c >= 97 ? 97 - 36 : c >= A ? A : (base < 36 ? 49 : 48) - 26))
  }
  return n
}

/** The region id (a negative number) of an account uid. */
export function uidRegion(uid: number): number {
  const u = Math.abs(uid) - 1
  return -1 - (u - (u % R_REGION_MAX))
}

/** The QID of an account acting for itself, from its uid (negative uids are "!" plus the QID of the positive one). */
export function mainQid(uid: number): string {
  if (uid < 0) return '!' + mainQid(-uid)
  const region = uidRegion(uid)
  return n2a((-region - 1) / R_REGION_MAX, -3) + n2a(uid + region, -3)
}

/** The uid of a main QID (no agent part); the opposite of mainQid. A QID longer than 7 letters has a 4 letter region. */
export function qidUid(qid: string): number {
  if (qid.startsWith('!')) return -qidUid(qid.slice(1))
  const r = qid.length > 7 ? 4 : 3
  return 1 + R_REGION_MAX * a2n(qid.slice(0, r)) + a2n(qid.slice(r))
}

// glibc ASCII//TRANSLIT results that Unicode decomposition does not give
const TRANSLIT: Record<string, string> = {
  '\u00df': 'ss', '\u00c6': 'AE', '\u00e6': 'ae', '\u0152': 'OE', '\u0153': 'oe', '\u00d8': 'O', '\u00f8': 'o', '\u0141': 'L', '\u0142': 'l',
  '\u0110': 'D', '\u0111': 'd', '\u00d0': 'D', '\u00f0': 'd', '\u00de': 'TH', '\u00fe': 'th', '\u0131': 'i', '\u20ac': 'EUR',
  '\u00a2': 'c', '\u00a3': 'GBP', '\u00a5': 'JPY', '\u00a9': '(C)', '\u00ae': '(R)', '\u00b5': 'u', '\u00bc': ' 1/4', '\u00bd': ' 1/2', '\u00be': ' 3/4', '\u00d7': 'x', '\u0126': 'H', '\u0127': 'h', '\u0138': 'q', '\u013f': 'L', '\u0140': 'l', '\u0149': "'n", '\u014a': 'N', '\u014b': 'n', '\u0166': 'T', '\u0167': 't',
}

/** Text with every non-ASCII character replaced by its closest ASCII form, or "?". */
export function asciiOnly(s: string): string {
  let out = ''
  for (const ch of s.toWellFormed()) {
    if (ch < '\u0080') { out += ch; continue }
    const d = ch.normalize('NFKD').replace(/\p{M}/gu, '')
    out += TRANSLIT[ch] ?? (d && /^[\x00-\x7f]*$/.test(d) ? d : '?')
  }
  return out
}

/** A random string of letters and digits (what PHP's u\code() gives). */
export const randomWord = (len = 8) => Array.from(randomBytes(len), b => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[b % 62]).join('')

/**
 * A short lowercase name from a full name: company suffixes dropped, "&" to "and", ASCII only, then every
 * non-word character replaced by `filler`. Random letters if nothing is left (`code` makes them).
 */
export function shortName(fullName: string, filler = '', code: () => string = randomWord): string {
  for (const one of NAME_DELETIONS) fullName = fullName.replaceAll(' ' + one, '')
  const r = asciiOnly(fullName.replaceAll('&', 'and')).replace(/\W/g, () => filler)
  return (r === '' ? code() : r).toLowerCase()
}

/** A phone number as PHP's fmtPhone($phone, 'n') makes it: digits only, no country code for US numbers; false if not a phone number. */
export function phoneDigits(phone: string): string | false {
  let p = phone.replace(/[() \-./]/g, '')
  let foreign = ''
  if (p.startsWith('+1')) p = p.slice(2)
  else if (p.startsWith('1')) p = p.slice(1)
  else if (p.startsWith('+')) foreign = p = p.slice(1)
  if (!/^\d+$/.test(p) || p.length < 7 || p.length > 15) return false
  if (!foreign && (+p[0] < 2 || p.length !== 10)) return false
  return p
}

/** The name uniqueName starts from: the short name of the full name or, with none, of a temporary name made from the phone, the email or the time. */
export function nameBase(fullName: string, info: { phone?: string; email?: string } = {}, now = Math.floor(Date.now() / 1000)): string {
  if (!fullName || fullName === '0') {
    const { phone, email } = info
    fullName = TEMP_NAME_PREFIX + (phone && phone !== '0' ? (phoneDigits(phone) || '')
      : email && email !== '0' ? TEMP_NAME_PREFIX + email.replaceAll('@', 'AT').replaceAll('.', 'DOT')
      : createHash('md5').update('zot' + now).digest('hex').slice(0, 10))
  }
  return shortName(fullName)
}

/** A short name nobody has: the base name, then base2, base3, ... until `taken` says no. */
export async function uniqueName(fullName: string, info: { phone?: string; email?: string } = {}, taken: (name: string) => Promise<boolean>, now?: number): Promise<string> {
  const name0 = nameBase(fullName, info, now)
  let name = name0
  for (let i = 2; await taken(name); i++) name = name0 + i
  return name
}
