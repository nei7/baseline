import { type HabitLogInput, type TodayHabit, isKept, resolveLog } from '@baseline/shared'

/**
 * What a habit row shows right after a tap, before the server has answered: the new log, worked
 * out with the same function the server uses, and the statistics moved by the one day that
 * changed. The server's answer replaces all of it a moment later; offline, this is what stays on
 * the screen until the connection is back.
 *
 * `input` null clears the log of the day.
 */
export function withLocalLog(item: TodayHabit, date: string, input: HabitLogInput | null, now: Date = new Date()): TodayHabit {
  const wasKept = isKept(item.log?.status)
  const log = input === null
    ? null
    : {
        habitId: item.habit.id,
        date,
        ...resolveLog(item.habit.kind, { target: item.habit.target, minimalTarget: item.habit.minimalTarget }, input),
        // Logged by hand, here and now.
        auto: false,
        updatedAt: now.toISOString()
      }
  const nowKept = isKept(log?.status)
  if (wasKept === nowKept) return { ...item, log }

  const change = nowKept ? 1 : -1
  const stats = { ...item.stats }

  if (stats.streakUnit === 'days') {
    // An open today is in neither number, so keeping it adds one to each, and to the run.
    stats.kept = Math.max(0, stats.kept + change)
    stats.expected = Math.max(0, stats.expected + change)
    stats.streak = Math.max(0, stats.streak + change)
    stats.keptThisWeek = Math.max(0, stats.keptThisWeek + change)
  } else {
    const times = item.habit.schedule.type === 'timesPerWeek' ? item.habit.schedule.times : 7
    const before = Math.min(times, stats.keptThisWeek)
    stats.keptThisWeek = Math.max(0, stats.keptThisWeek + change)
    const after = Math.min(times, stats.keptThisWeek)
    // Days beyond the weekly target change nothing.
    stats.kept += after - before
    stats.expected += after - before
    if (before < times && after >= times) stats.streak += 1
    if (before >= times && after < times) stats.streak = Math.max(0, stats.streak - 1)
  }

  stats.consistency = stats.expected === 0 ? null : stats.kept / stats.expected
  return { ...item, log, stats }
}

/** A sensible amount for one tap on plus or minus. */
export function stepFor(kind: TodayHabit['habit']['kind'], target: number | null): number {
  if (kind === 'limit') return 1
  const goal = target ?? 1
  if (goal >= 1000) return 250
  if (goal >= 100) return 10
  if (goal >= 20) return 5
  if (goal > 4) return 1
  return 0.5
}
