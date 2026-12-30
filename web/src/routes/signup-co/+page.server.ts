// The company form: for a signed-in member, or for a visitor, who describes the company first and then opens a personal account.
// The member's company is guessed from what they said about their work earlier (signupCo), unless that company has an account already.

import { redirect } from '@sveltejs/kit'
import type { RowDataPacket } from 'mysql2'
import type { PageServerLoad } from './$types'
import { getAcct } from '$lib/server/acct-data'
import pool from '$lib/server/db'
import { hasBit } from '$lib/cg-defs'

const text = (v: unknown) => typeof v === 'string' ? v : ''

export const load: PageServerLoad = async ({ parent }) => {
  const { user } = await parent()
  if (!user) return { manager: '', fullName: '', phone: '' }
  if (user.register) redirect(303, '/') // a cash register acts only for its company
  const acting = await getAcct(user.uid)
  const a = user.admin && acting && !hasBit(acting.flags, 'co') ? acting : await getAcct(user.agent) // an administrator opens a company account for the member they are helping
  const said = (a?.data.signupCo ?? {}) as { company?: unknown, companyPhone?: unknown }, fullName = text(said.company)
  const [had] = fullName ? await pool.query<RowDataPacket[]>('SELECT 1 FROM upeople WHERE fullName = ? LIMIT 1', [fullName]) : [[]]
  return { manager: a?.fullName ?? user.name, ...(had.length ? { fullName: '', phone: '' } : { fullName, phone: text(said.companyPhone) }) }
}
