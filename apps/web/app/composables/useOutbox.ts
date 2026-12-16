import { newId } from '@baseline/shared'
import { localDb, outboxStore } from '~/offline/db'
import { type Outbox, type OutboxOp, type SendOutcome, createOutbox, outcomeOfStatus } from '~/offline/outbox-core'

const pending = ref(0)
const dead = ref(0)

let current: { userId: string, outbox: Outbox } | null = null
let listening = false
let timer: ReturnType<typeof setInterval> | undefined

async function send(op: OutboxOp): Promise<SendOutcome> {
  try {
    const response = await fetch(op.path, {
      method: op.method,
      credentials: 'same-origin',
      headers: op.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: op.body === undefined ? undefined : JSON.stringify(op.body)
    })
    return outcomeOfStatus(response.status)
  } catch {
    return { type: 'retry', error: 'network' }
  }
}

/**
 * The queue of changes not yet confirmed by the server, for the logged-in person.
 * `change()` is what screens call instead of a request: it stores the change and tries to send it.
 */
export function useOutbox() {
  const session = useSessionStore()

  function outbox(): Outbox | null {
    const userId = session.me?.user.id
    if (!userId) return null
    if (current?.userId !== userId) current = { userId, outbox: createOutbox({ store: outboxStore(localDb(userId)), send, newId }) }
    return current.outbox
  }

  async function refreshCounts() {
    const counts = (await outbox()?.counts()) ?? { pending: 0, dead: 0 }
    pending.value = counts.pending
    dead.value = counts.dead
  }

  /** Sends what is waiting. Tabs take turns, so two of them never send the same change at once. */
  async function flush(): Promise<boolean> {
    const queue = outbox()
    if (!queue) return true
    const run = () => queue.flush()
    const result = 'locks' in navigator ? await navigator.locks.request('baseline-outbox', run) : await run()
    pending.value = result.pending
    dead.value = result.dead
    return result.pending === 0
  }

  /** Stores a change and tries to send it at once. Resolves to whether everything is now on the server. */
  async function change(op: Pick<OutboxOp, 'method' | 'path' | 'key' | 'body'>): Promise<boolean> {
    const queue = outbox()
    if (!queue) return false
    await queue.enqueue(op)
    await refreshCounts()
    return flush()
  }

  async function retryNow() {
    await outbox()?.retryNow()
    return flush()
  }

  async function discardDead() {
    await outbox()?.discardDead()
    await refreshCounts()
  }

  /** Starts watching for the moments worth trying again. Safe to call from every screen. */
  function listen() {
    if (listening || !import.meta.client) return
    listening = true
    // iOS has no background sync: the app sends when it is opened, comes back to the front, or
    // sees the connection return, and keeps trying every 30 s while something is waiting.
    window.addEventListener('online', () => void retryNow())
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void retryNow()
    })
    timer ??= setInterval(() => {
      if (pending.value > 0) void flush()
    }, 30_000)
    void refreshCounts().then(() => (pending.value > 0 ? flush() : undefined))
  }

  return { pending: readonly(pending), dead: readonly(dead), change, flush, retryNow, discardDead, listen }
}
