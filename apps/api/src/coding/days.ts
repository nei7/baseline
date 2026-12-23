/**
 * The days of coding as they are kept: one row for each day of a person, in the layout
 * time/recorded.ts reads. A row is written only when what was read differs from it, and the habits
 * of a day whose row changed are settled with it: a habit can be kept by coding.
 *
 * A day without coding has a row as well, because "nothing was coded" is not "nothing is known":
 * a habit of at most an hour of coding is kept by the first and not by the second. That is so only
 * where WakaTime is known to have been in use: from the first day with any coding, or from the day
 * of the link. Before that a day without coding says nothing, and has no row.
 */
import { DAY_S, type LocalDate, addDays, dateRange } from '@baseline/shared'
import { and, eq, gt, inArray, min } from 'drizzle-orm'
import type { Tx } from '../db/client'
import { codingDays } from '../db/schema'
import { settleAutoHabits } from '../habits/service'
import type { CodedDay, Span } from './wakatime'

/** A day as it was read. Without `spans`, its hours were not asked for this time. */
export interface ReadDay extends CodedDay {
  /** How far into the day the reading goes, in seconds since midnight. */
  until: number
  /** null: the hours of the day could not be read. */
  spans?: Span[] | null
}

/** A day as WakaTime gave it `passed` seconds into `today`: every day before that one was over. */
export const readAt = (day: CodedDay, today: LocalDate, passed: number): ReadDay => ({ ...day, until: day.date === today ? passed : DAY_S })

type Kept = Pick<typeof codingDays.$inferSelect, 'until' | 'totalS' | 'spans' | 'projects' | 'languages' | 'editors' | 'categories'>

/** A day that is over and had no coding. */
const NO_CODING: Kept = { until: DAY_S, totalS: 0, spans: [], projects: [], languages: [], editors: [], categories: [] }

/**
 * When the coding of a day was, as it is kept. A day without coding has no hours to ask for.
 * Hours that were not asked for stay while the day adds up to what it did: past that they would
 * tell of a part of the day only.
 */
function spansOf(day: ReadDay, before: Kept | undefined): Span[] | null {
  if (day.seconds === 0) return []
  if (day.spans !== undefined) return day.spans
  return before !== undefined && before.totalS === day.seconds ? before.spans : null
}

const NAMES = ['projects', 'languages', 'editors', 'categories'] as const

/** A day in one text, to tell whether two are the same whatever order the database keeps the parts of a name in. */
const written = (day: Kept): string => JSON.stringify([day.until, day.totalS, day.spans, ...NAMES.map((names) => day[names].map(({ name, seconds }) => [name, seconds]))])

const earlier = (date: LocalDate | null, other: LocalDate): LocalDate => (date !== null && date < other ? date : other)

/**
 * Settles the habits of the days whose coding changed, in order. The day after each is settled as
 * well, because hours that run over midnight ("from 22 to 2") count the evening before; never a
 * day that has not begun.
 */
export async function settleCoding(tx: Tx, userId: string, changed: readonly LocalDate[], today: LocalDate): Promise<void> {
  const after = changed.map((date) => addDays(date, 1)).filter((date) => date <= today)
  for (const date of [...new Set([...changed, ...after])].sort()) await settleAutoHabits(userId, date, tx)
}

/**
 * Keeps the days that were read, which come in order, and resolves to those whose row changed.
 * Read twice, a day is written once. `linkedOn` is the day the person linked WakaTime.
 */
export async function keepDays(tx: Tx, userId: string, days: readonly ReadDay[], today: LocalDate, linkedOn: LocalDate): Promise<LocalDate[]> {
  if (days.length === 0) return []
  const mine = eq(codingDays.userId, userId)
  const [coded] = await tx
    .select({ first: min(codingDays.localDate) })
    .from(codingDays)
    .where(and(mine, gt(codingDays.totalS, 0)))
  // The day WakaTime is known to have been in use from: as it was until now, and as it is with what was just read.
  const usedFrom = earlier(coded?.first ?? null, linkedOn)
  const nowFrom = earlier(days.find((day) => day.seconds > 0)?.date ?? null, usedFrom)
  const rows = await tx
    .select()
    .from(codingDays)
    .where(
      and(
        mine,
        inArray(
          codingDays.localDate,
          days.map((day) => day.date)
        )
      )
    )
  const known = new Map(rows.map((row) => [row.localDate, row]))
  const changed: LocalDate[] = []
  for (const day of days) {
    const before = known.get(day.date)
    if (before === undefined && day.seconds === 0 && day.date < nowFrom) continue
    const row: Kept = { until: day.until, totalS: day.seconds, spans: spansOf(day, before), projects: day.projects, languages: day.languages, editors: day.editors, categories: day.categories }
    if (before !== undefined && written(before) === written(row)) continue
    await tx
      .insert(codingDays)
      .values({ userId, localDate: day.date, ...row })
      .onConflictDoUpdate({ target: [codingDays.userId, codingDays.localDate], set: row })
    changed.push(day.date)
  }
  // An older day with coding turned up. Days are read from today backwards without a gap, so each day between it and the
  // first one known until now was read before: without coding, and left out. They are days without coding after all.
  const read = new Set(days.map((day) => day.date))
  const between = dateRange(addDays(nowFrom, 1), addDays(usedFrom, -1)).filter((date) => !read.has(date))
  if (between.length > 0) {
    const added = await tx
      .insert(codingDays)
      .values(between.map((localDate) => ({ userId, localDate, ...NO_CODING })))
      .onConflictDoNothing()
      .returning({ date: codingDays.localDate })
    changed.push(...added.map(({ date }) => date))
  }
  await settleCoding(tx, userId, changed, today)
  return changed
}
