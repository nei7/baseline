/**
 * Reads server-sent events from the body of a response: the `data` of each, in order, as soon as
 * it is whole. Comments (the heartbeat of the server) are skipped.
 */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let waiting = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      waiting += done ? decoder.decode() : decoder.decode(value, { stream: true })
      // An event ends with an empty line; whatever follows the last one has not arrived in full.
      const parts = waiting.split(/\r?\n\r?\n/)
      waiting = done ? '' : (parts.pop() ?? '')
      for (const part of parts) {
        const data = part
          .split(/\r?\n/)
          .filter(line => line.startsWith('data:'))
          .map(line => line.slice(5).replace(/^ /, ''))
          .join('\n')
        if (data !== '') yield data
      }
      if (done) return
    }
  } finally {
    reader.releaseLock()
  }
}
