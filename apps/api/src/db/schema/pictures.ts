/** Photographs people add to their exercises and recipes. */
import { customType, index, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core'
import { users } from './auth'

export const bytes = customType<{ data: Buffer }>({ dataType: () => 'bytea' })

/**
 * As a small WebP, drawn anew by the server. A photograph never changes: another one has another
 * id, so a device may keep it. It goes when nothing refers to it any more (src/pictures/service.ts).
 */
export const pictures = pgTable(
  'pictures',
  {
    /** Chosen by the client. */
    id: uuid().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    webp: bytes().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow()
  },
  (table) => [index().on(table.userId)]
)
