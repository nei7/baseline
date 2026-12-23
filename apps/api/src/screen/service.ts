/** The time a phone was in use: what phones send, a row for each day and phone. */
import type { ScreenInput, SignalsSaved } from '@baseline/shared'

/** Not written yet: takes the days and keeps none of them. */
export async function syncScreen(_userId: string, _input: ScreenInput): Promise<SignalsSaved> {
  return { saved: 0 }
}

/** Not written yet. Resolves to the number of days removed. */
export async function forgetScreen(_userId: string): Promise<number> {
  return 0
}
