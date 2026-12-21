// Fetch something a member names by URL (a company's website or logo) from the open internet only: http(s), a host whose
// addresses are all public, a time limit and a size limit, and no redirects that leave those rules.

import { lookup } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'

const [V4, V6] = [new BlockList(), new BlockList()]
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) V4.addSubnet(a, n, 'ipv4')
for (const [a, n] of [['::', 127], ['::ffff:0:0', 96], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) V6.addSubnet(a, n, 'ipv6')

export function isPublicIp(ip: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)
  if (mapped) return isPublicIp(mapped[1])
  const v = isIP(ip)
  return v === 4 ? !V4.check(ip, 'ipv4') : v === 6 && !V6.check(ip, 'ipv6')
}

async function publicUrl(s: string): Promise<URL | null> {
  let u: URL
  try { u = new URL(s) } catch { return null }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null
  const host = u.hostname.replace(/^\[|\]$/g, '')
  const ips = isIP(host) ? [host] : await lookup(host, { all: true }).then(r => r.map(x => x.address), () => [])
  return ips.length && ips.every(isPublicIp) ? u : null
}

async function capped(r: Response, max: number): Promise<Buffer | null> {
  const parts: Uint8Array[] = []
  let n = 0
  try {
    for await (const part of (r.body ?? []) as AsyncIterable<Uint8Array>) {
      if ((n += part.length) > max) return null
      parts.push(part)
    }
  } catch { return null }
  return Buffer.concat(parts)
}

/**
 * GET the URL (following up to 3 redirects, each checked), and return its status, type and body (at most maxBytes), or null
 * when it is not allowed, cannot be reached, or is too big.
 */
export async function fetchPublic(url: string, maxBytes = 2_000_000, ms = 8000) {
  const end = Date.now() + ms
  for (let hops = 0, at = url; hops < 4; hops++) {
    const u = await publicUrl(at)
    if (!u) return null
    const r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(Math.max(1, end - Date.now())) }).catch(() => null)
    if (!r) return null
    const next = r.headers.get('location')
    if (r.status >= 300 && r.status < 400 && next) { at = new URL(next, u).href; continue }
    if (Number(r.headers.get('content-length') ?? 0) > maxBytes) return null
    const body = await capped(r, maxBytes)
    return body && { status: r.status, type: r.headers.get('content-type') ?? '', body }
  }
  return null
}
