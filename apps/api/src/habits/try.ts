/** A rule tried on the days that have just passed, for the form of a habit. Nothing is written. */
import type { HabitTry, HabitTryInput } from '@baseline/shared'

/** Not written yet: no days. */
export async function tryHabitRule(_userId: string, _input: HabitTryInput): Promise<HabitTry> {
  return { days: [], kept: 0, known: 0, usual: null }
}
