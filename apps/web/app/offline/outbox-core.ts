/**
 * The outbox: changes the person made that the server has not confirmed yet.
 *
 * Every change is written here first and sent from here, in the order it was made. Without a
 * connection the changes wait; with one they leave within moments. Requests are safe to repeat
 * (ids come from the client and writes are PUT or DELETE), so a change that was sent but whose
 * answer got lost is simply sent again.
 *
 * This file knows nothing about browsers: storage, sending and the clock are passed in, which is
 * what makes it testable.
 */

export interface OutboxOp {
  /** A UUIDv7, so ids sort in the order the changes were made. */
  id: string
  method: 'PUT' | 'DELETE' | 'POST' | 'PATCH'
  path: string
  body?: unknown
  /**
   * What the change is about, for example `habit-log:<habit>:<day>`. A newer change with the same
   * key replaces an older one that was not sent yet: only the last state matters.
   */
  key: string
  attempts: number
  /** Not to be sent before this moment (milliseconds since the epoch). */
  nextAttemptAt: number
  /** `dead`: the server refused it for good; kept so the person can be told. */
  state: 'pending' | 'dead'
  lastError?: string
}

export interface OutboxStore {
  all(): Promise<OutboxOp[]>
  put(op: OutboxOp): Promise<void>
  delete(id: string): Promise<void>
}

export type SendOutcome
  = | { type: 'sent' }
  /** No connection, a server error, too many requests: try again later. */
    | { type: 'retry', error: string }
  /** The session ended. Nothing is wrong with the change; it waits for the next login. */
    | { type: 'pause', error: string }
  /** The server understood and said no. Sending it again cannot help. */
    | { type: 'rejected', error: string }

export interface OutboxDeps {
  store: OutboxStore
  send: (op: OutboxOp) => Promise<SendOutcome>
  newId: () => string
  now?: () => number
}

export interface FlushResult {
  sent: number
  /** Still waiting after this pass. */
  pending: number
  dead: number
}

const MAX_DELAY_MS = 60_000

/** 1 s, 2 s, 4 s ... up to a minute. */
export const retryDelay = (attempts: number): number => Math.min(MAX_DELAY_MS, 1000 * 2 ** Math.max(0, attempts - 1))

export function createOutbox({ store, send, newId, now = Date.now }: OutboxDeps) {
  /** The end of the line of passes: each new one starts when the one before it has finished. */
  let lastPass: Promise<unknown> = Promise.resolve()

  const sorted = async () => (await store.all()).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))

  async function enqueue(change: Pick<OutboxOp, 'method' | 'path' | 'key' | 'body'>): Promise<OutboxOp> {
    for (const older of await store.all()) {
      if (older.key === change.key && older.state === 'pending') await store.delete(older.id)
    }
    const op: OutboxOp = { ...change, id: newId(), attempts: 0, nextAttemptAt: 0, state: 'pending' }
    await store.put(op)
    return op
  }

  async function pass(): Promise<FlushResult> {
    let sent = 0
    for (const op of await sorted()) {
      if (op.state === 'dead') continue
      // Order matters: a change that has to wait holds back the ones made after it.
      if (op.nextAttemptAt > now()) break
      const outcome = await send(op)
      if (outcome.type === 'sent') {
        await store.delete(op.id)
        sent++
      } else if (outcome.type === 'rejected') {
        await store.put({ ...op, state: 'dead', lastError: outcome.error })
      } else if (outcome.type === 'pause') {
        break
      } else {
        const attempts = op.attempts + 1
        await store.put({ ...op, attempts, nextAttemptAt: now() + retryDelay(attempts), lastError: outcome.error })
        break
      }
    }
    const left = await store.all()
    return { sent, pending: left.filter(op => op.state === 'pending').length, dead: left.filter(op => op.state === 'dead').length }
  }

  /**
   * Sends what can be sent. Passes never overlap, so nothing is sent twice at once; and every
   * call gets a pass of its own that starts after it, so a change stored just before the call is
   * never left behind by a pass that had already looked at the queue.
   */
  function flush(): Promise<FlushResult> {
    const mine = lastPass.then(pass, pass)
    lastPass = mine.catch(() => undefined)
    return mine
  }

  async function counts(): Promise<{ pending: number, dead: number }> {
    const ops = await store.all()
    return { pending: ops.filter(op => op.state === 'pending').length, dead: ops.filter(op => op.state === 'dead').length }
  }

  /** Forgets the changes the server refused, after the person was told about them. */
  async function discardDead(): Promise<void> {
    for (const op of await store.all()) if (op.state === 'dead') await store.delete(op.id)
  }

  /** Lets waiting changes go at once, for when the connection is known to be back. */
  async function retryNow(): Promise<void> {
    for (const op of await store.all()) if (op.state === 'pending' && op.nextAttemptAt > 0) await store.put({ ...op, nextAttemptAt: 0 })
  }

  return { enqueue, flush, counts, discardDead, retryNow }
}

export type Outbox = ReturnType<typeof createOutbox>

/** How the answer to a request decides the fate of a change. */
export function outcomeOfStatus(status: number): SendOutcome {
  if (status >= 200 && status < 300) return { type: 'sent' }
  if (status === 401) return { type: 'pause', error: 'unauthorized' }
  if (status === 408 || status === 425 || status === 429 || status >= 500) return { type: 'retry', error: `http ${status}` }
  return { type: 'rejected', error: `http ${status}` }
}
