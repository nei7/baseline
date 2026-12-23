/** Where a moment lies on the clock of a person, to the second: a night and a workout are put on the axis of a day by it. */
import { DAY_S, HOUR_S, type LocalDate, diffDays } from '@baseline/shared'

/** Seconds from the midnight of a day to a moment, as the clock shows them. Below zero: the moment lies on a day before it. */
export type SinceMidnight = (date: LocalDate, moment: Date) => number

/**
 * The clock of somebody in a time zone. It counts what the clock showed and not the time that
 * passed, like everything else that lies on a day: seven in the morning is at seven also on the
 * day the clocks changed.
 */
export function sinceMidnight(timeZone: string): SinceMidnight {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
  return (date, moment) => {
    const parts = Object.fromEntries(format.formatToParts(moment).map(({ type, value }) => [type, value]))
    return diffDays(date, `${parts.year}-${parts.month}-${parts.day}`) * DAY_S + Number(parts.hour) * HOUR_S + Number(parts.minute) * 60 + Number(parts.second)
  }
}
