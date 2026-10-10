import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { seedSql, SQLITE_RELATIVE_PATH } from './seed'

let db: Database.Database | null = null

function resolveSqlitePath(): string {
  const fromEnv = process.env.SQLITE_PATH
  if (fromEnv) return path.resolve(fromEnv)
  return path.resolve(process.cwd(), SQLITE_RELATIVE_PATH)
}

function hasDomainSchema(database: Database.Database): boolean {
  const row = database
    .prepare(
      `SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name='geometry_assets'`,
    )
    .get() as { n: number }
  return row.n > 0
}

/** Open (or create+seed) the local SQLite domain store. */
export function getDb(): Database.Database {
  if (db) return db

  const sqlitePath = resolveSqlitePath()
  fs.mkdirSync(path.dirname(sqlitePath), { recursive: true })

  db = new Database(sqlitePath)
  db.pragma('foreign_keys = ON')

  if (!hasDomainSchema(db)) {
    db.exec(seedSql)
  }

  return db
}

export function getSqlitePath(): string {
  return resolveSqlitePath()
}

export function reseedDb(): void {
  getDb().exec(seedSql)
}
