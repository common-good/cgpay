import { describe, it, expect, beforeEach, vi } from 'vitest'

// savePhoto against a fake database: what node writes to u_photo, and what it refuses.
let has: boolean
const calls: unknown[][] = []
vi.mock('../../src/lib/server/db', () => ({ default: {
  query: async () => [has ? [{ uid: 5 }] : []],
  execute: async (sql: string, args: unknown[]) => { calls.push([sql.replace(/ (SET|\().*/, ''), ...args]); return [{}] }
} }))
vi.mock('../../src/lib/server/cry', () => ({ cry: (t: string, v: Buffer) => '`!' + t + v.toString('latin1'), decry: (t: string, v: Buffer) => v }))
vi.mock('../../src/lib/server/acct-data', () => ({ stepDone: async (uid: number, step: string) => { calls.push(['done', uid, step]) } }))
const { savePhoto, photoInput, photoSizes, jpegSize } = await import('../../src/lib/server/photo')

// The start of a JPEG of the given size: SOI, an APP0 segment, then a baseline frame header (SOF0)
const jpeg = (w: number, h: number) => {
  const sof = Buffer.from([0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, ...Array(9).fill(0)])
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...Array(14).fill(0)]), sof])
}
const b64 = (b: Buffer) => 'data:image/jpeg;base64,' + b.toString('base64')
const acct = (co = false) => ({ uid: 5, flags: co ? 64n : 0n, steps: 0n, risks: 0n, floor: 0, activated: 0, state: 'MA', fullName: 'A', data: {} }) as never

describe('photo', () => {
  beforeEach(() => { calls.length = 0; has = false })

  it('reads a JPEG\'s size from its frame header', () => {
    expect(jpegSize(jpeg(300, 400))).toEqual([300, 400])
    expect(jpegSize(Buffer.from('not a jpeg'))).toBeNull()
  })

  it('sizes a person\'s photo for the card, and a company\'s larger and wide', () => {
    expect(photoSizes(false)).toEqual({ photo: [300, 400], thumb: [36, 48] })
    expect(photoSizes(true)).toEqual({ photo: [1200, 900], thumb: [96, 72] })
  })

  it('saves a new photo encrypted and its thumb plain, then marks the step done', async () => {
    const p = jpeg(300, 400), t = jpeg(36, 48)
    expect(await savePhoto(acct(), photoInput({ photo: b64(p), thumb: b64(t) }))).toMatch(/uploaded/)
    expect(calls).toEqual([['INSERT INTO u_photo', 5, Buffer.from('`!H' + p.toString('latin1'), 'latin1'), t], ['done', 5, 'photo']])
  })

  it('replaces an earlier photo', async () => {
    has = true
    await savePhoto(acct(true), photoInput({ photo: b64(jpeg(1200, 900)), thumb: b64(jpeg(96, 72)) }))
    expect(calls.map(c => c[0])).toEqual(['UPDATE u_photo', 'done'])
  })

  it('refuses a photo of the wrong size or kind, and writes nothing', async () => {
    for (const [p, t] of [[jpeg(400, 300), jpeg(36, 48)], [jpeg(300, 400), jpeg(48, 36)], [Buffer.from('x'), jpeg(36, 48)]]) {
      await expect(savePhoto(acct(), photoInput({ photo: b64(p), thumb: b64(t) }))).rejects.toThrow('could not be used')
    }
    expect(calls).toEqual([])
  })

  it('goes on with the photo saved before, but only if there is one', async () => {
    await expect(savePhoto(acct(), photoInput({ keep: true }))).rejects.toThrow('Choose a photo.')
    has = true
    await savePhoto(acct(), photoInput({ keep: true }))
    expect(calls).toEqual([['done', 5, 'photo']])
  })
})
