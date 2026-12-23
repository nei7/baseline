/**
 * The week of a review: which one an address stands for, up to which day it counts, which of its
 * parts have numbers, and when the server writes one by itself. The page in the browser, the page
 * on the phone and the server go by the same rules; the phone has them again in Dart.
 */
import { type LocalDate, addDays, clockAt, isLocalDate, isoWeekday, localDateAt, startOfIsoWeek } from '../dates'
import type { WeekFacts } from '../schemas/assistant'
import { WEEK_AREAS, type WeekArea } from './assistant'
import { intoDay } from './notices'

/**
 * The Monday an address of a week stands for: that of the week the day in it belongs to. Anything
 * that is not a day, and a week that has not begun, stand for the week that is going on.
 */
export function weekAt(address: unknown, today: LocalDate): LocalDate {
  const current = startOfIsoWeek(today)
  if (!isLocalDate(address)) return current
  const monday = startOfIsoWeek(address)
  return monday > current ? current : monday
}

/** Up to which day a review of a week is asked for: today while the week goes on, its Sunday once it is over. */
export function countedTo(monday: LocalDate, today: LocalDate): LocalDate {
  const sunday = addDays(monday, 6)
  return sunday < today ? sunday : today
}

/**
 * The parts of a week that have numbers, in the order of the page. The server keeps a paragraph
 * of the model by the same rule, so a paragraph never stands without numbers above it.
 */
export function areasOf(facts: WeekFacts): WeekArea[] {
  const has: Record<WeekArea, boolean> = {
    habits: facts.habits !== null,
    plan: facts.tasks !== null,
    training: facts.training !== null,
    nutrition: facts.nutrition !== null || facts.weight !== null,
    sleep: facts.sleep !== null,
    movement: facts.steps !== null,
    mood: facts.mood !== null || facts.journal !== null
  }
  return WEEK_AREAS.filter((area) => has[area])
}

const MONDAY = 1
const TUESDAY = 2

/**
 * The Monday of the week whose review the server writes by itself at this moment, or null: on
 * Monday from `time` on the person's own clock, and all of Tuesday, which makes up for a Monday the
 * server was down. The day is the person's own: an hour before it starts belongs to the day before.
 */
export function weekDue(now: Date, { timeZone, dayStartHour, time }: { timeZone: string, dayStartHour: number, time: string }): LocalDate | null {
  const today = localDateAt(now, timeZone, dayStartHour)
  const weekday = isoWeekday(today)
  const isTime = weekday === TUESDAY || (weekday === MONDAY && intoDay(clockAt(now, timeZone), dayStartHour) >= intoDay(time, dayStartHour))
  return isTime ? addDays(startOfIsoWeek(today), -7) : null
}
