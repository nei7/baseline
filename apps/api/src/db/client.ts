/** The one connection pool and the Drizzle handle built on it. */
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import { config } from '../config'
import * as schema from './schema'

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 })

// Without a listener an error on an idle connection (the database restarting) would crash the process.
pool.on('error', (error) => console.error('[db] idle connection error', error.message))

/** Property names in the schema are camelCase; `casing` maps them to snake_case columns. */
export const db = drizzle({ client: pool, schema, casing: 'snake_case' })

export type Db = typeof db
/** A transaction handle, or the pool itself: what functions that read and write take as their first argument. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0] | Db

export async function closeDb(): Promise<void> {
  await pool.end()
}
