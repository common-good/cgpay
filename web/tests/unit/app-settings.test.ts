import { describe, it, expect, vi, beforeEach } from 'vitest'

const kv = new Map<string, unknown>()
vi.mock('../../app/src/storage', () => ({ store: { get: async (k: string) => kv.get(k), set: async (k: string, v: unknown) => { kv.set(k, v) } } }))
const { settings, setSetting } = await import('../../app/src/lib/settings')

beforeEach(() => kv.clear())

describe('settings', () => {
  it('starts with every setting off', async () => {
    expect(await settings()).toEqual({ frontCamera: false, lockAccount: false, lockSettings: false })
  })
  it('turns the old single lock into both locks', async () => {
    kv.set('settings', { frontCamera: true, locked: true })
    expect(await settings()).toEqual({ frontCamera: true, lockAccount: true, lockSettings: true })
  })
  it('keeps the old lock off as both locks off', async () => {
    kv.set('settings', { locked: false })
    expect(await settings()).toEqual({ frontCamera: false, lockAccount: false, lockSettings: false })
  })
  it('lets a new lock setting win over the old lock', async () => {
    kv.set('settings', { locked: true, lockAccount: false })
    expect(await settings()).toEqual({ frontCamera: false, lockAccount: false, lockSettings: true })
  })
  it('drops the old lock at the next change, keeping its effect', async () => {
    kv.set('settings', { locked: true })
    await setSetting('lockSettings', false)
    expect(kv.get('settings')).toEqual({ frontCamera: false, lockAccount: true, lockSettings: false })
  })
})
