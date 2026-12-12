// The admin dashboard's data, from PHP's /cgpay/admin-* endpoints (cgmembers/rcredits/forms/cgpay/admin*.inc).
// PHP decides who may see it (regional admins who may see accounts) from the live-site session.

import type { Cookies } from '@sveltejs/kit'
import { callAsMember } from './php-member'

export type AdminOverview = {
  members: { total: number, active: number }
  sponsees: { total: number }
  transactions: { last30d: number }
  grants: { pendingCount: number }
}
export type MemberRow = { uid: number, qid: string, name: string, created: number, balance: number, active: boolean }
export type SponseeRow = { uid: number, qid: string, name: string, legalName: string, balance: number, expectedGrantsTotal: number, receivedGrantsTotal: number, lastActivity: number }
export type Page<T> = { items: T[], total: number, limit: number, offset: number }

export const PAGE_SIZE = 25
const MAX_PAGE = 1_000_000

/** The page number in the URL's ?page: a whole number from 1 up, else 1. */
export function pageNum(url: URL) {
  const n = Number(url.searchParams.get('page') ?? 1)
  return Number.isInteger(n) && n >= 1 ? Math.min(n, MAX_PAGE) : 1
}

const pageArgs = (page: number) => ({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })

export const adminOverview = (cookies: Cookies) => callAsMember<AdminOverview>(cookies, '/cgpay/admin-overview')
export const adminMembers = (cookies: Cookies, page: number, q: string) => callAsMember<Page<MemberRow>>(cookies, '/cgpay/admin-members', { ...pageArgs(page), q })
export const adminSponsees = (cookies: Cookies, page: number) => callAsMember<Page<SponseeRow>>(cookies, '/cgpay/admin-sponsees', pageArgs(page))
