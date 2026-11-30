// Mirrors cgmembers-frame u\pwScore (cg-util.inc) and pwScore in js/scraps.js: 1 point for each of
// {unicode, uppercase, lowercase, digit, punctuation} present, plus length/7, after each common word
// (PW_COMMON) or word of the member's own (avoid) inside the password shrinks to its first letter.
// The server is the final judge (u\okPass); this drives the inline strength meter and the signup check.

export const PW_MIN_SCORE = 5.14

// Copy of PW_COMMON in cgmembers-frame defs.inc (move to cg-defs.ts once that exists).
const PW_COMMON = 'password passw0rd p4ssword passwd pass1234 letmein welcome admin administrator login root toor guest '
  + 'testing changeme default master secret access trustno1 temp1234 qwerty qwertyuiop qwerty123 asdfgh '
  + 'asdfghjkl zxcvbn zxcvbnm azerty 1qaz2wsx 1q2w3e 123456 1234567 12345678 123456789 1234567890 654321 '
  + '111111 000000 121212 112233 123123 abc123 abcd1234 abcdef abcdefg 7777777 888888 iloveyou iloveu forever '
  + 'lovely family friend friends money dollar bitcoin blessed jesus heaven nothing anything monkey dragon '
  + 'sunshine football baseball basketball soccer hockey golf1234 batman superman spiderman starwars pokemon '
  + 'naruto matrix shadow ninja hunter killer ranger tiger eagle freedom princess angel angels babygirl '
  + 'butterfly flower cookie cheese chocolate pepper ginger rainbow thunder lightning michael jennifer jessica '
  + 'ashley daniel andrew joshua matthew jordan nicole hannah thomas charlie jackson george robert william '
  + 'richard david james harley buster bailey maggie samantha elizabeth christopher anthony brandon austin '
  + 'taylor computer internet monday sunday friday mustang ferrari porsche corvette yankees cowboys liverpool '
  + 'arsenal chelsea barcelona madrid samsung google january february april june july august september october '
  + 'november december summer winter spring autumn commongood common cgpay cgmembers rcredits rcredit'

const len = (s: string) => [...s].length // characters, as PHP's mb_strlen counts them
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// The character kinds: non-ASCII, capital, lower case, digit, other (as PHP has it, "[" is not "other").
const KINDS = [/[^\u0000-\u007f]/, /[A-Z]/, /[a-z]/, /[0-9]/, /[^[A-Za-z0-9]/]

/** The member's own words a password must not lean on: name parts and the email's local part, 4+ characters (u\pwAvoid). */
export function pwAvoid(fullName = '', email = ''): string[] {
  return [...fullName.split(/[\s,]+/), email.split('@')[0] ?? ''].filter(w => len(w) >= 4)
}

export function pwScore(s: string, avoid: string[] = []): number {
  if (!s) return 0
  const words = [...PW_COMMON.split(' '), ...avoid].filter(w => len(w) >= 4).sort((a, b) => len(b) - len(a))
  for (const w of words) s = s.replace(new RegExp(escapeRegExp(w), 'giu'), m => [...m][0])
  return KINDS.reduce((n, re) => n + (re.test(s) ? 1 : 0), 0) + len(s) / 7
}

export function pwStrengthRatio(s: string, avoid: string[] = []): number {
  return Math.min(1, pwScore(s, avoid) / PW_MIN_SCORE)
}
