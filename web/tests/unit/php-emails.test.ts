import { describe, it, expect, vi, beforeEach } from 'vitest'

const callPhp = vi.fn()
class PhpCallError extends Error { kind: string; constructor(kind: string) { super(kind); this.kind = kind } }
vi.mock('../../src/lib/server/php-client', () => ({ callPhp, PhpCallError }))
const { phpEmails } = await import('../../src/lib/server/php-emails')

beforeEach(() => { callPhp.mockReset() })

describe('phpEmails', () => {
  it('gives the emails, with anything missing left empty', async () => {
    callPhp.mockResolvedValue({ ok: true, data: { emails: [{ id: 'a', time: 5, subject: 'Hi', files: ['x.pdf'] }] } })
    expect(await phpEmails()).toEqual([{ id: 'a', time: 5, to: '', cc: '', also: '', reply: '', subject: 'Hi', body: '', files: ['x.pdf'] }])
  })
  it('is null on a server that has no such address', async () => {
    callPhp.mockResolvedValue({ ok: false, status: 404, body: '' })
    expect(await phpEmails()).toBeNull()
    callPhp.mockRejectedValue(new PhpCallError('bad_response'))
    expect(await phpEmails()).toBeNull()
  })
  it('throws when PHP cannot be reached or refuses', async () => {
    callPhp.mockRejectedValue(new PhpCallError('network'))
    await expect(phpEmails()).rejects.toThrow()
    callPhp.mockResolvedValue({ ok: false, status: 401, body: '' })
    await expect(phpEmails()).rejects.toThrow()
  })
})
