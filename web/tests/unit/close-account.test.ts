import { describe, expect, it } from 'vitest'
import { closeDone, isDone, notDone } from '../../src/lib/close-account'

describe('close-account', () => {
  it('counts only a finished close as done', () => {
    for (const k of ['deleted', 'closed', 'drawing', 'onlymanager']) expect(isDone(k)).toBe(true)
    for (const k of ['nobank', 'draw', 'failed', 'unpaid', 'waiting']) expect(isDone(k)).toBe(false)
  })

  it('says why nothing was done', () => {
    expect(notDone('failed')).toMatch(/staff have been told/)
    expect(notDone('nobank')).toMatch(/balance first/)
  })

  it('tells a member whose draw is on its way what a returned draw means', () => {
    expect(closeDone({ outcome: 'drawing', balance: -30 } as Parameters<typeof closeDone>[0])).toMatch(/\$30.*returns the draw/)
  })
})
