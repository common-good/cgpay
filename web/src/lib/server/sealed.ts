// Secret ballots. r_ballots says who voted; r_sealed_ballots holds how, encrypted, under a code that cannot be worked out without the
// app's secret. So nobody who reads the database learns how anyone voted, nor how a vote is going. Pure functions, so tests can use them.

import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'
import type { Vote } from '../tally'

/** A vote on one option, with the voter's comment, or the reason for a veto. */
export type Said = Vote & { text?: string }

const mac = (secret: string, use: string) => {
  if (!secret) throw new Error('VOTE_SECRET is not set')
  return createHmac('sha256', secret).update(use).digest()
}

/** The code a voter's ballot on a question is filed under. */
export const ballotId = (secret: string, question: number, voter: number) => mac(secret, `ballot:${question}:${voter}`).toString('hex')

/**
 * The code a ballot is listed under once it is counted. Not the one it is filed under: someone who watched the database during the vote
 * could tell from the times whose row is whose, and must not find those rows in the list.
 */
export const listCode = (secret: string, id: string) => mac(secret, `list:${id}`).toString('hex').slice(0, 12)

const PAD = 1024 // stored ballots have lengths in steps of this many bytes, so the length does not tell which published votes and comments are in it

/** The order in which this voter sees the options: N as listed, S shuffled, Z reversed for half of the voters. The same every time. */
export function voterOrder<T extends { id: number }>(secret: string, how: string, question: number, voter: number, options: T[]) {
  const by = (id: number | string) => mac(secret, `order:${question}:${voter}:${id}`)
  if (how === 'S') return options.map(o => ({ o, k: by(o.id).toString('hex') })).sort((a, b) => a.k < b.k ? -1 : 1).map(x => x.o)
  return how === 'Z' && by('reverse')[0] & 1 ? [...options].reverse() : options
}

/** Encrypt a ballot. It opens only under its own code (id), so nobody can swap ballots in the database unnoticed. */
export function seal(secret: string, id: string, votes: Said[]) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', mac(secret, 'votes'), iv).setAAD(Buffer.from(id))
  const said = Buffer.from(JSON.stringify(votes)), padded = Buffer.concat([said, Buffer.alloc((PAD - said.length % PAD) % PAD, ' ')])
  const text = Buffer.concat([c.update(padded), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), text]).toString('base64')
}

/** The votes on an encrypted ballot. Throws if it was changed or moved, or the secret is another one. */
export function unseal(secret: string, id: string, sealed: string): Said[] {
  const b = Buffer.from(sealed, 'base64'), d = createDecipheriv('aes-256-gcm', mac(secret, 'votes'), b.subarray(0, 12)).setAAD(Buffer.from(id)).setAuthTag(b.subarray(12, 28))
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'))
}
