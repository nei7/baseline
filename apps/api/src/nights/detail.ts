/**
 * One night with what was measured through it: its timeline, and the pulse. The pulse is that of the
 * days the night lay in, read the way a day is: each piece from one tracker, in the order the person
 * chose for the pulse, whichever of them measured the night.
 */
import { type LocalDate, type NightDetail, type NightHeart, PIECE_MIN, countedHeart } from '@baseline/shared'
import { and, asc, eq, gte, lte } from 'drizzle-orm'
import { db } from '../db/client'
import { heartDays, trackers, userProfiles } from '../db/schema'
import { ApiError } from '../http/errors'
import { clockOf } from '../signals/clock'
import { countedNights, itsLeader, leaders, mainFirst } from './counted'
import { toNight } from './service'

const PIECE_MS = PIECE_MIN * 60_000

export async function getNight(userId: string, date: LocalDate): Promise<NightDetail> {
  const [night] = await countedNights(db, userId, date, date)
  if (!night) throw new ApiError(404, 'not_found', 'No night on this day.')
  return { night: toNight(night), stages: night.stages, heart: await heartThrough(userId, night.startedAt.getTime(), night.endedAt.getTime()) }
}

/** The pulse from one moment to another, in pieces as the days keep them. null when none of it was measured. */
async function heartThrough(userId: string, start: number, end: number): Promise<NightHeart | null> {
  const [profile] = await db.select({ timeZone: userProfiles.timeZone }).from(userProfiles).where(eq(userProfiles.userId, userId))
  const at = clockOf(profile?.timeZone ?? 'Europe/Warsaw')
  // Clocks are whole quarters of an hour apart from UTC, so the pieces of a day begin where those of UTC do.
  const first = start - (start % PIECE_MS)
  const rows = await db
    .select({ localDate: heartDays.localDate, tracker: heartDays.trackerId, beats: heartDays.beats, hrv: heartDays.hrv })
    .from(heartDays)
    .innerJoin(trackers, and(eq(trackers.userId, heartDays.userId), eq(trackers.id, heartDays.trackerId)))
    .innerJoin(leaders, itsLeader)
    .where(and(eq(heartDays.userId, userId), gte(heartDays.localDate, at(first).date), lte(heartDays.localDate, at(end).date)))
    .orderBy(asc(heartDays.localDate), ...mainFirst('heart'))

  const days = new Map<LocalDate, { beats: (number | null)[], hrv: (number | null)[] }>()
  for (const date of new Set(rows.map((row) => row.localDate))) {
    const sources = rows.filter((row) => row.localDate === date)
    const counted = countedHeart(sources)
    // The variability of a piece is that of the tracker whose pulse counts there, never of another.
    days.set(date, { beats: counted.beats, hrv: counted.trackers.map((tracker, piece) => sources.find((source) => source.tracker === tracker)?.hrv[piece] ?? null) })
  }

  const heart: NightHeart = { startedAt: new Date(first).toISOString(), everyMin: PIECE_MIN, beats: [], hrv: [] }
  // In real time and not on the clock: an hour the clocks skipped is not in the night, and one that came twice is there twice.
  for (let moment = first; moment < end; moment += PIECE_MS) {
    const { date, piece } = at(moment)
    heart.beats.push(days.get(date)?.beats[piece] ?? null)
    heart.hrv.push(days.get(date)?.hrv[piece] ?? null)
  }
  return heart.beats.some((value) => value !== null) ? heart : null
}
