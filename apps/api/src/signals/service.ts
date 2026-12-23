/**
 * Steps and the pulse. Every tracker keeps what it measured in rows of its own; which of them counts
 * in an hour or in five minutes is worked out when they are read, by the rules in domain/signals.ts
 * of the shared package and in the order the person chose.
 */
import {
  AFTER_WORKOUT_MIN,
  type CalmPiece,
  type DayStress,
  type HeartDay,
  type HeartInput,
  type LocalDate,
  type Measured,
  PIECES,
  PIECE_MIN,
  type SignalsSaved,
  type StepDay,
  type StepsInput,
  USUAL_WINDOW_DAYS,
  type UsualCalm,
  WORKOUT_PIECE_SEC,
  type WorkoutHeart,
  type WorkoutHeartInput,
  addDays,
  arousedStretches,
  calmPieces,
  countedHeart,
  countedSteps,
  filledIn,
  heartSummary,
  mergedSteps,
  strainBand,
  strainOf,
  stressDay,
  stressLevels,
  usualCalm,
  workoutEffort
} from '@baseline/shared'
import { and, asc, eq, gte, inArray, isNull, lte } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { heartDays, stepDays, trackers, userProfiles, workoutHearts, workouts } from '../db/schema'
import { settleAims } from '../aims/service'
import { assertNotInFuture, settleHabits } from '../habits/service'
import { ApiError } from '../http/errors'
import { countedNights, itsLeader, leaders, mainFirst } from '../nights/counted'
import { heardOf, oneAtATime } from '../nights/trackers'
import { knownFor } from './basis'
import { clockOf } from './clock'

const measured = (values: Measured): boolean => values.some((value) => value !== null)
const same = (a: Measured, b: Measured): boolean => a.length === b.length && a.every((value, index) => value === b[index])

/** Rows in order of day, one group for each. */
export function byDay<Row extends { localDate: LocalDate }>(rows: readonly Row[]): Map<LocalDate, Row[]> {
  const days = new Map<LocalDate, Row[]>()
  for (const row of rows) days.set(row.localDate, [...(days.get(row.localDate) ?? []), row])
  return days
}

// ---- steps ------------------------------------------------------------------------------------

export async function listSteps(userId: string, from: LocalDate, to: LocalDate): Promise<StepDay[]> {
  if (from > to) throw new ApiError(422, 'validation_error', '`from` is after `to`.', [{ path: 'from', message: 'Later than `to`' }])
  const rows = await db
    .select({ localDate: stepDays.localDate, tracker: stepDays.trackerId, steps: stepDays.steps, wornMin: stepDays.wornMin })
    .from(stepDays)
    .innerJoin(trackers, and(eq(trackers.userId, stepDays.userId), eq(trackers.id, stepDays.trackerId)))
    .innerJoin(leaders, itsLeader)
    .where(and(eq(stepDays.userId, userId), gte(stepDays.localDate, from), lte(stepDays.localDate, to)))
    .orderBy(asc(stepDays.localDate), ...mainFirst('steps'))
  return [...byDay(rows)].flatMap(([date, sources]) => {
    const counted = countedSteps(sources)
    if (!counted) return []
    return [{ date, ...counted, sources: sources.map(({ tracker, steps }) => ({ tracker, total: steps.reduce<number>((sum, hour) => sum + (hour ?? 0), 0) })) }]
  })
}

export async function syncSteps(userId: string, { tracker, days }: StepsInput, now: Date = new Date()): Promise<SignalsSaved> {
  days.forEach((day, index) => assertNotInFuture(day.date, now, `days.${index}.date`))
  return db.transaction(async (tx) => {
    await oneAtATime(tx, userId)
    const trackerId = await heardOf(tx, { userId, trackerId: null }, tracker, now)
    const dates = days.map(({ date }) => date)
    const rows = await tx
      .select()
      .from(stepDays)
      .where(and(eq(stepDays.userId, userId), eq(stepDays.trackerId, trackerId), inArray(stepDays.localDate, dates)))
    const known = new Map(rows.map((row) => [row.localDate, row]))
    const changed: LocalDate[] = []
    for (const { date, ...sent } of days) {
      const before = known.get(date)
      const day = before ? mergedSteps(before, sent) : sent
      if (!measured(day.steps) || (before && same(before.steps, day.steps) && same(before.wornMin, day.wornMin))) continue
      await tx
        .insert(stepDays)
        .values({ userId, trackerId, localDate: date, ...day })
        .onConflictDoUpdate({ target: [stepDays.userId, stepDays.localDate, stepDays.trackerId], set: day })
      changed.push(date)
    }
    // Steps earn no points by themselves: they are those of a habit that counts them and of an aim the day meets.
    await settleHabits(userId, changed, tx, now)
    await settleAims(userId, changed, tx, now)
    return { saved: changed.length }
  })
}

// ---- the pulse of a day -----------------------------------------------------------------------

export async function syncHeart(userId: string, { tracker, days }: HeartInput, now: Date = new Date()): Promise<SignalsSaved> {
  days.forEach((day, index) => assertNotInFuture(day.date, now, `days.${index}.date`))
  return db.transaction(async (tx) => {
    await oneAtATime(tx, userId)
    const trackerId = await heardOf(tx, { userId, trackerId: null }, tracker, now)
    const dates = days.map(({ date }) => date)
    const rows = await tx
      .select()
      .from(heartDays)
      .where(and(eq(heartDays.userId, userId), eq(heartDays.trackerId, trackerId), inArray(heartDays.localDate, dates)))
    const known = new Map(rows.map((row) => [row.localDate, row]))
    let saved = 0
    for (const { date, ...sent } of days) {
      const before = known.get(date)
      const day = before ? whole(before, sent) : sent
      if (!measured(day.beats) || (before && same(before.beats, day.beats) && same(before.stillBeats, day.stillBeats) && same(before.hrv, day.hrv))) continue
      await tx
        .insert(heartDays)
        .values({ userId, trackerId, localDate: date, ...day })
        .onConflictDoUpdate({ target: [heartDays.userId, heartDays.localDate, heartDays.trackerId], set: day })
      saved++
    }
    return { saved }
  })
}

type HeartPieces = { beats: (number | null)[], stillBeats: (number | null)[], hrv: (number | null)[] }

/** A piece measured again is replaced as a whole: whether the body was still belongs to the pulse of that time. */
function whole(known: HeartPieces, sent: HeartPieces): HeartPieces {
  const again = (piece: number) => sent.beats[piece] !== null
  const merged = (key: keyof HeartPieces) => known[key].map((value, piece) => (again(piece) ? (sent[key][piece] ?? null) : value))
  return { beats: merged('beats'), stillBeats: merged('stillBeats'), hrv: merged('hrv') }
}

/** The pieces of each day in which being still says nothing about nerves: asleep, and in a workout with the time after it. */
async function leftOut(userId: string, from: LocalDate, to: LocalDate): Promise<(date: LocalDate) => ReadonlySet<number>> {
  const [profile] = await db.select({ timeZone: userProfiles.timeZone }).from(userProfiles).where(eq(userProfiles.userId, userId))
  const at = clockOf(profile?.timeZone ?? 'Europe/Warsaw')
  // The night that ends on the day after may begin on this one.
  const nights = await countedNights(db, userId, from, addDays(to, 1))
  const trained = await db
    .select({ startedAt: workouts.startedAt, finishedAt: workouts.finishedAt })
    .from(workouts)
    .where(and(eq(workouts.userId, userId), isNull(workouts.deletedAt), gte(workouts.localDate, addDays(from, -1)), lte(workouts.localDate, to)))
  const spans = [
    ...nights.map((night) => [night.startedAt.getTime(), night.endedAt.getTime()] as const),
    ...trained.map((workout) => [workout.startedAt.getTime(), (workout.finishedAt ?? workout.startedAt).getTime() + AFTER_WORKOUT_MIN * 60_000] as const)
  ]
  const days = new Map<LocalDate, Set<number>>()
  const step = PIECE_MIN * 60_000
  for (const [start, end] of spans) {
    // A workout somebody forgot to finish may be days long: no more than a day of it.
    const last = Math.min(end, start + PIECES * step)
    for (let moment = start - (start % step); moment <= last; moment += step) {
      const { date, piece } = at(moment)
      days.set(date, (days.get(date) ?? new Set()).add(piece))
    }
  }
  return (date) => days.get(date) ?? new Set()
}

/** A day with a pulse: what counted in each piece of it, whose it was, and the pieces spent awake and still. */
interface CalmDay {
  date: LocalDate
  counted: ReturnType<typeof countedHeart>
  lines: (string | null)[]
  pieces: (CalmPiece | null)[]
}

/** Every day with a pulse from four weeks before one day up to another: what is usual on a day is told by the weeks before it. */
async function calmDays(userId: string, from: LocalDate, to: LocalDate): Promise<CalmDay[]> {
  const first = addDays(from, -USUAL_WINDOW_DAYS)
  const rows = await db
    .select({ localDate: heartDays.localDate, tracker: heartDays.trackerId, line: leaders.id, beats: heartDays.beats, stillBeats: heartDays.stillBeats, hrv: heartDays.hrv })
    .from(heartDays)
    .innerJoin(trackers, and(eq(trackers.userId, heartDays.userId), eq(trackers.id, heartDays.trackerId)))
    .innerJoin(leaders, itsLeader)
    .where(and(eq(heartDays.userId, userId), gte(heartDays.localDate, first), lte(heartDays.localDate, to)))
    .orderBy(asc(heartDays.localDate), ...mainFirst('heart'))
  const days = byDay(rows)
  if (![...days.keys()].some((date) => date >= from)) return []
  const left = await leftOut(userId, first, to)
  return [...days].map(([date, sources]) => {
    const counted = countedHeart(sources)
    const whose = counted.trackers.map((id) => sources.find(({ tracker }) => tracker === id))
    const lines = whose.map((source) => source?.line ?? null)
    const pieces = calmPieces({
      lines,
      stillBeats: whose.map((source, piece) => source?.stillBeats[piece] ?? null),
      hrv: whose.map((source, piece) => source?.hrv[piece] ?? null),
      left: left(date)
    })
    return { date, counted, lines, pieces }
  })
}

/** What is usual on a day for each line, worked out once. */
function usualOn(calm: readonly CalmDay[], date: LocalDate): (line: string) => { usual: UsualCalm | null, days: number } {
  const usuals = new Map<string, { usual: UsualCalm | null, days: number }>()
  return (line) => {
    const known = usuals.get(line) ?? usualCalm(calm, { date, line })
    usuals.set(line, known)
    return known
  }
}

const NO_LEVELS: (number | null)[] = Array.from({ length: PIECES }, () => null)

export async function getHeart(userId: string, date: LocalDate): Promise<HeartDay> {
  const calm = await calmDays(userId, date, date)
  const its = calm.find((day) => day.date === date)
  const today = its?.counted ?? countedHeart([])
  const summary = heartSummary(today.beats)
  const nothing = { date, ...today, average: summary?.average ?? null, highest: summary?.highest ?? null, usual: null, usualDays: 0, aroused: [], levels: NO_LEVELS, stress: null }
  if (!summary || !its) return nothing

  const usualOf = usualOn(calm, date)
  const usual = usualOf(mostOf(its.lines))
  const levels = stressLevels(its.pieces, (line) => usualOf(line).usual)
  return {
    ...nothing,
    usual: usual.usual?.beats ?? null,
    usualDays: usual.days,
    aroused: arousedStretches(its.pieces, (line) => usualOf(line).usual).map((stretch) => ({ fromMin: stretch.from * PIECE_MIN, toMin: stretch.to * PIECE_MIN })),
    levels,
    stress: stressDay(levels)
  }
}

/** The stress of every day between two days that has one, each next to what was usual in the four weeks before it. */
export async function stressThrough(userId: string, from: LocalDate, to: LocalDate): Promise<Map<LocalDate, DayStress>> {
  const calm = await calmDays(userId, from, to)
  const found = new Map<LocalDate, DayStress>()
  for (const day of calm) {
    if (day.date < from) continue
    const usualOf = usualOn(calm, day.date)
    const stress = stressDay(stressLevels(day.pieces, (line) => usualOf(line).usual))
    if (stress) found.set(day.date, stress)
  }
  return found
}

/** The line that measured most of a day. The screen shows one usual range, and it is of this one. */
export function mostOf(lines: readonly (string | null)[]): string {
  const counts = new Map<string, number>()
  for (const line of lines) if (line !== null) counts.set(line, (counts.get(line) ?? 0) + 1)
  return [...counts].sort(([, a], [, b]) => b - a)[0]![0]
}

/** A load as the screen shows it: on the scale from 0 to 21, with the word for where on it that is. */
export function onScale(load: number | null): { strain: number | null, strainBand: ReturnType<typeof strainBand> | null } {
  const strain = strainOf(load)
  return { strain, strainBand: strain === null ? null : strainBand(strain) }
}

// ---- the pulse of a workout -------------------------------------------------------------------

const PIECE_MS = WORKOUT_PIECE_SEC * 1000
const LONGEST = (24 * 3_600_000) / PIECE_MS

/** Values that begin at one moment, as they are counted from another. What was before it is gone. */
function countedFrom(start: number, { startedAt, beats }: { startedAt: Date, beats: Measured }): (number | null)[] {
  const later = Math.round((startedAt.getTime() - start) / PIECE_MS)
  return later >= 0 ? [...Array<null>(Math.min(later, LONGEST)).fill(null), ...beats].slice(0, LONGEST) : beats.slice(-later)
}

/** The pulse of a workout from its beginning to its end, each piece from the first tracker that has it. */
export function throughWorkout({ startedAt, finishedAt }: { startedAt: Date, finishedAt: Date | null }, rows: readonly { tracker: string, startedAt: Date, beats: Measured }[]) {
  const sources = rows.map((row) => ({ tracker: row.tracker, beats: countedFrom(startedAt.getTime(), row) }))
  const longest = Math.max(0, ...sources.map(({ beats }) => beats.length))
  const length = finishedAt ? Math.min(longest, Math.ceil((finishedAt.getTime() - startedAt.getTime()) / PIECE_MS)) : longest
  return { sources, counted: countedHeart(sources, length) }
}

async function ownWorkout(tx: Tx, userId: string, id: string) {
  const [workout] = await tx
    .select({ localDate: workouts.localDate, startedAt: workouts.startedAt, finishedAt: workouts.finishedAt })
    .from(workouts)
    .where(and(eq(workouts.id, id), eq(workouts.userId, userId), isNull(workouts.deletedAt)))
  if (!workout) throw new ApiError(404, 'not_found', 'No workout with this id.')
  return workout
}

export async function getWorkoutHeart(userId: string, id: string, tx: Tx = db): Promise<WorkoutHeart> {
  const workout = await ownWorkout(tx, userId, id)
  const rows = await tx
    .select({ tracker: workoutHearts.trackerId, startedAt: workoutHearts.startedAt, beats: workoutHearts.beats })
    .from(workoutHearts)
    .innerJoin(trackers, and(eq(trackers.userId, workoutHearts.userId), eq(trackers.id, workoutHearts.trackerId)))
    .innerJoin(leaders, itsLeader)
    .where(and(eq(workoutHearts.userId, userId), eq(workoutHearts.workoutId, id)))
    .orderBy(...mainFirst('heart'))
  const { sources, counted } = throughWorkout(workout, rows)
  const summary = heartSummary(counted.beats)
  // By the resting and the highest pulse of the day the workout belongs to.
  const basis = summary ? (await knownFor(tx, userId, workout.localDate, workout.localDate)).on(workout.localDate).basis : null
  const effort = basis && workoutEffort(counted.beats, basis)
  return {
    beats: summary ? counted.beats : [],
    everySec: WORKOUT_PIECE_SEC,
    average: summary?.average ?? null,
    highest: summary?.highest ?? null,
    trackers: sources.map(({ tracker }) => tracker).filter((tracker) => counted.trackers.includes(tracker)),
    load: effort?.load ?? null,
    ...onScale(effort?.load ?? null),
    zoneMin: effort?.zoneMin ?? null
  }
}

export async function putWorkoutHeart(userId: string, id: string, { tracker, startedAt, beats }: WorkoutHeartInput, now: Date = new Date()): Promise<WorkoutHeart> {
  return db.transaction(async (tx) => {
    await oneAtATime(tx, userId)
    await ownWorkout(tx, userId, id)
    const trackerId = await heardOf(tx, { userId, trackerId: null }, tracker, now)
    const [known] = await tx
      .select({ startedAt: workoutHearts.startedAt, beats: workoutHearts.beats })
      .from(workoutHearts)
      .where(and(eq(workoutHearts.userId, userId), eq(workoutHearts.workoutId, id), eq(workoutHearts.trackerId, trackerId)))
    const sent = { startedAt: new Date(startedAt), beats }
    const start = Math.min(sent.startedAt.getTime(), known?.startedAt.getTime() ?? Infinity)
    const merged = known ? filledIn(countedFrom(start, known), countedFrom(start, sent)) : beats
    if (measured(merged) && !(known && known.startedAt.getTime() === start && same(known.beats, merged))) {
      const set = { startedAt: new Date(start), beats: merged }
      await tx
        .insert(workoutHearts)
        .values({ userId, workoutId: id, trackerId, ...set })
        .onConflictDoUpdate({ target: [workoutHearts.workoutId, workoutHearts.trackerId], set })
    }
    return getWorkoutHeart(userId, id, tx)
  })
}
