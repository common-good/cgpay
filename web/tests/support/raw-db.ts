import mysql from 'mysql2/promise'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// The test database straight from node, with the app's own DB_* settings (see reset-codes.ts, app-codes.ts).
let pool: mysql.Pool | undefined
export const db = () => pool ??= mysql.createPool({
  host: process.env.DB_HOST ?? '127.0.0.1', port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME
})

let php: mysql.Pool | undefined

/** cgmembers-frame's config.json: CG_CONFIG_PATH, or the checkout beside this one. */
export const cgConfigPath = () => process.env.CG_CONFIG_PATH ?? resolve(process.cwd(), '../../cg/config/config.json')

/** The test database as PHP's own DB user, for test data the app's user may not write. */
export function phpDb() {
  if (php !== undefined) return php
  const path = cgConfigPath()
  let c: Record<string, string>
  try { c = JSON.parse(readFileSync(path, 'utf8')).db } catch (er) { throw new Error(`The tests need cgmembers-frame's config.json (${path}; set CG_CONFIG_PATH if it is elsewhere): ${er}`) }
  if (process.env.DB_NAME && c.name !== process.env.DB_NAME) throw new Error(`${path} uses database ${c.name}, but DB_NAME is ${process.env.DB_NAME}`)
  const host = c.host === 'localhost' ? '127.0.0.1' : c.host // node may take localhost as ::1, where MariaDB often does not listen
  return php = mysql.createPool({ host, port: Number(c.port ?? 3306), user: c.user, password: c.pass, database: c.name, dateStrings: true, supportBigNumbers: true, bigNumberStrings: true })
}
