import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createHash } from 'node:crypto'

const query = vi.fn(async (..._a: unknown[]): Promise<unknown> => [[{ id: 4, uid: 9 }]])
const execute = vi.fn(async (..._a: unknown[]) => [{ affectedRows: 2 }])
vi.mock('../../src/lib/server/db', () => ({ default: { query: (...a: unknown[]) => query(...a), execute: (...a: unknown[]) => execute(...a) } }))

const { revokeToken, sha256 } = await import('../../src/lib/server/app-token')

describe('revokeToken', () => {
  beforeEach(() => { query.mockClear(); execute.mockClear() })

  it('looks the token up by its hash, live ones only', async () => {
    await revokeToken('tok', false, 100)
    expect(query).toHaveBeenCalledWith(expect.stringContaining('tokenHash = ? AND revoked IS NULL AND expires > ?'), [createHash('sha256').update('tok').digest('hex'), 100])
    expect(sha256('tok')).toHaveLength(64)
  })

  it('signs out just this token', async () => {
    expect(await revokeToken('tok', false, 100)).toBe(2)
    expect(execute).toHaveBeenCalledTimes(1)
    expect(execute).toHaveBeenCalledWith('UPDATE `app_tokens` SET `revoked` = ? WHERE `id` = ?', [100, 4])
  })

  it('signs out all the member\'s tokens and ends their trust', async () => {
    await revokeToken('tok', true, 100)
    expect(execute).toHaveBeenNthCalledWith(1, 'UPDATE `app_tokens` SET `revoked` = ?, `trusted` = ? WHERE `uid` = ? AND `revoked` IS NULL', [100, 0, 9])
    expect(execute).toHaveBeenNthCalledWith(2, 'UPDATE `app_tokens` SET `trusted` = ? WHERE `uid` = ?', [0, 9])
  })

  it('writes nothing for a token that is not live', async () => {
    query.mockResolvedValueOnce([[]])
    expect(await revokeToken('nope', true, 100)).toBeNull()
    expect(execute).not.toHaveBeenCalled()
  })
})
