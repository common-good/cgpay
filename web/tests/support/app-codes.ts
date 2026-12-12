import { db } from './raw-db'
import { phpQ } from './test-reset'

// The app_codes table (one-time codes that open a live page), straight from the database: the PHP test endpoint does not know it.
type Rows = Record<string, unknown>[]

export default {
  async rows(): Promise<Rows> { return (await db().execute('SELECT * FROM app_codes ORDER BY id'))[0] as Rows },

  /** Change all of a member's codes: each row has the uid and the fields to set. As PHP's DB user: node's own may update only usedAt. */
  async update(rows: Rows) {
    for (const { uid, ...set } of rows) {
      const ks = Object.keys(set)
      await phpQ()(`UPDATE app_codes SET ${ks.map(k => `\`${k}\` = ?`).join(', ')} WHERE uid = ?`, [...Object.values(set), uid])
    }
  }
}
