/** One answer of the server: some of a list. */
export interface Page<Item> {
  items: readonly Item[]
  /** How many there are in all. */
  total: number
  /** In how many other chains the very same thing is, by the id of the item. Those nowhere else are not in it. */
  elsewhere: Readonly<Record<string, number>>
}

/** As much as is here of a list that the server gives a part at a time. One that came twice, for the list changed between two parts, is here once. */
export interface Part<Item> extends Page<Item> {
  /** How many the server has given: the next part begins after them. */
  given: number
  /** There is nothing more to come. */
  whole: boolean
}

/** With a signal as weak as in a shop an answer may never come: after so long there is none. */
export const PATIENCE_MS = 15_000

/**
 * Asks for long lists, part by part. Only the last question counts: whoever types asks for another list with every
 * word, and nobody waits for the one before any more. So both return null when something else was asked for meanwhile.
 */
export function partsOf<Question, Item extends { id: string }>(ask: (question: Question, offset: number, signal: AbortSignal) => Promise<Page<Item>>) {
  let last: AbortController | null = null

  async function get(question: Question, before: Part<Item> | null): Promise<Part<Item> | null> {
    last?.abort()
    const mine = last = new AbortController()
    const enough = setTimeout(() => mine.abort(), PATIENCE_MS)
    try {
      const { items, total, elsewhere } = await ask(question, before?.given ?? 0, mine.signal)
      if (mine !== last) return null
      const known = before?.items ?? []
      const ids = new Set(known.map(({ id }) => id))
      const given = (before?.given ?? 0) + items.length
      return { items: [...known, ...items.filter(({ id }) => !ids.has(id))], total, elsewhere: { ...before?.elsewhere, ...elsewhere }, given, whole: items.length === 0 || given >= total }
    } catch (error) {
      if (mine !== last) return null
      throw error
    } finally {
      clearTimeout(enough)
    }
  }

  return {
    /** The beginning of a list. */
    first: (question: Question) => get(question, null),
    /** The same list with one part more. */
    next: (question: Question, before: Part<Item>) => get(question, before),
    /** Nobody waits for anything any more. */
    stop() {
      last?.abort()
      last = null
    }
  }
}
