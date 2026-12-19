import type { Signal, StepDay, Tracker, WorkoutExercise } from '@baseline/shared'
import type { ChartSeries } from '~/components/LineChart.vue'
import { areaColor } from './areas'
import { shownUnder } from './nights'

/** `07:05` for 425 minutes since midnight, and `24:00` for the end of the day. */
export const minuteText = (minute: number): string => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(Math.floor(minute % 60)).padStart(2, '0')}`

/** The names of the trackers that gave something, each once, in the order of the list. */
export const namesOf = (trackers: readonly Tracker[], ids: readonly (string | null)[]): string[] => trackers.filter(({ id }) => ids.includes(id)).map(({ name }) => name)

/**
 * The trackers one can choose the main one from, for a signal: those that measured it, or have one
 * joined to them that did. One that has sent nothing yet may be meant to send nights.
 */
export const choicesFor = (trackers: readonly Tracker[], signal: Signal): Tracker[] => {
  const knows = ({ measures, hasKey }: Tracker) => measures.includes(signal) || (signal === 'sleep' && (hasKey || measures.length === 0))
  return trackers.filter(({ id, joinedTo, mainFor }) => joinedTo === null && (mainFor.includes(signal) || trackers.some(tracker => shownUnder(trackers, tracker.id) === id && knows(tracker))))
}

/**
 * What each tracker counted by itself, day by day, the main one first with a whole line. Those joined
 * together have one line, and on a day several of them counted it is the first of them that counts.
 */
export function stepLines(days: readonly StepDay[], trackers: readonly Tracker[]): ChartSeries[] {
  const lines = new Map<string, ChartSeries['points']>()
  for (const { date, sources } of days) {
    const there = new Map<string, number>()
    for (const { tracker, total } of sources) {
      const line = shownUnder(trackers, tracker)
      if (!there.has(line)) there.set(line, total)
    }
    for (const [line, value] of there) lines.set(line, [...(lines.get(line) ?? []), { date, value }])
  }
  const isMain = (id: string) => trackers.some(tracker => tracker.id === id && tracker.mainFor.includes('steps'))
  return [...lines]
    .sort(([a], [b]) => Number(isMain(b)) - Number(isMain(a)))
    .map(([id, points], index) => ({ key: id, label: trackers.find(tracker => tracker.id === id)?.name ?? id, color: areaColor('strength'), mark: 'line', dashed: index > 0, points }))
}

/** When the sets of a workout were ticked off, in minutes since it began. */
export const setMinutes = (exercises: readonly WorkoutExercise[], startedAt: string): number[] =>
  exercises
    .flatMap(({ sets }) => sets.flatMap(({ completedAt }) => (completedAt ? [(Date.parse(completedAt) - Date.parse(startedAt)) / 60_000] : [])))
    .sort((a, b) => a - b)
