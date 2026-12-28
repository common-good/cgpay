// The proxies step and settings page: who votes for a member who does not vote (proxy), and who does if the proxy does not
// either (alternate). Mirrors cgmembers/rcredits/forms/proxies.inc and proxy.inc, except that both are chosen on one page, and
// a member's suggestions never include someone just for having chosen that member (nobody can tell who chose them as proxy).

import type { RowDataPacket } from 'mysql2'
import pool from './db'
import { insert, update } from './data'
import { stepDone, updateAcct, type Acct } from './acct-data'
import { myVotes } from './ballots'
import { uidRegion } from './acct-ids'
import { StepError, progress } from './steps'
import { bitMask, hasBit } from '../cg-defs'
import { proxiesErr } from '../proxies'

const PLACEHOLDERS = [2, 3] // defs.inc DEFAULT_PROXIES: accounts that never vote, for a member with nobody to choose yet

const SHARES = '"shareVotes";(i:1|s:1:"1");' // in the account's serialized data: the people they represent may see their votes

type Choice = { uid: number, name: string, group: string, shares: boolean }

const current = async (uid: number) => {
  const [rows] = await pool.query<RowDataPacket[]>('SELECT priority, proxy FROM r_proxies WHERE person = ? AND priority IN (1, 2)', [uid])
  return [1, 2].map(i => Number(rows.find(r => Number(r.priority) === i)?.proxy ?? 0))
}

/**
 * Whom the member may choose: the active people of the same community (of the same town or zip code, for a member whose community is
 * still a whole region), whoever is chosen now, and the placeholders. Grouped: people the member invited or was invited by, the member's own town, each other town, placeholders.
 */
async function choicesFor(uid: number, chosen: number[]) {
  const [[me]] = await pool.query<RowDataPacket[]>('SELECT a.community, p.city, p.state, p.zip FROM accounts a JOIN upeople p ON p.id = a.id WHERE a.id = ?', [uid])
  const ctty = Number(me.community), region = uidRegion(ctty) === ctty
  const near = '((p.state = ? AND p.city = ?) OR p.zip = ?)', nearArgs = [me.state, me.city, me.zip]
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT a.id, p.fullName, a.data REGEXP ? shares, p.city, s.abbreviation st, ${near} near,
       a.id IN (SELECT IF(inviter = ?, invitee, inviter) FROM r_invites WHERE (inviter = ? OR invitee = ?) AND invitee > 0) friend
     FROM accounts a JOIN upeople p ON p.id = a.id LEFT JOIN r_states s ON s.id = p.state
     WHERE a.id > 1 AND a.id <> ? AND NOT a.flags & ${bitMask('co')}
       AND (a.id IN (?) OR (a.community = ? AND a.flags & ${bitMask('ok')} ${region ? `AND ${near}` : ''}))
     ORDER BY p.state <> ?, st, p.city, p.fullName`,
    [SHARES, ...nearArgs, uid, uid, uid, uid, [...PLACEHOLDERS, ...chosen], ctty, ...region ? nearArgs : [], me.state])
  const choices = rows.map((r): Choice & { rank: number } => {
    const id = Number(r.id), [rank, group] = PLACEHOLDERS.includes(id) ? [3, 'Nobody I know yet'] : Number(r.friend) ? [0, 'Suggestions for you'] : Number(r.near) ? [1, 'Your town'] : [2, [r.city, r.st].filter(Boolean).join(', ') || 'Elsewhere']
    return { uid: id, name: String(r.fullName ?? ''), group, shares: !!Number(r.shares), rank }
  }).sort((a, b) => a.rank - b.rank) // stable: by town and name within a rank
  return { region, choices: choices.map(({ rank: _, ...c }) => c) }
}

/** Whether this member lets the people they represent see their votes (undefined: not asked yet). Private unless they say yes. */
export const sharing = (a: Acct) => a.data.shareVotes === undefined || a.data.shareVotes === null ? undefined : !!Number(a.data.shareVotes)

/** This account can be chosen as a proxy (see choicesFor), so it is time to ask whether to share votes. */
export const askSharing = (a: Acct, agent: number) => a.uid === agent && hasBit(a.flags, 'ok') && !hasBit(a.flags, 'co') && sharing(a) === undefined

export async function saveSharing(a: Acct, agent: number, b: Record<string, unknown>) {
  if (hasBit(a.flags, 'co')) throw new StepError('Companies do not vote.')
  if (a.uid !== agent) throw new StepError('Only the member can choose that.')
  if (typeof b.share !== 'boolean') throw new StepError('Please say yes or no.')
  await updateAcct(a.uid, { shareVotes: b.share ? 1 : 0 }, agent)
}

export type ProxyVote = { name: string, alternate: boolean, votes: { option: number, grade: number, gradeMax: number, veto: boolean }[] }

/** How the member's own proxy and alternate voted on a question, if they share their votes and voted. Never their comments, nor anyone further along: who your proxy chose is not yours to know. */
export async function sharedVotes(uid: number, question: number): Promise<ProxyVote[]> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT r.proxy, r.priority, p.fullName FROM r_proxies r JOIN accounts a ON a.id = r.proxy JOIN upeople p ON p.id = a.id
     WHERE r.person = ? AND r.priority IN (1, 2) AND a.data REGEXP ? AND a.flags & ${bitMask('ok')} ORDER BY r.priority`, [uid, SHARES])
  const all = await Promise.all(rows.map(async r => ({ name: String(r.fullName ?? ''), alternate: Number(r.priority) === 2, votes: await myVotes(Number(r.proxy), question) })))
  return all.flatMap(({ votes, ...p }) => votes ? [{ ...p, votes: votes.map(v => ({ option: v.option, grade: v.grade, gradeMax: v.gradeMax ?? -1, veto: !!v.veto })) }] : [])
}

export async function proxiesView(a: Acct, agent: number) {
  const chosen = await current(a.uid), { region, choices } = await choicesFor(a.uid, chosen.filter(Boolean))
  const alone = choices.every(c => PLACEHOLDERS.includes(c.uid)) // no real choice, so offer the placeholders
  const [proxy1, proxy2] = alone ? chosen.map((u, i) => u || PLACEHOLDERS[i]) : chosen
  return { proxy1, proxy2, choices, region, alone, ok: hasBit(a.flags, 'ok'), sharing: a.uid === agent && hasBit(a.flags, 'ok') ? !!sharing(a) : null, progress: progress(a, 'proxies') }
}

export async function saveProxies(a: Acct, b: Record<string, unknown>) {
  if (hasBit(a.flags, 'co')) throw new StepError('That page is for individual accounts only.')
  const picks = [Number(b.proxy1), Number(b.proxy2)], err = proxiesErr(picks[0], picks[1])
  if (err) throw new StepError(err)
  const { choices } = await choicesFor(a.uid, (await current(a.uid)).filter(Boolean))
  if (!picks.every(u => choices.some(c => c.uid === u))) throw new StepError('Please choose people from the lists.')
  for (const [i, proxy] of picks.entries()) {
    const key = { person: a.uid, priority: i + 1 }
    if (!(await update('r_proxies', { proxy }, key)).affectedRows) await insert('r_proxies', { ...key, proxy }) // affectedRows counts the rows matched, changed or not
  }
  await stepDone(a.uid, 'proxies')
}
