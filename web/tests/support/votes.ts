import { ballotId, seal, unseal, type Said } from '../../src/lib/server/sealed'
import { EVENT_IDS, type Q } from './test-reset'

// Members' votes, which node stores encrypted and without saying whose (src/lib/server/ballots.ts), as one row per voter and option.
const secret = () => process.env.VOTE_SECRET!
type Rows = Record<string, unknown>[]

/** Votes: question, voter, option, grade, gradeMax, veto, text. A voter with a ballot that cannot be read shows without the rest. */
export async function voteRows(q: Q): Promise<Rows> {
  const who = await q('SELECT b.question, b.voter, s.id, s.votes FROM r_ballots b JOIN r_questions q ON q.id = b.question LEFT JOIN r_sealed_ballots s ON s.question = b.question WHERE q.event >= ? ORDER BY b.question, b.voter', [EVENT_IDS[0]])
  return who.filter(r => r.id === ballotId(secret(), Number(r.question), Number(r.voter)))
    .flatMap(({ question, voter, id, votes }) => unseal(secret(), String(id), String(votes)).map(({ veto, ...v }) => ({ question, voter, ...v, veto: veto ? 1 : 0 })))
}

/** Votes as the ballot page records them: question, voter, option and grade, with gradeMax, veto (1) and text if any. */
export async function insertVotes(q: Q, rows: Rows) {
  const ballots = new Map<string, { question: number, voter: number, votes: Said[] }>()
  for (const { question, voter, ...v } of rows) {
    const k = `${question}/${voter}`, b = ballots.get(k) ?? { question: Number(question), voter: Number(voter), votes: [] }
    b.votes.push({ option: Number(v.option), grade: Number(v.grade), gradeMax: Number(v.gradeMax || -1), veto: !!Number(v.veto ?? 0), text: String(v.text ?? '') })
    ballots.set(k, b)
  }
  for (const { question, voter, votes } of ballots.values()) {
    const id = ballotId(secret(), question, voter)
    await q('INSERT INTO r_ballots SET ?', [{ question, voter, proxy: voter, created: Math.floor(Date.now() / 1000) }])
    await q('INSERT INTO r_sealed_ballots SET ?', [{ id, question, votes: seal(secret(), id, votes) }])
  }
}
