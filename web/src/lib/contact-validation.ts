// The contact step's field checks, in the browser and again on the server, as PHP's u\badZip, u\poAddress,
// u\normalizeCase, u\parseAddr and w\tenure do them. Name, email and phone use signup-validation's checks.

export const US_COUNTRY_ID = 1228
export const CA_COUNTRY_ID = 1039
export const MONTH_SECS = 30.4368 * 24 * 3600

export const cleanZip = (z: string) => z.replace(/[^A-Za-z0-9-]/g, '')

export function badZip(z: string, country = US_COUNTRY_ID) {
  const re = country === US_COUNTRY_ID ? /^\d{5}(-\d{4})?$/ : country === CA_COUNTRY_ID ? /^(?!.*[DFIOQU])[A-VXY]\d[A-Z] ?\d[A-Z]\d$/ : /.*/
  if (!cleanZip(z)) return 'Please enter your ZIP code.'
  return re.test(cleanZip(z)) ? null : 'US zipcodes must be 5 digits, possibly followed by a hyphen and 4 more digits.'
}

export const poAddress = (a: string) => / box |pob /i.test(a)
export const PO_ERROR = 'Your physical location address cannot be a Post Office box.'

// PHP's ucwords capitalizes only ASCII letters, after a space, tab or line break.
const ucwords = (s: string) => s.replace(/(^|[ \t\r\n\f\v])([a-z])/g, (_, p, c) => p + c.toUpperCase())

/** A value typed all in lower or all in upper case gets capitals at the start of each word; mixed case stays. */
export function normalizeCase(s: string) {
  if (!s) return ''
  if (s !== s.toLowerCase() && s !== s.toUpperCase()) return s
  if (s.startsWith('POB ')) return s
  return ucwords(s.toLowerCase())
}

/** Months at the current address, from years and months typed (null and the message if they will not do). */
export function tenure(years: string, months: string): [number | null, string | null] {
  const [y, m] = [years, months].map(v => v.trim())
  if (!+y && !+m) return [null, 'You must say how long you\'ve been there.']
  if (![y, m].every(v => v === '' || /^\d+(\.\d+)?$/.test(v))) return [null, 'How-long: The amount must be a number.']
  return [+y * 12 + +m, null]
}

// PHP's u\parseAddr: "street, city, ST zip" into its parts (the state upper case).
export function parseAddr(addr: string): [string, string, string, string] {
  if ((addr.match(/\//g) ?? []).length > 1) addr = addr.replaceAll('/', ',')
  const parts = addr.trim().split(',')
  if (parts.length === 1) return ['', '', '', addr]
  let [st, zip, country] = (parts.pop()!.trim().toUpperCase() + '  ').split(' ')
  if (/^\d+$/.test(st) && !zip && !country) [zip, st] = [st, parts.pop()!.trim()]
  else if (!country && !/^[A-Z][A-Z]$/.test(st)) st = 'ER'
  const city = (parts.pop() ?? '').trim()
  return [parts.join(', '), city, st, zip]
}
