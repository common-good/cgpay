// Fetch something a member names by URL (a company's website or logo) from the open internet only: http(s), a host whose
// addresses are all public (checked in the lookup the connection itself uses, so the answer cannot change in between),
// a time limit, a size limit, and at most 3 redirects, each under the same rules.

import { lookup as dnsLookup, type LookupAddress } from 'node:dns'
import { request as httpGet, type IncomingMessage } from 'node:http'
import { request as httpsGet } from 'node:https'
import { BlockList, isIP } from 'node:net'

const [V4, V6] = [new BlockList(), new BlockList()]
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) V4.addSubnet(a, n, 'ipv4')
for (const [a, n] of [['::', 96], ['::ffff:0:0', 96], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) V6.addSubnet(a, n, 'ipv6')

export function isPublicIp(ip: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)
  if (mapped) return isPublicIp(mapped[1])
  const v = isIP(ip)
  return v === 4 ? !V4.check(ip, 'ipv4') : v === 6 && !V6.check(ip, 'ipv6')
}

// The connection's own address lookup: every address must be public, or there is no connection
function publicLookup(host: string, opts: { all?: boolean }, cb: (e: Error | null, a: string | LookupAddress[], f?: number) => void) {
  dnsLookup(host, { ...opts, all: true }, (e, all: LookupAddress[]) => {
    if (e) return cb(e, '')
    if (!all.length || !all.every(x => isPublicIp(x.address))) return cb(new Error(`not a public address: ${host}`), '')
    if (opts.all) cb(null, all)
    else cb(null, all[0].address, all[0].family)
  })
}

const bare = (h: string) => h.replace(/^\[|\]$/g, '')

function get(u: URL, signal: AbortSignal): Promise<IncomingMessage | null> {
  if (isIP(bare(u.hostname)) && !isPublicIp(bare(u.hostname))) return Promise.resolve(null) // an address needs no lookup, so check it here
  return new Promise(done => {
    const req = (u.protocol === 'https:' ? httpsGet : httpGet)(u, { lookup: publicLookup as never, signal }, done)
    req.on('error', () => done(null))
    req.end()
  })
}

async function capped(r: IncomingMessage, max: number): Promise<Buffer | null> {
  const parts: Buffer[] = []
  let n = 0
  try {
    for await (const part of r as AsyncIterable<Buffer>) {
      if ((n += part.length) > max) { r.destroy(); return null }
      parts.push(part)
    }
  } catch { return null }
  return Buffer.concat(parts)
}

/**
 * GET the URL and return its status, type and body (at most maxBytes), or null when it is not allowed, unreachable, too big
 * or not done within ms, redirects and body included. With maxBytes 0 the body is not read, whatever its size.
 */
export async function fetchPublic(url: string, maxBytes = 2_000_000, ms = 8000) {
  const signal = AbortSignal.timeout(ms)
  for (let hops = 0, at = url; hops < 4; hops++) {
    let u: URL
    try { u = new URL(at) } catch { return null }
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null
    const r = await get(u, signal)
    if (!r) return null
    const status = r.statusCode ?? 0, next = r.headers.location
    if (status >= 300 && status < 400 && next) { r.destroy(); if (!URL.canParse(next, u)) return null; at = new URL(next, u).href; continue }
    const type = String(r.headers['content-type'] ?? '')
    if (!maxBytes) { r.destroy(); return { status, type, body: Buffer.alloc(0) } }
    if (Number(r.headers['content-length'] ?? 0) > maxBytes) { r.destroy(); return null }
    const body = await capped(r, maxBytes)
    return body && { status, type, body }
  }
  return null
}
