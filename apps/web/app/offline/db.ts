import Dexie, { type Table } from 'dexie'
import type { OutboxOp, OutboxStore } from './outbox-core'

/** Something kept on the device on purpose, so a screen can open without a connection. */
export interface CachedValue {
  key: string
  value: unknown
  savedAt: number
}

/**
 * The database of the app on this device. One per person, named after their id, so that logging
 * out and in as somebody else never shows the first person's data.
 */
export class LocalDb extends Dexie {
  outbox!: Table<OutboxOp, string>
  cache!: Table<CachedValue, string>

  constructor(userId: string) {
    super(`baseline-${userId}`)
    this.version(1).stores({ outbox: 'id', cache: 'key' })
  }
}

let open: { userId: string, db: LocalDb } | null = null

export function localDb(userId: string): LocalDb {
  if (open?.userId !== userId) {
    open?.db.close()
    open = { userId, db: new LocalDb(userId) }
  }
  return open.db
}

/** Removes everything kept on this device for a person, when they log out. */
export async function deleteLocalDb(userId: string): Promise<void> {
  if (open?.userId === userId) {
    open.db.close()
    open = null
  }
  await Dexie.delete(`baseline-${userId}`)
}

/**
 * A copy made of plain data only. What screens hand over is often wrapped by Vue's reactivity,
 * and the browser refuses to store such a wrapper (DataCloneError).
 */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

export function outboxStore(db: LocalDb): OutboxStore {
  return {
    all: () => db.outbox.toArray(),
    put: async (op) => {
      await db.outbox.put(plain(op))
    },
    delete: id => db.outbox.delete(id)
  }
}

export async function readCached<T>(db: LocalDb, key: string): Promise<T | null> {
  try {
    return ((await db.cache.get(key))?.value as T | undefined) ?? null
  } catch {
    // Storage can be unavailable (private mode) or its connection dropped after the app slept.
    return null
  }
}

export async function deleteCached(db: LocalDb, key: string): Promise<void> {
  try {
    await db.cache.delete(key)
  } catch {
    // Nothing depends on the copy being gone.
  }
}

export async function writeCached(db: LocalDb, key: string, value: unknown): Promise<void> {
  try {
    await db.cache.put({ key, value: plain(value), savedAt: Date.now() })
  } catch {
    // The screen works without the copy; it just cannot open offline next time.
  }
}
