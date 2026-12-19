/**
 * The nights in the copy of their data a person gets from WHOOP ("my_whoop_data_….zip"). Of its four
 * tables two know about sleep, with one row a sleep: sleeps.csv has all of them, naps too, and
 * physiological_cycles.csv has the main one of each day with the resting heart rate and HRV. Both
 * hold only the totals of a night, as WHOOP worked them out, stages included. Read from a real copy
 * made in July 2026.
 */
import { type NightInput, NightInputSchema } from '../schemas/nights'
import { parseCsv } from './csv'
import { NIGHT_RANGES, SHORTEST_NIGHT_MIN } from './nights'

/** What these nights are kept under, so that a newer copy takes the place of an older one. */
export const WHOOP_EXPORT = 'whoop.export'

/** Without these columns a table does not know about sleep. */
const NEEDED = ['Sleep onset', 'Wake onset', 'Cycle timezone', 'Asleep duration (min)']

export interface WhoopNights {
  /** At most one a day, oldest first. */
  nights: NightInput[]
  /** Sleeps that are no nights: naps, and the shorter one where two ended on the same day. */
  naps: number
  /** Rows that could not be made out. */
  unreadable: number
}

/** The nights in the tables of one copy, in any order and with any of them missing. null when none of them is about sleep: it is some other file. */
export function nightsOfWhoop(tables: readonly string[]): WhoopNights | null {
  const sleeps = new Map<string, Record<string, string>>()
  let known = false
  for (const [head, ...rows] of tables.map(parseCsv)) {
    if (!head || !NEEDED.every((column) => head.includes(column))) continue
    known = true
    for (const cells of rows) {
      const row = Object.fromEntries(head.flatMap((column, index) => (cells[index]?.trim() ? [[column, cells[index].trim()]] : [])))
      // A day on which the strap was not worn at night has a row too, with nothing in these columns.
      if (!row['Sleep onset'] || !row['Wake onset']) continue
      // The same sleep stands in both tables, and each knows something the other does not.
      const key = `${row['Sleep onset']} ${row['Wake onset']}`
      sleeps.set(key, { ...sleeps.get(key), ...row })
    }
  }
  if (!known) return null

  const nights = new Map<string, { length: number, night: NightInput }>()
  let naps = 0
  let unreadable = 0
  for (const row of sleeps.values()) {
    const night = nightOf(row)
    if (!night) {
      unreadable++
      continue
    }
    const length = (Date.parse(night.endedAt) - Date.parse(night.startedAt)) / 60_000
    const other = nights.get(night.date)
    // The same rule as for the nights the phone reads (nightsFrom in apps/mobile/lib/domain/nights.dart).
    if (length < SHORTEST_NIGHT_MIN || (other && other.length >= length)) naps++
    else {
      if (other) naps++
      nights.set(night.date, { length, night })
    }
  }
  return { nights: [...nights.values()].map(({ night }) => night).sort((a, b) => (a.date < b.date ? -1 : 1)), naps, unreadable }
}

function nightOf(row: Record<string, string>): NightInput | null {
  const minutes = (column: string) => {
    const value = numberIn(row[column])
    return value === null ? null : Math.round(value)
  }
  const within = (column: string, { min, max }: { min: number, max: number }) => {
    const value = numberIn(row[column])
    return value === null || value < min || value > max ? null : value
  }
  const night = NightInputSchema.safeParse({
    // The moments are those of the clock the person lived by, so the day they woke up on is written there.
    date: row['Wake onset']!.slice(0, 10),
    startedAt: momentOf(row['Sleep onset']!, row['Cycle timezone'] ?? ''),
    endedAt: momentOf(row['Wake onset']!, row['Cycle timezone'] ?? ''),
    asleepMin: minutes('Asleep duration (min)'),
    deepMin: minutes('Deep (SWS) duration (min)'),
    remMin: minutes('REM duration (min)'),
    lightMin: minutes('Light sleep duration (min)'),
    restingHr: within('Resting heart rate (bpm)', NIGHT_RANGES.restingHr),
    hrvMs: within('Heart rate variability (ms)', NIGHT_RANGES.hrvMs),
    breathsPerMin: within('Respiratory rate (rpm)', NIGHT_RANGES.breathsPerMin)
  })
  return night.success ? night.data : null
}

const numberIn = (cell: string | undefined): number | null => (cell !== undefined && /^\d+(\.\d+)?$/.test(cell) ? Number(cell) : null)

/**
 * `2026-07-18 06:52:10` on a clock of `UTC+02:00` is `2026-07-18T06:52:10+02:00`. What is written in
 * another way, or says nothing of the clock, makes no moment, and is refused further on.
 */
const momentOf = (clock: string, zone: string): string => clock.replace(' ', 'T') + (zone === 'UTC' ? 'Z' : zone.replace(/^UTC/, ''))
