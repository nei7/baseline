/** How days were spent, read back from what the other modules keep. Nothing is stored here. */
import type { LocalDate, TimeDay, TimeReport } from '@baseline/shared'

/** Not written yet: a day with nothing in it. */
export async function readTimeDay(_userId: string, date: LocalDate): Promise<TimeDay> {
  return { date, sleep: null, workouts: [], plan: [], coding: null, screen: null, steps: null, focus: null, aroundSleep: null }
}

/** Not written yet: no days. */
export async function readTimeReport(_userId: string, from: LocalDate, to: LocalDate): Promise<TimeReport> {
  const noDay = Array.from({ length: 7 }, () => null)
  return {
    from,
    to,
    days: [],
    usual: { screenSec: null, unlocks: null, codingSec: null, focusSec: null },
    apps: [],
    projects: [],
    languages: [],
    screenByHour: null,
    codingByHour: null,
    screenByWeekday: noDay,
    codingByWeekday: noDay,
    training: { screenSec: null, codingSec: null, focusSec: null, sleepHours: null }
  }
}
