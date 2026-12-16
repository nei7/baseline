/** Applies pending migrations and exits. The server does the same on start; this is for doing it by hand. */
import { closeDb } from '../src/db/client'
import { runMigrations } from '../src/db/migrate'

await runMigrations()
console.log('database schema is up to date')
await closeDb()
