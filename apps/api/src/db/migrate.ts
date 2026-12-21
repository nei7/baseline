/**
 * Applies the SQL migrations in apps/api/drizzle. The server runs this before it starts
 * listening, so a deployment never serves requests against an older schema.
 */
import { resolve } from 'node:path'
import { sql } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { seedFoodCatalog } from '../nutrition/catalog'
import { seedShopFoods } from '../nutrition/shop-foods'
import { seedRecipeCatalog } from '../nutrition/recipe-catalog'
import { seedExerciseCatalog } from '../training/catalog'
import { db } from './client'

const MIGRATIONS = resolve(import.meta.dirname, '../../drizzle')

/** Any number that no other part of the app uses for an advisory lock. */
const MIGRATION_LOCK = 4_815_162_342

export async function runMigrations(): Promise<void> {
  // Two instances starting at once (a rolling deploy) must not migrate at the same time. The lock
  // belongs to the transaction and is released when it ends.
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${MIGRATION_LOCK})`)
    await migrate(tx as unknown as typeof db, { migrationsFolder: MIGRATIONS })
    // Data that ships with the code, kept in step with it the same way the schema is.
    await seedExerciseCatalog(tx)
    await seedFoodCatalog(tx)
    await seedShopFoods(tx)
    // After the foods: what a dish contains is worked out from them.
    await seedRecipeCatalog(tx)
  })
}
