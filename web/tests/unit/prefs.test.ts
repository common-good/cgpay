import { describe, it, expect, beforeEach, vi } from 'vitest'

const flags = (...ks: number[]) => ks.reduce((n, k) => n | 1n << BigInt(k), 0n)
const acct = vi.fn()
const updateAcct = vi.fn(async (..._a: unknown[]) => ({}))
const stepDone = vi.fn(async (..._a: unknown[]) => undefined)
const tell = vi.fn(async (..._a: unknown[]) => {})
vi.mock('../../src/lib/server/acct-data', () => ({
  getAcct: (...a: unknown[]) => acct(...a), inTx: async (f: (c: unknown) => unknown) => f('conn'),
  updateAcct: (...a: unknown[]) => updateAcct(...a), stepDone: (...a: unknown[]) => stepDone(...a)
}))
vi.mock('../../src/lib/server/php-tell', () => ({ tellAdmin: (...a: unknown[]) => tell(...a) }))

const php = vi.fn(async (..._a: unknown[]) => ({ ok: true, message: 'Thanks!' }))
let on = false
vi.mock('../../src/lib/server/gift', () => ({ statementGiftOn: async () => on }))
vi.mock('../../src/lib/server/php-gift', () => ({ phpStatementGift: (...a: unknown[]) => php(...a) }))

const { prefsView, savePrefs } = await import('../../src/lib/server/prefs')
const { StepError } = await import('../../src/lib/server/steps')
const { stepNum } = await import('../../src/lib/cg-defs')
const DONE = 1n << BigInt(stepNum('preferences')) // steps: preferences saved before
const base = { uid: 5, flags: 0n, steps: DONE, risks: 0n, floor: -50, activated: 0, state: 'MA', fullName: 'Dee Four', data: {} }
const BANK = 1n << 3n // risks: hasBank
const B = { co: 6, roundup: 8, nosearch: 10, refill: 5, paper: 17, underage: 19, debt: 20 }

describe('prefsView', () => {
  it('reads the choices from flags and data', () => {
    const v = prefsView({ ...base, flags: flags(B.roundup, B.paper), data: { snap: 1 } })
    expect(v.values).toMatchObject({ roundup: true, paper: true, snap: true, secret: false, debt: false })
    expect(prefsView({ ...base, data: { snap: '0' } }).values.snap).toBe(false)
    expect(prefsView({ ...base, data: { snap: '1' } }).values.snap).toBe(true)
    expect(v.limit).toBe(50)
    expect(v.snapList).toContain(', HIP')
    expect(prefsView({ ...base, state: 'NY' }).snapList).not.toContain(', HIP')
  })

  it('shows the statements choice only once the account has made it', () => {
    expect(prefsView({ ...base, steps: 0n }).chosen).toBe(false)
    expect(prefsView({ ...base, steps: 0n, flags: flags(B.paper) }).chosen).toBe(true)
    expect(prefsView(base).chosen).toBe(true)
  })

  it('allows debt only with a bank and refills, or when it is already on', () => {
    expect(prefsView(base).debtOk).toBe(false)
    expect(prefsView({ ...base, risks: BANK }).debtOk).toBe(false)
    expect(prefsView({ ...base, risks: BANK, flags: flags(B.refill) }).debtOk).toBe(true)
    expect(prefsView({ ...base, flags: flags(B.debt) }).debtOk).toBe(true)
  })
})

describe('savePrefs', () => {
  beforeEach(() => { vi.clearAllMocks(); on = false; acct.mockResolvedValue(base) })

  it('saves in one transaction, marks the step done and tells the staff about a new paper or SNAP request', async () => {
    await savePrefs(5, 9, { roundup: true, paper: true, snap: true }, false)
    expect(updateAcct).toHaveBeenCalledWith(5, { roundup: true, paper: true, snap: 1 }, 9, 'conn')
    expect(stepDone).toHaveBeenCalledWith(5, 'preferences', 'conn')
    expect(tell).toHaveBeenCalledWith('Dee Four wants paper statements', 'paper', 5)
    expect(tell).toHaveBeenCalledWith('Dee Four has SNAP', 'SNAP', 5)
  })

  it('does not tell the staff again about a choice that was already made', async () => {
    acct.mockResolvedValue({ ...base, flags: flags(B.paper), data: { snap: 1 } })
    await savePrefs(5, 9, { paper: true, snap: true }, false)
    expect(tell).not.toHaveBeenCalled()
  })

  it('leaves out choices a company or an underage account does not have', async () => {
    acct.mockResolvedValue({ ...base, flags: flags(B.co) })
    await savePrefs(5, 9, { roundup: true, snap: true, nosearch: true, secret: true })
    expect(updateAcct).toHaveBeenLastCalledWith(5, { secret: true }, 9, 'conn')
    acct.mockResolvedValue({ ...base, flags: flags(B.underage) })
    await savePrefs(5, 9, { debt: true, balFirst: true })
    expect(updateAcct).toHaveBeenLastCalledWith(5, { balFirst: true }, 9, 'conn')
  })

  it('refuses to turn debt on without a bank and refills, but lets it be turned off', async () => {
    await expect(savePrefs(5, 9, { debt: true })).rejects.toThrow(StepError)
    expect(updateAcct).not.toHaveBeenCalled()
    acct.mockResolvedValue({ ...base, flags: flags(B.debt) })
    await savePrefs(5, 9, { debt: false })
    expect(updateAcct).toHaveBeenCalledWith(5, { debt: false }, 9, 'conn')
  })

  it('refuses to save without a statements choice, unless one was made before', async () => {
    acct.mockResolvedValue({ ...base, steps: 0n })
    await expect(savePrefs(5, 9, { roundup: true })).rejects.toThrow('Choose how you want to receive statements.')
    await savePrefs(5, 9, { paper: false })
    expect(updateAcct).toHaveBeenCalledWith(5, { paper: false }, 9, 'conn')
  })

  it('starts the donation for printed statements, or ends it, only when that changes', async () => {
    expect(await savePrefs(5, 9, { paper: true }, true)).toBe('Your information has been saved. Thanks!')
    expect(php).toHaveBeenCalledWith(5, true)
    expect(updateAcct).toHaveBeenCalledWith(5, { paper: true }, 9, 'conn')
    on = true
    php.mockClear()
    expect(await savePrefs(5, 9, { paper: true }, true)).toBeUndefined()
    await savePrefs(5, 9, { secret: true })
    expect(php).not.toHaveBeenCalled()
    await savePrefs(5, 9, { paper: true }, false)
    await savePrefs(5, 9, { paper: false }, true)
    expect(php.mock.calls).toEqual([[5, false], [5, false]])
  })

  it('saves nothing when the donation fails, or for printed statements without a word on it', async () => {
    await expect(savePrefs(5, 9, { paper: true })).rejects.toThrow('Choose how you want to receive statements.')
    php.mockResolvedValueOnce({ ok: false, message: 'Not enough funds.' })
    await expect(savePrefs(5, 9, { paper: true }, true)).rejects.toThrow('Not enough funds.')
    expect(updateAcct).not.toHaveBeenCalled()
  })

  it('refuses an unknown account', async () => {
    acct.mockResolvedValue(undefined)
    await expect(savePrefs(5, 9, {})).rejects.toThrow(StepError)
  })
})
