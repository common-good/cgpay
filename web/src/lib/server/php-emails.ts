// The newest emails that test or dev would have sent (PHP's /cgpay/emails). Those servers send none; PHP keeps them instead.
// On every other server PHP has no such address, so the answer is null.

import { callPhp, PhpCallError } from './php-client'

export type Email = { id: string, time: number, to: string, cc: string, also: string, reply: string, subject: string, body: string, files: string[] }

const str = (v: unknown) => typeof v === 'string' ? v : ''

export async function phpEmails(): Promise<Email[] | null> {
  let r
  try { r = await callPhp<{ emails?: unknown }>('/cgpay/emails', { body: {} }) } catch (e) {
    if (e instanceof PhpCallError && e.kind === 'bad_response') return null // PHP's "page not found" page
    throw e
  }
  if (!r.ok && r.status !== 404) throw new Error(`PHP refused: ${r.status}`)
  if (!r.ok || !Array.isArray(r.data.emails)) return null
  return r.data.emails.map(m => ({
    id: str(m.id), time: Number(m.time) || 0, to: str(m.to), cc: str(m.cc), also: str(m.also), reply: str(m.reply), subject: str(m.subject), body: str(m.body),
    files: Array.isArray(m.files) ? m.files.map(String) : []
  }))
}
