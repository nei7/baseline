/**
 * The clock of a person, to the second: a night and a workout are put on the axis of a day by it,
 * the days of coding are cut by it, and the rules of habits count by it.
 */
import { DAY_S, HOUR_S, type LocalDate, diffDays } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { userProfiles } from '../db/schema'

/** The time zone the days of a person are in. */
export async function timeZoneOf(userId: string, tx: Tx = db): Promise<string> {
  const [profile] = await tx.select({ timeZone: userProfiles.timeZone }).from(userProfiles).where(eq(userProfiles.userId, userId))
  return profile?.timeZone ?? 'Europe/Warsaw'
}

/**
 * Says on which day a moment lies and how many seconds after its midnight, on the clock of
 * somebody in `timeZone`. It counts what the clock showed and not the time that passed, like
 * everything else that lies on a day: seven in the morning is at seven also on the day the clocks
 * changed.
 */
export function dayClock(timeZone: string): (moment: Date | number) => { date: LocalDate, at: number } {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
  return (moment) => {
    const parts = Object.fromEntries(format.formatToParts(moment).map(({ type, value }) => [type, value]))
    return { date: `${parts.year}-${parts.month}-${parts.day}`, at: Number(parts.hour) * HOUR_S + Number(parts.minute) * 60 + Number(parts.second) }
  }
}

/** Seconds from the midnight of a day to a moment, as the clock shows them. Below zero: the moment lies on a day before it. */
export type SinceMidnight = (date: LocalDate, moment: Date) => number

export function sinceMidnight(timeZone: string): SinceMidnight {
  const clock = dayClock(timeZone)
  return (date, moment) => {
    const { date: on, at } = clock(moment)
    return diffDays(date, on) * DAY_S + at
  }
}
