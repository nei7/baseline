import { type Get, type Question, Refused } from '../http/asking'

/** Pages or photographs that did not come, one after another, before a site is left alone. */
const MOST_MISSED = 5

export const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** Counts what does not come: one alone is skipped, too many in a row end the work with this site. */
export function patience(site: string) {
  let missed = 0
  return async <T>(what: string, ask: () => Promise<T>): Promise<T | undefined> => {
    try {
      const answer = await ask()
      missed = 0
      return answer
    } catch (error) {
      console.warn(`[products] ${site}: ${what} is skipped: ${reason(error)}`)
      if (++missed >= MOST_MISSED) throw new Error('it stopped answering')
      return undefined
    }
  }
}

/** What does not come is asked for once more, where half an hour of questions would be lost with it. What is refused is not. */
export const again = (ask: Get, url: string, question?: Question): Promise<string> =>
  ask(url, question).catch((error: unknown) => {
    if (error instanceof Refused && error.status < 500) throw error
    return ask(url, question)
  })
