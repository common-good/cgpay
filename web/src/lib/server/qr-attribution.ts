// Ad codes and card scans (from Chris's cgpay #219): cg4.us sends tagged QR codes and links to
// pay.<domain>/<a|q|w>=<code> (in any letter case), and rc2.me/rc4.me send a card scanned with the camera app
// to /c=<compressed QID>. The source is added to the `ad` cookie, which signup stores in users.source
// (cgpay's /api/signup forwards it; PHP's own forms read it), then the visitor goes on:
//   a= (the app), q= (a company), c= (a card) -> /welcome
//   w= (the website)                          -> https://commongood.earth
// The cookie is the PHP host's cookie domain (like the SSO cookie), space-separated, most recent last.

const MAX_AD_COOKIE_BYTES = 2048 // URL-encoded value, well under the browsers' 4096 per cookie
const AD_COOKIE_MAX_AGE_SECS = 60 * 60 * 24 * 365
const PATH_RE = /^\/([awqc])=([a-z0-9][a-z0-9-]{0,99})$/i

/** The 302 for an ad-code or card-scan path (with the cookie to set, if any), or null for any other path. */
export function handleQrAttribution(url: URL, currentAdCookie: string | undefined, cookieDomain: string): Headers | null {
  const m = PATH_RE.exec(url.pathname)
  if (!m) return null
  const k = m[1].toLowerCase(), v = m[2]
  const token = k === 'c' ? cardQid(v) : k === 'q' ? v.toUpperCase() : v.toLowerCase()
  const headers = new Headers({ Location: k === 'w' ? 'https://commongood.earth' : '/welcome' })
  if (token) headers.set('Set-Cookie', serializeAdCookie(appendToken(currentAdCookie ?? '', `${k}:${token}`), cookieDomain))
  return headers
}

/** Add a token to the cookie value: a repeat moves to the end, and the oldest go first when the encoded value is too long. */
export function appendToken(current: string, token: string): string {
  const next = [...current.split(' ').filter(t => t && t !== token), token]
  while (encodeURIComponent(next.join(' ')).length > MAX_AD_COOKIE_BYTES && next.length > 1) next.shift()
  return next.join(' ')
}

const letters = (n: number, min: number) => { let s = ''; do { s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26) } while (n > 0 || s.length < min); return s }

/**
 * The regular QID (NEWZPB, NEWZPB-B) of a card's compressed QID <fmt><region><acct><agent> (base 36, the format character
 * giving the lengths, as in cg-qr.inc qid()), or null if it is not one. A card code still attached is ignored.
 */
export function cardQid(compressed: string): string | null {
  const s = compressed.toUpperCase()
  if (!/^[0-9A-Z]{3,}$/.test(s)) return null
  const i = parseInt(s[0], 36), regLen = +'112233344'[i >> 2], acctLen = +'232323445'[i >> 2], agentLen = i % 4
  if (!regLen || s.length < 1 + regLen + acctLen + agentLen) return null
  const part = (k: number, len: number, min: number) => letters(parseInt(s.slice(k, k + len), 36), min)
  const qid = part(1, regLen, 3) + part(1 + regLen, acctLen, 3) + (agentLen ? '-' + part(1 + regLen + acctLen, agentLen, 1) : '')
  return /^[A-Z]{3,4}[A-Z]{3,5}(-[A-Z]{1,5})?$/.test(qid) ? qid : null
}

// HttpOnly: only the server reads it. SameSite=Lax: sent on the cross-site navigation that a scan is.
const serializeAdCookie = (v: string, domain: string) =>
  [`ad=${encodeURIComponent(v)}`, `Domain=${domain}`, 'Path=/', `Max-Age=${AD_COOKIE_MAX_AGE_SECS}`, 'HttpOnly', 'SameSite=Lax', 'Secure'].join('; ')
