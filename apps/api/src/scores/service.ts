/**
 * The scores of days: of the night a person woke up from, of how the body came out of it, of the load
 * of the day on its scale, and of how stirred up the body was. Nothing of them is kept: they are
 * worked out when they are read, by the rules in domain/scores.ts and domain/load.ts of the shared
 * package, from the nights that count and the pulse of each day.
 */
import {
  type BodyNight,
  DEFAULT_SLEEP_NEED_MIN,
  type LocalDate,
  MAX_SIGNAL_DAYS,
  type ScoreDay,
  type ScoreReport,
  type ScoredNight,
  USUAL_WINDOW_DAYS,
  addDays,
  clockMinutes,
  dateRange,
  diffDays,
  quantile,
  recoveryOf,
  sleepScore
} from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { sleepNeedOn } from '../aims/service'
import { db } from '../db/client'
import { trackers, userProfiles } from '../db/schema'
import { ApiError } from '../http/errors'
import { countedNights } from '../nights/counted'
import { listLoad } from '../signals/load'
import { stressThrough } from '../signals/service'

const tenth = (value: number): number => Math.round(value * 10) / 10

/** Between which values eight in ten of some numbers lie, as usualRange of the shared package has it. */
function rangeOf(values: readonly number[]): { low: number, high: number } {
  const sorted = [...values].sort((a, b) => a - b)
  return { low: tenth(quantile(sorted, 0.1)), high: tenth(quantile(sorted, 0.9)) }
}

export async function listScores(userId: string, from: LocalDate, to: LocalDate): Promise<ScoreReport> {
  if (from > to) throw new ApiError(422, 'validation_error', '`from` is after `to`.', [{ path: 'from', message: 'Later than `to`' }])
  if (diffDays(from, to) >= MAX_SIGNAL_DAYS) throw new ApiError(422, 'validation_error', `At most ${MAX_SIGNAL_DAYS} days at a time.`, [{ path: 'to', message: 'Too far from `from`' }])

  const [profile] = await db.select({ timeZone: userProfiles.timeZone }).from(userProfiles).where(eq(userProfiles.userId, userId))
  const timeZone = profile?.timeZone ?? 'Europe/Warsaw'
  // What a night is compared with are the nights of the four weeks before it.
  const first = addDays(from, -USUAL_WINDOW_DAYS)
  const [nights, known, needOn, load, stress] = await Promise.all([
    countedNights(db, userId, first, to),
    db.select({ id: trackers.id, joinedTo: trackers.joinedTo }).from(trackers).where(eq(trackers.userId, userId)),
    sleepNeedOn(db, userId),
    listLoad(userId, from, to),
    stressThrough(userId, from, to)
  ])
  // Trackers joined together are one line: their nights are compared with one another.
  const lineOf = new Map(known.map((tracker) => [tracker.id, tracker.joinedTo ?? tracker.id]))
  const scored: ScoredNight[] = nights.map((night) => ({
    date: night.localDate,
    startClock: clockMinutes(night.startedAt, timeZone),
    spanMin: Math.round((night.endedAt.getTime() - night.startedAt.getTime()) / 60_000),
    asleepMin: night.asleepMin
  }))
  const bodies: BodyNight[] = nights.map((night) => ({ date: night.localDate, line: lineOf.get(night.trackerId) ?? night.trackerId, hrvMs: night.hrvMs, restingHr: night.restingHr }))
  const loads = new Map(load.items.map((day) => [day.date, day]))

  const items = dateRange(from, to).flatMap((date): ScoreDay[] => {
    const index = nights.findIndex((night) => night.localDate === date)
    const night = nights[index]
    const day: ScoreDay = { date, sleep: null, recovery: null, recoveryMissing: [], recoveryNights: 0, strain: null, stress: stress.get(date) ?? null }
    if (night) {
      const own = needOn(date)
      const needMin = own === null ? DEFAULT_SLEEP_NEED_MIN : Math.round(own * 60)
      const sleep = sleepScore(scored[index]!, scored, needMin)
      day.sleep = { ...sleep, asleepMin: night.asleepMin, needMin, needFrom: own === null ? 'default' : 'aim', tracker: night.trackerId }

      const body = bodies[index]!
      const { recovery, missing, nights: among } = recoveryOf(body, bodies, sleep.score)
      day.recoveryNights = among
      if (recovery && night.hrvMs !== null && night.restingHr !== null) {
        const before = bodies.filter((other) => other.line === body.line && other.date >= addDays(date, -USUAL_WINDOW_DAYS) && other.date < date)
        day.recovery = {
          ...recovery,
          hrvMs: night.hrvMs,
          restingHr: night.restingHr,
          usualHrv: rangeOf(before.flatMap(({ hrvMs }) => (hrvMs === null ? [] : [hrvMs]))),
          usualResting: rangeOf(before.flatMap(({ restingHr }) => (restingHr === null ? [] : [restingHr]))),
          nights: among
        }
      } else day.recoveryMissing = missing
    }
    const loaded = loads.get(date)
    if (loaded && loaded.strain !== null && loaded.strainBand !== null) day.strain = { value: loaded.strain, band: loaded.strainBand, whole: loaded.whole }
    return day.sleep || day.strain || day.stress ? [day] : []
  })
  return { items }
}
