/**
 * What is kept of the phone and of coding, day by day, in the shape everything else reads it in:
 * the rules of habits, the page of the day and the assistant. The one place that knows how the
 * rows of `screen_days` and `coding_days` are laid out.
 */
import type { CodingUse, LocalDate, ScreenUse, Stretch } from '@baseline/shared'
import { and, asc, eq, gte, lte } from 'drizzle-orm'
import type { Tx } from '../db/client'
import { type StoredApp, type StoredName, codingDays, screenDays } from '../db/schema'

/** The phones of a day put together. */
export interface ScreenRecorded extends ScreenUse {
  sessions: Stretch[]
  unlocks: number[]
  /** Each app once, with what the person sees under its icon. */
  apps: StoredApp[]
  /** How many phones the day is from. */
  phones: number
}

/**
 * The phones of each day between two days that any phone was read on. They are different screens,
 * so what they recorded is added up: their sessions stand one after another, in order of beginning,
 * and those of two phones in use at once overlap. The day is read as far as the phone that was
 * read the least far: past that, a part of it is not known.
 */
export async function screenOn(tx: Tx, userId: string, from: LocalDate, to: LocalDate): Promise<Map<LocalDate, ScreenRecorded>> {
  const rows = await tx
    .select()
    .from(screenDays)
    .where(and(eq(screenDays.userId, userId), gte(screenDays.localDate, from), lte(screenDays.localDate, to)))
    .orderBy(asc(screenDays.localDate), asc(screenDays.trackerId))
  const days = new Map<LocalDate, ScreenRecorded>()
  for (const row of rows) {
    const sessions = row.sessions.map(([at, seconds]) => ({ at, seconds }))
    const apps = row.apps.map((app) => ({ ...app, seconds: [...app.seconds] }))
    const day = days.get(row.localDate)
    if (!day) {
      days.set(row.localDate, { until: row.until, sessions, unlocks: [...row.unlocks], apps, phones: 1 })
      continue
    }
    day.until = Math.min(day.until, row.until)
    day.sessions = [...day.sessions, ...sessions].sort((a, b) => a.at - b.at)
    day.unlocks = day.unlocks.map((count, hour) => count + (row.unlocks[hour] ?? 0))
    for (const app of apps) {
      const same = day.apps.find((other) => other.id === app.id)
      if (same) same.seconds = same.seconds.map((seconds, hour) => seconds + (app.seconds[hour] ?? 0))
      else day.apps.push(app)
    }
    day.phones += 1
  }
  return days
}

/** The coding of a day, with everything WakaTime says of it. */
export interface CodingRecorded extends CodingUse {
  spans: (Stretch & { project: string })[] | null
  projects: StoredName[]
  languages: StoredName[]
  editors: StoredName[]
  categories: StoredName[]
}

/** The coding of each day between two days that was read from WakaTime. */
export async function codingOn(tx: Tx, userId: string, from: LocalDate, to: LocalDate): Promise<Map<LocalDate, CodingRecorded>> {
  const rows = await tx
    .select()
    .from(codingDays)
    .where(and(eq(codingDays.userId, userId), gte(codingDays.localDate, from), lte(codingDays.localDate, to)))
    .orderBy(asc(codingDays.localDate))
  return new Map(
    rows.map((row) => [
      row.localDate,
      {
        until: row.until,
        seconds: row.totalS,
        spans: row.spans === null ? null : row.spans.map(([at, seconds, project]) => ({ at, seconds, project })),
        projects: row.projects,
        languages: row.languages,
        editors: row.editors,
        categories: row.categories
      }
    ])
  )
}
