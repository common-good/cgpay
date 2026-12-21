// The company step: what a company does, sells and is called for short, its categories, size and founding, and (advanced) its
// logo, description and invoice nudges. Mirrors cgmembers/rcredits/forms/company.inc, whose page PHP keeps after setup.
// Company fields go to u_company without a changes row, as Acct::setCo writes them.

import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import type { RowDataPacket } from 'mysql2'
import { env } from '$env/dynamic/private'
import pool from './db'
import { insert, remove, update } from './data'
import { stepDone, type Acct } from './acct-data'
import { mainQid } from './acct-ids'
import { confPath } from './cgconf'
import { fetchPublic } from './fetch-public'
import { StepError, progress } from './steps'
import { hasBit, stepNum } from '../cg-defs'
import { cleanSelling, companyErr, type CompanyFields } from '../company-validation'
import { nyMidnight } from '../verifyid-validation'

const [CO_PRIVATE, CO_TIP, APP_CANS, APP_CAN_BITS, CO_APP_DFTS] = [13, 30, 15, 7, [0, 1, 7, 8, 11, 12]] // defs.inc
const STALE_NUDGE = 7
const COLS = ['description', 'shortDesc', 'website', 'selling', 'employees', 'gross', 'staleNudge', 'giftThanks', 'founded']
const bit = (flags: bigint, i: number) => (flags >> BigInt(i) & 1n) === 1n
const logoDir = () => env.LOGO_DIR || resolve(dirname(confPath()), '../cgPhotoTemp/logos') // PHP's LOGO_DIR in a checkout: <cg>/config/config.json

export type CompanyInput = CompanyFields & { website: string, logo: string, description: string, giftThanks: string, private: boolean, tips: boolean, cats: number[] }

const ymd = (t: number) => t ? new Date(t * 1000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) : ''

export async function companyView(a: Acct) {
  if (!hasBit(a.flags, 'co')) return null
  const [[co]] = await pool.query<RowDataPacket[]>(`SELECT ${COLS.map(k => `\`${k}\``).join(', ')}, CAST(coFlags AS CHAR) coFlags FROM u_company WHERE uid = ?`, [a.uid])
  const [mine] = await pool.query<RowDataPacket[]>('SELECT iid FROM r_user_industries WHERE uid = ?', [a.uid])
  const [all] = await pool.query<RowDataPacket[]>('SELECT iid, industry, parent FROM r_industries ORDER BY IFNULL(parent, iid), iid')
  const flags = BigInt(co?.coFlags ?? 0), s = (k: string) => String(co?.[k] ?? '')
  return {
    name: a.fullName, shortDesc: s('shortDesc'), selling: s('selling'), website: s('website'), description: s('description'), giftThanks: s('giftThanks'),
    employees: s('employees'), gross: s('gross'), staleNudge: String(co?.staleNudge || STALE_NUDGE), founded: ymd(Number(co?.founded ?? 0)),
    private: bit(flags, CO_PRIVATE), tips: bit(flags, CO_TIP), cats: mine.map(r => Number(r.iid)),
    allCats: all.map(r => ({ iid: Number(r.iid), name: String(r.industry), sub: r.parent != null })), progress: progress(a, 'company')
  }
}

const s = (v: unknown) => typeof v === 'string' ? v : ''
export const companyInput = (b: Record<string, unknown>): CompanyInput => ({
  ...Object.fromEntries(['shortDesc', 'selling', 'employees', 'gross', 'founded', 'staleNudge', 'website', 'logo', 'description', 'giftThanks'].map(k => [k, s(b[k])])) as CompanyFields & { website: string, logo: string, description: string, giftThanks: string },
  private: b.private === true, tips: b.tips === true, cats: Array.isArray(b.cats) ? b.cats.map(Number).filter(n => Number.isInteger(n) && n > 0) : []
})

async function siteExists(site: string) {
  const r = await fetchPublic(`https://${site}`, 2_000_000)
  return !!r && r.status !== 404
}

async function saveLogo(a: Acct, url: string) {
  const r = await fetchPublic(/^https?:\/\//i.test(url) ? url : `https://${url}`)
  if (!r || r.status !== 200 || !r.type.startsWith('image/')) throw new StepError('That logo URL does not exist (or is not a picture).')
  await mkdir(logoDir(), { recursive: true })
  await writeFile(resolve(logoDir(), mainQid(a.uid)), r.body)
}

/** Save the step, as formCompany_submit does, and mark it done. Throws StepError for the member. */
export async function saveCompany(a: Acct, input: CompanyInput) {
  if (!hasBit(a.flags, 'co')) throw new StepError('This is not a company account.')
  const err = companyErr(input)
  if (err) throw new StepError(err)
  const website = input.website.trim().replace(/^https?:\/\//i, '')
  if (website && !await siteExists(website)) throw new StepError('That website URL does not exist.')
  if (input.logo.trim()) await saveLogo(a, input.logo.trim())
  const [[co]] = await pool.query<RowDataPacket[]>('SELECT CAST(coFlags AS CHAR) coFlags FROM u_company WHERE uid = ?', [a.uid])
  if (!co) throw new StepError('This company has no company record yet. Please ask for help.')
  let flags = BigInt(co.coFlags ?? 0)
  const set = (i: number, on: boolean) => { flags = on ? flags | 1n << BigInt(i) : flags & ~(1n << BigInt(i)) }
  set(CO_PRIVATE, input.private)
  set(CO_TIP, input.tips)
  if (!bit(a.steps, stepNum('company')) && !bit(flags, APP_CANS + APP_CAN_BITS)) for (const i of CO_APP_DFTS) set(APP_CANS + i, true) // the app's default permissions, as setDftAppCans at first setup
  const selling = cleanSelling(input.selling) as { lines: string[] }
  await update('u_company', {
    shortDesc: input.shortDesc.trim(), selling: selling.lines.join('\n'), website, description: input.description, giftThanks: input.giftThanks,
    employees: Number(input.employees), gross: Number(input.gross), staleNudge: Number(input.staleNudge), founded: nyMidnight(input.founded), coFlags: flags.toString()
  }, { uid: a.uid })
  await remove('r_user_industries', { uid: a.uid }) // replaced whole, so choosing none clears them (PHP's form cannot)
  for (const iid of input.cats) await insert('r_user_industries', { uid: a.uid, iid })
  await stepDone(a.uid, 'company')
}
