// The identity step's field checks, in the browser and again on the server, as PHP's u\badEin and u\badDob make them.

export const MAX_ID_B64 = 460_000 // about 345K of file: the server takes up to 360K (adapter-node's body limit is 512K)

export const cleanSsn = (v: string) => v.replace(/\D/g, '')
export const ssnErr = (v: string) => cleanSsn(v).length === 9 ? null : 'That is not a valid social security number.'

/** Unix time of midnight in New York on the given day (YYYY-MM-DD), as PHP's strtotime makes a birth date; null if no such day. */
export function nyMidnight(ymd: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim())
  if (!m) return null
  const [y, mo, d] = [+m[1], +m[2], +m[3]], t = Date.UTC(y, mo - 1, d, 5)
  const day = new Date(t)
  if (day.getUTCFullYear() !== y || day.getUTCMonth() !== mo - 1 || day.getUTCDate() !== d) return null
  const h = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(t)
  return (t - h * 3600_000) / 1000
}

const plusMonths = (n: number, now: Date) => { const d = new Date(now); d.setMonth(d.getMonth() + n); return d.getTime() / 1000 }

/** What is wrong with a person's birth date (from 150 years ago to 9 months from now, as PHP allows), if anything. */
export function dobErr(ymd: string, now = new Date()): string | null {
  const t = nyMidnight(ymd)
  if (t === null) return 'That is not a valid date.'
  if (t < plusMonths(-150 * 12, now)) return 'That date is too early.'
  if (t > plusMonths(9, now)) return 'That date is too late.'
  return null
}
