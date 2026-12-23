/** The clock of a person: coding is kept by their own days, from midnight. */
import type { LocalDate } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { db } from '../db/client'
import { userProfiles } from '../db/schema'

/** The time zone the days of a person are in, which is also the one WakaTime is asked in. */
export async function timeZoneOf(userId: string): Promise<string> {
  const [profile] = await db.select({ timeZone: userProfiles.timeZone }).from(userProfiles).where(eq(userProfiles.userId, userId))
  return profile?.timeZone ?? 'Europe/Warsaw'
}

/** Says on which day a moment lies and how many seconds after its midnight, on the clock of somebody in `timeZone`. */
export function dayClock(timeZone: string): (moment: number) => { date: LocalDate, at: number } {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
  return (moment) => {
    const parts = Object.fromEntries(format.formatToParts(moment).map(({ type, value }) => [type, value]))
    return { date: `${parts.year}-${parts.month}-${parts.day}`, at: Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second) }
  }
}
