// Minimal in-memory rate limiter — fine for a single-instance staging deployment.
// Move to Redis (or a sticky-session approach) before this runs on multiple instances.

type Bucket = { hits: number[]; blockedUntil: number }
const buckets = new Map<string, Bucket>()

// E2E_RATE_LIMIT_MAX lets the local test server allow many sign-in attempts
// per minute. Honored only outside production so a stray value in a prod .env
// cannot silently disable the limiter; if we see it set in production anyway,
// log a one-shot warning so the misconfiguration surfaces in logs.
// (process.env, not $env, so the unit test can import this.)
const WINDOW_MS = 60_000   // rolling 60s window
const BLOCK_MS = 5 * 60_000 // 5 min block after threshold

let MAX_HITS = 5 // attempts allowed per window
const rawOverride = process.env.E2E_RATE_LIMIT_MAX
if (rawOverride) {
  if (process.env.NODE_ENV === 'production') {
    console.warn('[rate-limit] E2E_RATE_LIMIT_MAX is set in production; ignoring. Unset it or move it to a test-only env file.')
  } else {
    const parsed = Number(rawOverride)
    if (Number.isFinite(parsed) && parsed > 0) MAX_HITS = parsed
  }
}

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSec: number }

const MAX_BUCKETS = 10_000 // past this many keys, forget the ones with nothing left to remember

/** Drop the keys that are neither blocked nor have a hit in the window, so memory stays bounded however many addresses call. */
export function sweep(now: number = Date.now()) {
  for (const [k, b] of buckets) if (b.blockedUntil <= now && !b.hits.some(t => t > now - WINDOW_MS)) buckets.delete(k)
}

export const bucketCount = () => buckets.size

/** max: attempts allowed per window, for things people rightly do more often than sign in. */
export function rateLimit(key: string, now: number = Date.now(), max = MAX_HITS): RateLimitResult {
  let b = buckets.get(key)
  if (!b) {
    if (buckets.size >= MAX_BUCKETS) sweep(now)
    b = { hits: [], blockedUntil: 0 }
    buckets.set(key, b)
  }

  if (b.blockedUntil > now) {
    return { ok: false, retryAfterSec: Math.ceil((b.blockedUntil - now) / 1000) }
  }

  // Trim hits outside the window
  b.hits = b.hits.filter(t => t > now - WINDOW_MS)
  b.hits.push(now)

  if (b.hits.length > max) {
    b.blockedUntil = now + BLOCK_MS
    b.hits = []
    return { ok: false, retryAfterSec: Math.ceil(BLOCK_MS / 1000) }
  }

  return { ok: true }
}
