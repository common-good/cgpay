// The photo step: the member's photo (a company's logo picture), cropped and shrunk in the browser, saved as PHP's
// Acct::updatePhoto saves it: u_photo.photo H-encrypted, u_photo.thumb plain. u_photo is in PHP's TRACK_DELETED, so it
// has its own code here rather than an entry in data.ts; node never deletes a photo (an admin does that on PHP's page).

import type { RowDataPacket } from 'mysql2/promise'
import pool from './db'
import { CO_ASPECT, CO_PHOTO_FACTOR, FACE_ASPECT, R_PHOTO_HEIGHT, R_PHOTO_WIDTH, THUMB_FACTOR, hasBit } from '../cg-defs'
import { cry, decry } from './cry'
import { stepDone, type Acct } from './acct-data'
import { StepError, progress } from './steps'

const MAX_PHOTO = 360_000, MAX_THUMB = 20_000 // base64 in a JSON body, under adapter-node's 512K limit

/** The pixel sizes the browser must make: photo and thumb, [width, height]. */
export function photoSizes(co: boolean) {
  const [w, h] = co ? CO_ASPECT : FACE_ASPECT, f = (co ? 2 : 1) * THUMB_FACTOR
  return { photo: co ? [R_PHOTO_HEIGHT * CO_PHOTO_FACTOR, R_PHOTO_WIDTH * CO_PHOTO_FACTOR] : [R_PHOTO_WIDTH, R_PHOTO_HEIGHT], thumb: [w * f, h * f] }
}

const row = async (uid: number, k: string) => (await pool.query<RowDataPacket[]>(`SELECT ${k} FROM u_photo WHERE uid = ? LIMIT 1`, [uid]))[0][0]

export const hasPhoto = async (uid: number) => !!await row(uid, 'uid')

async function current(uid: number) {
  const r = await row(uid, 'photo')
  return r?.photo?.length ? decry('H', r.photo as Buffer) : null
}

export async function photoView(a: Acct) {
  const co = hasBit(a.flags, 'co'), p = await current(a.uid)
  return { co, sizes: photoSizes(co), photo: p && `data:image/jpeg;base64,${p.toString('base64')}`, progress: progress(a, 'photo') }
}

export type PhotoInput = { photo: Buffer, thumb: Buffer, keep: boolean }
const b64 = (v: unknown) => typeof v === 'string' ? Buffer.from(v.replace(/^data:image\/jpeg;base64,/, ''), 'base64') : Buffer.alloc(0)
export const photoInput = (b: Record<string, unknown>): PhotoInput => ({ photo: b64(b.photo), thumb: b64(b.thumb), keep: b.keep === true })

/** A JPEG's [width, height] from its first frame header (SOF0-SOF15 but DHT, JPG and DAC), or null if it is not a JPEG. */
export function jpegSize(b: Buffer): [number, number] | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null
    const m = b[i + 1], len = b.readUInt16BE(i + 2)
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]
    i += 2 + len
  }
  return null
}

const fits = (b: Buffer, size: number[], max: number) => b.length <= max && jpegSize(b)?.join() === size.join()

/** Save the photo and its thumb (replacing any earlier ones), or with keep go on with the photo saved before; and mark the step done. */
export async function savePhoto(a: Acct, { photo, thumb, keep }: PhotoInput) {
  if (keep) {
    if (!await hasPhoto(a.uid)) throw new StepError('Choose a photo.')
    await stepDone(a.uid, 'photo')
    return
  }
  const sizes = photoSizes(hasBit(a.flags, 'co'))
  if (!fits(photo, sizes.photo, MAX_PHOTO) || !fits(thumb, sizes.thumb, MAX_THUMB)) throw new StepError('That photo could not be used. Choose it again and try once more.')
  const enc = Buffer.from(cry('H', photo), 'latin1')
  if (await hasPhoto(a.uid)) await pool.execute('UPDATE u_photo SET photo = ?, thumb = ? WHERE uid = ?', [enc, thumb, a.uid])
  else await pool.execute('INSERT INTO u_photo (uid, photo, thumb) VALUES (?, ?, ?)', [a.uid, enc, thumb])
  await stepDone(a.uid, 'photo')
  return 'Your photo was successfully uploaded.'
}
