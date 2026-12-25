/** The server does one thing at a time, so whatever takes it long is done a little at a time: it goes on answering in between. */

/** At most this long at once, in milliseconds. */
const AT_ONCE = 20

export async function inParts(work: Iterator<unknown>): Promise<void> {
  for (;;) {
    const until = performance.now() + AT_ONCE
    while (performance.now() < until) if (work.next().done) return
    await new Promise((resolve) => setImmediate(resolve))
  }
}

/** One thing after another. */
export const eachInParts = <Item>(items: Iterable<Item>, work: (item: Item) => void): Promise<void> =>
  inParts(
    (function* () {
      for (const item of items) yield work(item)
    })()
  )
