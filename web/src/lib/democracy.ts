const day = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' })

/** A unix time as a date, like Mar 12, 2022. */
export const fmtDay = (t: number) => day.format(t * 1000)

/** Text that may hold HTML (written by a community admin in PHP's forms) as plain text. */
export const plain = (s: string) => s.replace(/<(br|\/p|\/div|\/li)\b[^>]*>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').trim()
