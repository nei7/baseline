/**
 * The load of days. Nothing of it is kept: it is worked out when it is read, by the rules in
 * domain/load.ts of the shared package, from the pulse of each day and of the workouts in it.
 */
import { type LoadReport, type LocalDate, MAX_SIGNAL_DAYS, PIECE_MIN, USUAL_WINDOW_DAYS, WORKOUT_PIECE_SEC, addDays, countedHeart, dateRange, dayLoad, diffDays, recentLoad, strainOf, usualLoad } from '@baseline/shared'
import { and, asc, eq, gte, isNull, lte } from 'drizzle-orm'
import { db } from '../db/client'
import { heartDays, trackers, workoutHearts, workouts } from '../db/schema'
import { ApiError } from '../http/errors'
import { type NightRow, itsLeader, leaders, mainFirst } from '../nights/counted'
import { knownFor } from './basis'
import { clockOf } from './clock'
import { byDay, mostOf, onScale, throughWorkout } from './service'

type Clock = ReturnType<typeof clockOf>

const PIECE_MS = PIECE_MIN * 60_000
const VALUE_MS = WORKOUT_PIECE_SEC * 1000

/** A clock that looks up each piece once: a workout has sixty values in every one of them. */
function byPiece(at: Clock): Clock {
  const seen = new Map<number, ReturnType<Clock>>()
  return (moment) => {
    const start = moment - (moment % PIECE_MS)
    const known = seen.get(start) ?? at(start)
    seen.set(start, known)
    return known
  }
}

/** The pieces of each day that a night lies in. */
function inNights(nights: readonly NightRow[], at: Clock): Map<LocalDate, Set<number>> {
  const days = new Map<LocalDate, Set<number>>()
  for (const { startedAt, endedAt } of nights) {
    for (let moment = startedAt.getTime() - (startedAt.getTime() % PIECE_MS); moment < endedAt.getTime(); moment += PIECE_MS) {
      const { date, piece } = at(moment)
      days.set(date, (days.get(date) ?? new Set()).add(piece))
    }
  }
  return days
}

/**
 * The pulse of workouts by the day and the piece of it they fell in, one value for every few seconds
 * of the piece. Where two workouts ran at once, a moment is that of the one that began first.
 */
async function inWorkouts(userId: string, from: LocalDate, to: LocalDate, at: Clock): Promise<Map<LocalDate, Map<number, (number | null)[]>>> {
  const rows = await db
    .select({ id: workouts.id, began: workouts.startedAt, finishedAt: workouts.finishedAt, tracker: workoutHearts.trackerId, startedAt: workoutHearts.startedAt, beats: workoutHearts.beats })
    .from(workoutHearts)
    .innerJoin(workouts, and(eq(workouts.userId, workoutHearts.userId), eq(workouts.id, workoutHearts.workoutId)))
    .innerJoin(trackers, and(eq(trackers.userId, workoutHearts.userId), eq(trackers.id, workoutHearts.trackerId)))
    .innerJoin(leaders, itsLeader)
    // The day a workout belongs to is the person's own, and may be the one before or after that of its pulse.
    .where(and(eq(workoutHearts.userId, userId), isNull(workouts.deletedAt), gte(workouts.localDate, addDays(from, -1)), lte(workouts.localDate, addDays(to, 1))))
    .orderBy(asc(workouts.startedAt), asc(workouts.id), ...mainFirst('heart'))
  const byWorkout = new Map<string, typeof rows>()
  for (const row of rows) byWorkout.set(row.id, [...(byWorkout.get(row.id) ?? []), row])

  const days = new Map<LocalDate, Map<number, (number | null)[]>>()
  for (const its of byWorkout.values()) {
    const { began, finishedAt } = its[0]!
    throughWorkout({ startedAt: began, finishedAt }, its).counted.beats.forEach((beats, index) => {
      if (beats === null) return
      const moment = began.getTime() + index * VALUE_MS
      const { date, piece } = at(moment)
      const pieces = days.get(date) ?? new Map<number, (number | null)[]>()
      const values = pieces.get(piece) ?? Array<number | null>(PIECE_MS / VALUE_MS).fill(null)
      values[Math.floor((moment % PIECE_MS) / VALUE_MS)] ??= beats
      days.set(date, pieces.set(piece, values))
    })
  }
  return days
}

export async function listLoad(userId: string, from: LocalDate, to: LocalDate): Promise<LoadReport> {
  if (from > to) throw new ApiError(422, 'validation_error', '`from` is after `to`.', [{ path: 'from', message: 'Later than `to`' }])
  if (diffDays(from, to) >= MAX_SIGNAL_DAYS) throw new ApiError(422, 'validation_error', `At most ${MAX_SIGNAL_DAYS} days at a time.`, [{ path: 'to', message: 'Too far from `from`' }])
  // What is usual on the last day is told by the four weeks before it, and so is what stands next to its last seven days.
  const before = addDays(to, -USUAL_WINDOW_DAYS)
  const first = from < before ? from : before
  const known = await knownFor(db, userId, first, to)
  const at = byPiece(clockOf(known.timeZone))
  const rows = await db
    .select({ localDate: heartDays.localDate, tracker: heartDays.trackerId, line: leaders.id, beats: heartDays.beats })
    .from(heartDays)
    .innerJoin(trackers, and(eq(trackers.userId, heartDays.userId), eq(trackers.id, heartDays.trackerId)))
    .innerJoin(leaders, itsLeader)
    .where(and(eq(heartDays.userId, userId), gte(heartDays.localDate, first), lte(heartDays.localDate, to)))
    .orderBy(asc(heartDays.localDate), ...mainFirst('heart'))
  const means = byDay(rows)
  const trained = await inWorkouts(userId, first, to, at)
  const asleep = inNights(known.nights, at)

  const days = dateRange(first, to).flatMap((date) => {
    const sources = means.get(date) ?? []
    const counted = countedHeart(sources)
    const day = dayLoad({ beats: counted.beats, workouts: trained.get(date) ?? new Map(), night: asleep.get(date) ?? new Set() }, known.on(date).basis)
    if (!day) return []
    const lines = counted.trackers.map((id) => sources.find(({ tracker }) => tracker === id)?.line ?? null)
    const line = lines.some((its) => its !== null) ? mostOf(lines) : null
    return [{ date, line, load: day.effort?.load ?? null, zoneMin: day.effort?.zoneMin ?? null, measuredMin: day.measuredMin, whole: day.whole }]
  })
  const last = days.find((day) => day.date === to)
  const usual = last ? usualLoad(days, last) : { usual: null, days: 0 }
  const lately = last ? recentLoad(days, last) : { recent: null, before: null }
  const { basis, missing } = known.on(to)
  return {
    items: days.filter((day) => day.date >= from).map(({ date, load, zoneMin, measuredMin, whole }) => ({ date, load, ...onScale(load), zoneMin, measuredMin, whole })),
    basis: basis && { ...basis, resting: Math.round(basis.resting * 10) / 10 },
    missing,
    usual: usual.usual,
    usualStrain: usual.usual && { low: strainOf(usual.usual.low), high: strainOf(usual.usual.high) },
    usualDays: usual.days,
    recent: lately.recent,
    before: lately.before
  }
}
