import type { HabitSchedule } from '@baseline/shared'

type Translate = (key: string, named?: Record<string, unknown>, plural?: number) => string

const WEEKDAY = new Intl.DateTimeFormat('pl-PL', { weekday: 'short', timeZone: 'UTC' })

/** ISO weekday (1 = Monday) as a short name. 2026-12-14 is a Monday. */
export const weekdayShort = (day: number): string => WEEKDAY.format(new Date(Date.UTC(2026, 11, 13 + day)))

const WEEKDAY_LONG = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', timeZone: 'UTC' })

/** ISO weekday (1 = Monday) as its full name. */
export const weekdayLong = (day: number): string => WEEKDAY_LONG.format(new Date(Date.UTC(2026, 11, 13 + day)))

/** "Codziennie", "pon., śr., pt." or "3 razy w tygodniu". */
export function scheduleLabel(schedule: HabitSchedule, t: Translate): string {
  if (schedule.type === 'daily') return t('habits.schedules.daily')
  if (schedule.type === 'weekdays') return [...schedule.days].sort((a, b) => a - b).map(weekdayShort).join(', ')
  return t('habits.form.timesOption', { n: schedule.times }, schedule.times)
}
