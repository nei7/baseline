/** Rules the schema must keep as tables are added. */
import { sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { db } from '../src/db/client'
import { as, createPerson, validProfile } from './helpers'

/** Better Auth writes these itself, including their updated_at. */
const AUTH_TABLES = ['users', 'sessions', 'accounts', 'verifications']

async function column<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  const result = await db.execute(query)
  return result.rows.map((row) => Object.values(row)[0] as T)
}

describe('updated_at', () => {
  it('is kept by a trigger on every table that has the column', async () => {
    const tables = await column<string>(
      sql`select table_name from information_schema.columns where table_schema = 'public' and column_name = 'updated_at' order by table_name`
    )
    const triggers = new Set(await column<string>(sql`select trigger_name from information_schema.triggers where trigger_schema = 'public'`))
    const missing = tables.filter((table) => !AUTH_TABLES.includes(table) && !triggers.has(`${table}_set_updated_at`))
    expect(missing, 'add `create trigger <table>_set_updated_at ...` to the migration that creates these tables').toEqual([])
  })

  it('moves forward when a row changes', async () => {
    const person = await createPerson()
    await as(person).put('/api/v1/me/profile', validProfile)
    const read = () => column<Date>(sql`select updated_at from user_profiles where user_id = ${person.id}`)
    const [before] = await read()
    await new Promise((resolve) => setTimeout(resolve, 15))
    await as(person).put('/api/v1/me/profile', { ...validProfile, displayName: 'Changed' })
    const [after] = await read()
    expect(new Date(after!).getTime()).toBeGreaterThan(new Date(before!).getTime())
  })
})

describe('ownership', () => {
  it('gives every table of the app a user_id that goes away with the user', async () => {
    const tables = await column<string>(
      sql`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`
    )
    const owned = await column<string>(sql`
      select tc.table_name
      from information_schema.table_constraints tc
      join information_schema.key_column_usage kcu on kcu.constraint_name = tc.constraint_name and kcu.table_schema = tc.table_schema
      join information_schema.referential_constraints rc on rc.constraint_name = tc.constraint_name and rc.constraint_schema = tc.table_schema
      join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name and ccu.table_schema = tc.table_schema
      where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public'
        and kcu.column_name = 'user_id' and ccu.table_name = 'users' and rc.delete_rule = 'CASCADE'`)
    // Tables that hold no personal rows are listed here on purpose: what the shops sell is the same for everybody.
    const shared = ['users', 'verifications', 'shop_looks', 'shop_pages_without', 'shop_products']
    const unowned = tables.filter((table) => !shared.includes(table) && !owned.includes(table))
    expect(unowned, 'these tables need `user_id uuid not null references users(id) on delete cascade`').toEqual([])
  })
})
