import mysql from 'mysql2/promise'

// The test database straight from node, with the app's own DB_* settings (see reset-codes.ts, app-codes.ts).
let pool: mysql.Pool | undefined
export const db = () => pool ??= mysql.createPool({
  host: process.env.DB_HOST ?? '127.0.0.1', port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME
})
