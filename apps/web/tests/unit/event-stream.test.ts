import { describe, expect, it } from 'vitest'
import { readEvents } from '../../app/utils/event-stream'

/** A body that arrives in exactly these pieces. */
function bodyOf(...pieces: (string | Uint8Array)[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const piece of pieces) controller.enqueue(typeof piece === 'string' ? encoder.encode(piece) : piece)
      controller.close()
    }
  })
}

async function all(body: ReadableStream<Uint8Array>): Promise<string[]> {
  const events: string[] = []
  for await (const event of readEvents(body)) events.push(event)
  return events
}

describe('readEvents', () => {
  it('reads events however they are cut on the way', async () => {
    expect(await all(bodyOf('data: {"a":1}\n\nda', 'ta: {"b"', ':2}\n', '\ndata: {"c":3}\n\n'))).toEqual(['{"a":1}', '{"b":2}', '{"c":3}'])
  })

  it('keeps a letter whole when it arrives in two halves', async () => {
    const bytes = new TextEncoder().encode('data: żółw\n\n')
    expect(await all(bodyOf(bytes.slice(0, 7), bytes.slice(7)))).toEqual(['żółw'])
  })

  it('skips the heartbeat, and joins the lines of one event', async () => {
    expect(await all(bodyOf(': waiting\n\ndata: one\ndata: two\n\n: waiting\n\n'))).toEqual(['one\ntwo'])
  })

  it('takes a last event that lacks its empty line', async () => {
    expect(await all(bodyOf('data: last'))).toEqual(['last'])
  })
})
