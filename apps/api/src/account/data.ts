/** Taking one's data away, and leaving. */
import type { AccountExport } from '@baseline/shared'
import { eq, getTableName, is } from 'drizzle-orm'
import { PgTable, type PgColumn } from 'drizzle-orm/pg-core'
import { auth } from '../auth/auth'
import { confirmations } from '../auth/guessing'
import { config } from '../config'
import { db } from '../db/client'
import * as schema from '../db/schema'
import { ApiError } from '../http/errors'

/** Not the person's data but the means of logging in, of reaching their devices and of reading their WakaTime account, and pictures that belong to shops. */
const LEFT_OUT = new Set<PgTable>([schema.users, schema.sessions, schema.accounts, schema.verifications, schema.pushDevices, schema.offerPictures, schema.codingLinks])

/** Every table that has rows of one person. A table added later is here by itself. */
export const personalTables = (): (PgTable & { userId: PgColumn })[] =>
  Object.values(schema).flatMap((table) => (is(table, PgTable) && 'userId' in table && !LEFT_OUT.has(table) ? [table as PgTable & { userId: PgColumn }] : []))

/** Everything the app keeps about a person, table by table, as it is stored. */
export async function exportAccount(user: { id: string, name: string, email: string }, now: Date = new Date()): Promise<AccountExport> {
  const tables: AccountExport['tables'] = {}
  for (const table of personalTables()) {
    const rows = await db.select().from(table).where(eq(table.userId, user.id))
    // Through JSON, so that a moment is written the way the API writes it, and a photograph in base64. What is left of a key or of a link tells the person nothing.
    tables[getTableName(table)] = rows.map((row) => JSON.parse(JSON.stringify({ ...Object.fromEntries(Object.entries(row).map(([name, value]) => [name, Buffer.isBuffer(value) ? value.toString('base64') : value])), userId: undefined, keyHash: undefined, tokenHash: undefined })) as Record<string, unknown>)
  }
  return { app: 'Baseline', version: config.version, exportedAt: now.toISOString(), account: { name: user.name, email: user.email }, tables }
}

/** Removes the account and everything that belongs to it, at once and for good. The password has to be typed again. */
export async function deleteAccount(userId: string, password: string, headers: Headers): Promise<void> {
  if (confirmations.blocked(userId)) throw new ApiError(429, 'rate_limited', 'Too many wrong passwords. Try again in a quarter of an hour.')
  try {
    await auth.api.verifyPassword({ body: { password }, headers })
  } catch {
    confirmations.fail(userId)
    throw new ApiError(403, 'forbidden', 'The password is wrong.')
  }
  // Every table of the app hangs on this row and goes with it.
  await db.delete(schema.users).where(eq(schema.users.id, userId))
}
