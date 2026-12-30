import { describe, it, expect, beforeEach, vi } from 'vitest'

const execute = vi.fn(async (..._args: unknown[]) => [{ insertId: 7, affectedRows: 1 }])
vi.mock('../../src/lib/server/db', () => ({ default: { execute: (...a: unknown[]) => execute(...a) } }))

const { ALLOWLIST, isForbidden, insert, update, remove, DataError } = await import('../../src/lib/server/data')

describe('data layer', () => {
  beforeEach(() => execute.mockClear())

  it('allowlist never holds a forbidden table', () => {
    for (const table of Object.keys(ALLOWLIST)) expect(isForbidden(table), table).toBe(false)
  })

  it('isForbidden flags users, tx_* and *_all', () => {
    for (const t of ['users', 'tx_hdrs', 'tx_entries_all', 'users_all']) expect(isForbidden(t), t).toBe(true)
    expect(isForbidden('reset_codes')).toBe(false)
  })

  it('lets node only update the sign-out columns of app_tokens', async () => {
    await update('app_tokens', { revoked: 5, trusted: 0 }, { uid: 1, revoked: null })
    await expect(insert('app_tokens', { uid: 1 })).rejects.toThrow(/not allowed/)
    await expect(remove('app_tokens', { id: 1 })).rejects.toThrow(/not allowed/)
    await expect(update('app_tokens', { tokenHash: 'x' }, { id: 1 })).rejects.toThrow(/column not allowed/)
    await expect(update('app_tokens', { id: 1 }, { id: 999 })).rejects.toThrow(/column not allowed/) // a key matches, never changes
  })

  it('lets node only update used and expiry-checked columns of app_codes, with a greater-than where', async () => {
    await update('app_codes', { usedAt: 5 }, { codeHash: 'h', usedAt: null, expires: { gt: 4 } })
    expect(execute).toHaveBeenLastCalledWith('UPDATE `app_codes` SET `usedAt` = ? WHERE `codeHash` = ? AND `usedAt` IS NULL AND `expires` > ?', [5, 'h', 4])
    await expect(insert('app_codes', { uid: 1 })).rejects.toThrow(/not allowed/)
    await expect(update('app_codes', { dest: 'x' }, { codeHash: 'h' })).rejects.toThrow(/column not allowed/)
    await expect(update('app_codes', { usedAt: 5 }, { uid: { gt: 1 } })).rejects.toThrow(/column not allowed/)
    await expect(update('app_codes', { expires: 9 }, { codeHash: 'h' })).rejects.toThrow(/column not allowed/)
  })

  it('lets node add and clear flood rows, make and spend passcodes, and trust browsers, but no more', async () => {
    await insert('flood', { event: 'e', identifier: 'i', timestamp: 1, expiration: 2 })
    await remove('flood', { event: 'e', identifier: 'i' })
    await expect(update('flood', { timestamp: 1 }, { event: 'e' })).rejects.toThrow(/not allowed/)
    await update('signin_codes', { tries: 1 }, { id: 3, tries: 0 })
    await expect(remove('signin_codes', { id: 3 })).rejects.toThrow(/not allowed/)
    await expect(update('signin_codes', { id: 9 }, { id: 3 })).rejects.toThrow(/column not allowed/)
    await update('device_trust', { lastUsed: 5 }, { id: 3 })
    await expect(remove('device_trust', { id: 3 })).rejects.toThrow(/not allowed/)
  })

  it('refuses tables not in the allowlist', async () => {
    await expect(insert('users', { uid: 1 })).rejects.toThrow(DataError)
    await expect(insert('nope', { uid: 1 })).rejects.toThrow(/not allowed/)
    await expect(remove('constructor', { id: 1 })).rejects.toThrow(DataError)
    await expect(remove('__proto__', { id: 1 })).rejects.toThrow(DataError)
    expect(execute).not.toHaveBeenCalled()
  })

  it('refuses columns not in the entry, including identifier tricks', async () => {
    await expect(insert('reset_codes', { evil: 1 })).rejects.toThrow(/column not allowed/)
    await expect(insert('reset_codes', { 'uid`) --': 1 })).rejects.toThrow(DataError)
    await expect(update('reset_codes', { tries: 1 }, { x: 1 })).rejects.toThrow(DataError)
    await expect(update('reset_codes', { constructor: 1 }, { id: 1 })).rejects.toThrow(DataError)
    expect(execute).not.toHaveBeenCalled()
  })

  it('refuses an empty where or empty set', async () => {
    await expect(update('reset_codes', { tries: 1 }, {})).rejects.toThrow(/where/)
    await expect(update('reset_codes', {}, { id: 1 })).rejects.toThrow(DataError)
    await expect(remove('reset_codes', {})).rejects.toThrow(/where/)
    await expect(insert('reset_codes', {})).rejects.toThrow(DataError)
  })

  it('builds exact parameterized SQL', async () => {
    const res = await insert('reset_codes', { uid: 5, codeHash: 'h', expires: 99 })
    expect(res.insertId).toBe(7)
    expect(execute).toHaveBeenLastCalledWith(
      'INSERT INTO `reset_codes` (`uid`, `codeHash`, `expires`) VALUES (?, ?, ?)', [5, 'h', 99])

    await update('reset_codes', { tries: 2, usedAt: 10 }, { id: 3, uid: 5 })
    expect(execute).toHaveBeenLastCalledWith(
      'UPDATE `reset_codes` SET `tries` = ?, `usedAt` = ? WHERE `id` = ? AND `uid` = ?', [2, 10, 3, 5])

    await remove('reset_codes', { id: 3 })
    expect(execute).toHaveBeenLastCalledWith('DELETE FROM `reset_codes` WHERE `id` = ?', [3])

    await update('reset_codes', { usedAt: 10 }, { id: 3, usedAt: null })
    expect(execute).toHaveBeenLastCalledWith(
      'UPDATE `reset_codes` SET `usedAt` = ? WHERE `id` = ? AND `usedAt` IS NULL', [10, 3])
  })
})
