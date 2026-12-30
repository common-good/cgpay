// Grantor typeahead for /grants/new: people who have ever been a grantor, prior donors to the sponsee first.
// Read straight from the people and grants tables (the same query as PHP's grantorAutocompleteRows, which the admin suggest still uses).

import type { RowDataPacket } from 'mysql2'
import pool from './db'

export type PersonSuggestion = {
  pid: number
  fullName: string
  email: string
  phone: string
  address: string
  city: string
  state: number | null
  zip: string
}

const s = (v: unknown) => String(v ?? '')

export async function autocompletePeople(uid: number, q: string, limit = 20): Promise<PersonSuggestion[]> {
  const n = Math.max(1, Math.min(50, Math.trunc(limit) || 20))
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT p.pid, p.fullName, p.email, p.phone, p.address, p.city, p.state, p.zip FROM people p
     WHERE p.fullName LIKE ? AND p.pid IN (SELECT DISTINCT pid FROM grants WHERE pid IS NOT NULL)
     ORDER BY CASE WHEN p.pid IN (SELECT DISTINCT pid FROM grants WHERE uid = ? AND pid IS NOT NULL) THEN 0 ELSE 1 END, p.fullName
     LIMIT ${n}`, [`%${q}%`, uid])
  return rows.map(r => ({ pid: Number(r.pid), fullName: s(r.fullName), email: s(r.email), phone: s(r.phone), address: s(r.address), city: s(r.city), state: r.state == null ? null : Number(r.state), zip: s(r.zip) }))
}
