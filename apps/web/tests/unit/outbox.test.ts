import { describe, expect, it } from 'vitest'
import { type OutboxOp, type OutboxStore, type SendOutcome, createOutbox, outcomeOfStatus, retryDelay } from '~/offline/outbox-core'

function memoryStore(): OutboxStore & { ops: Map<string, OutboxOp> } {
  const ops = new Map<string, OutboxOp>()
  return {
    ops,
    all: async () => [...ops.values()].map(op => ({ ...op })),
    put: async (op) => {
      ops.set(op.id, { ...op })
    },
    delete: async (id) => {
      ops.delete(id)
    }
  }
}

/** An outbox whose sends are answered from a script, with a clock the test moves. */
function harness(answers: (op: OutboxOp) => SendOutcome | Promise<SendOutcome> = () => ({ type: 'sent' })) {
  const store = memoryStore()
  const sent: string[] = []
  let time = 1000
  let counter = 0
  const outbox = createOutbox({
    store,
    now: () => time,
    newId: () => `op-${String(++counter).padStart(3, '0')}`,
    send: async (op) => {
      const outcome = await answers(op)
      if (outcome.type === 'sent') sent.push(`${op.method} ${op.path}`)
      return outcome
    }
  })
  return { outbox, store, sent, advance: (ms: number) => (time += ms) }
}

const tick = (habit: string, day = '2026-12-16') => ({ method: 'PUT' as const, path: `/api/v1/habits/${habit}/logs/${day}`, key: `habit-log:${habit}:${day}`, body: { status: 'done' } })

describe('sending', () => {
  it('sends changes in the order they were made and forgets them once sent', async () => {
    const { outbox, sent, store } = harness()
    await outbox.enqueue(tick('a'))
    await outbox.enqueue(tick('b'))
    await outbox.enqueue(tick('c'))
    expect(await outbox.flush()).toEqual({ sent: 3, pending: 0, dead: 0 })
    expect(sent.map(line => line.split('/')[4])).toEqual(['a', 'b', 'c'])
    expect(store.ops.size).toBe(0)
  })

  it('keeps only the last of several changes to the same thing', async () => {
    const { outbox, sent } = harness()
    await outbox.enqueue(tick('a'))
    await outbox.enqueue({ ...tick('a'), method: 'DELETE', body: undefined })
    await outbox.enqueue(tick('b'))
    await outbox.flush()
    expect(sent).toEqual(['DELETE /api/v1/habits/a/logs/2026-12-16', 'PUT /api/v1/habits/b/logs/2026-12-16'])
  })

  it('never runs two passes at once', async () => {
    let inFlight = 0
    let most = 0
    const { outbox } = harness(async () => {
      inFlight++
      most = Math.max(most, inFlight)
      await new Promise(resolve => setTimeout(resolve, 5))
      inFlight--
      return { type: 'sent' }
    })
    await outbox.enqueue(tick('a'))
    await outbox.enqueue(tick('b'))
    const results = await Promise.all([outbox.flush(), outbox.flush(), outbox.flush()])
    expect(most).toBe(1)
    // The first pass sent both; the ones queued behind it found nothing left.
    expect(results.map(result => result.sent)).toEqual([2, 0, 0])
  })

  it('sends a change made while a pass is running, without waiting for another occasion', async () => {
    let release: () => void = () => {}
    const firstIsOut = new Promise<void>(resolve => (release = resolve))
    const { outbox, sent } = harness(async (op) => {
      // The first request stays in the air until the test lets it land.
      if (op.path.includes('/a/')) await firstIsOut
      return { type: 'sent' }
    })
    await outbox.enqueue(tick('a'))
    const first = outbox.flush()

    // Made after the running pass had already read the queue.
    await outbox.enqueue(tick('b'))
    const second = outbox.flush()
    release()

    expect(await first).toMatchObject({ sent: 1 })
    expect(await second).toEqual({ sent: 1, pending: 0, dead: 0 })
    expect(sent).toHaveLength(2)
  })
})

describe('without a connection', () => {
  it('waits, holds back later changes, and tries again with growing pauses', async () => {
    let online = false
    const { outbox, sent, advance } = harness(() => (online ? { type: 'sent' } : { type: 'retry', error: 'network' }))
    await outbox.enqueue(tick('a'))
    await outbox.enqueue(tick('b'))

    expect(await outbox.flush()).toEqual({ sent: 0, pending: 2, dead: 0 })
    // Too early: nothing is even attempted.
    online = true
    advance(500)
    expect((await outbox.flush()).sent).toBe(0)

    advance(600)
    expect(await outbox.flush()).toEqual({ sent: 2, pending: 0, dead: 0 })
    expect(sent).toHaveLength(2)
  })

  it('doubles the pause up to a minute', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(retryDelay)).toEqual([1000, 2000, 4000, 8000, 16000, 32000, 60000, 60000])
  })

  it('can be told the connection is back', async () => {
    let online = false
    const { outbox } = harness(() => (online ? { type: 'sent' } : { type: 'retry', error: 'network' }))
    await outbox.enqueue(tick('a'))
    await outbox.flush()
    online = true
    await outbox.retryNow()
    expect((await outbox.flush()).sent).toBe(1)
  })
})

describe('refusals', () => {
  it('sets aside a change the server refuses and carries on with the rest', async () => {
    const { outbox, sent } = harness(op => (op.path.includes('/bad/') ? { type: 'rejected', error: 'http 422' } : { type: 'sent' }))
    await outbox.enqueue(tick('a'))
    await outbox.enqueue(tick('bad'))
    await outbox.enqueue(tick('c'))
    expect(await outbox.flush()).toEqual({ sent: 2, pending: 0, dead: 1 })
    expect(sent).toHaveLength(2)
    // It is not sent again, and is forgotten once the person was told.
    expect((await outbox.flush()).sent).toBe(0)
    await outbox.discardDead()
    expect(await outbox.counts()).toEqual({ pending: 0, dead: 0 })
  })

  it('does not let a refused change block a newer one for the same thing', async () => {
    let refuse = true
    const { outbox } = harness(() => (refuse ? { type: 'rejected', error: 'http 422' } : { type: 'sent' }))
    await outbox.enqueue(tick('a'))
    await outbox.flush()
    refuse = false
    await outbox.enqueue(tick('a'))
    expect(await outbox.flush()).toEqual({ sent: 1, pending: 0, dead: 1 })
  })

  it('keeps everything and stops when the session has ended', async () => {
    const { outbox } = harness(() => ({ type: 'pause', error: 'unauthorized' }))
    await outbox.enqueue(tick('a'))
    await outbox.enqueue(tick('b'))
    expect(await outbox.flush()).toEqual({ sent: 0, pending: 2, dead: 0 })
  })
})

describe('outcomeOfStatus', () => {
  it('reads the status the way the outbox needs', () => {
    expect(outcomeOfStatus(200).type).toBe('sent')
    expect(outcomeOfStatus(204).type).toBe('sent')
    expect(outcomeOfStatus(401).type).toBe('pause')
    for (const status of [408, 429, 500, 502, 503]) expect(outcomeOfStatus(status).type, String(status)).toBe('retry')
    for (const status of [400, 403, 404, 409, 422]) expect(outcomeOfStatus(status).type, String(status)).toBe('rejected')
  })
})
