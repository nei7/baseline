/**
 * A day on the clock: what the phone and the editor recorded, next to sleep and training.
 *
 * Everything here lies on the clock of the person. A stretch begins `at` seconds after the midnight
 * its day began with and lasts `seconds`. What the phone and the editor recorded stays inside its
 * day. A night and a workout belong to one day and may reach out of it: the night begins below
 * zero when sleep began the evening before, and a workout may end past DAY_S.
 *
 * Only the server counts with these, when a day is read and when a habit is settled, so there is
 * no second version in Dart: the phone shows the answer of the server, as it does with the load.
 *
 * Three things here are choices of ours, not findings, and the screen says so:
 *  - the time of the phone is the time it was unlocked, the home screen included, so it is a
 *    little more than the apps add up to;
 *  - focus (FOCUS_MIN, GLANCE_S) is coding that the phone did not break into;
 *  - "before sleep" and "after waking" are the hour and the half hour of BEFORE_SLEEP_MIN and
 *    AFTER_WAKING_MIN.
 * None of them is a score, and none has a target.
 */
import { type LocalDate, isoWeekday } from '../dates'
import { type UsualRange, quantile } from './nights'

export const DAY_S = 86_400
export const HOUR_S = 3600

export interface Stretch {
  /** Seconds since the midnight of the day. */
  at: number
  seconds: number
}

const endOf = (stretch: Stretch): number => stretch.at + stretch.seconds

/** Whole minutes of a number of seconds, to the nearest. */
export const toMinutes = (seconds: number): number => Math.round(seconds / 60)

/** The seconds of the stretches that lie between two moments. Stretches that overlap count twice: join them first. */
export function secondsIn(stretches: readonly Stretch[], from: number, to: number): number {
  let total = 0
  for (const stretch of stretches) total += Math.max(0, Math.min(endOf(stretch), to) - Math.max(stretch.at, from))
  return total
}

/** The stretches in order, those that touch, overlap or lie no more than `gap` seconds apart made into one. */
export function joined(stretches: readonly Stretch[], gap = 0): Stretch[] {
  const sorted = stretches.filter((stretch) => stretch.seconds > 0).sort((a, b) => a.at - b.at)
  const result: Stretch[] = []
  for (const stretch of sorted) {
    const last = result[result.length - 1]
    if (last && stretch.at <= endOf(last) + gap) last.seconds = Math.max(endOf(last), endOf(stretch)) - last.at
    else result.push({ at: stretch.at, seconds: stretch.seconds })
  }
  return result
}

/** The stretches cut down to what lies between two moments. */
export function between<T extends Stretch>(stretches: readonly T[], from: number, to: number): T[] {
  return stretches.flatMap((stretch) => {
    const at = Math.max(stretch.at, from)
    const seconds = Math.min(endOf(stretch), to) - at
    return seconds > 0 ? [{ ...stretch, at, seconds }] : []
  })
}

/** What is left of the stretches when others are cut out of them. */
export function without(stretches: readonly Stretch[], cuts: readonly Stretch[]): Stretch[] {
  let left = joined(stretches)
  for (const cut of joined(cuts)) {
    left = left.flatMap((stretch) => {
      if (cut.at >= endOf(stretch) || endOf(cut) <= stretch.at) return [stretch]
      const parts: Stretch[] = []
      if (cut.at > stretch.at) parts.push({ at: stretch.at, seconds: cut.at - stretch.at })
      if (endOf(cut) < endOf(stretch)) parts.push({ at: endOf(cut), seconds: endOf(stretch) - endOf(cut) })
      return parts
    })
  }
  return left
}

/** The seconds the stretches take up in each of the 24 hours of a day. */
export function hoursOf(stretches: readonly Stretch[]): number[] {
  return Array.from({ length: 24 }, (_, hour) => secondsIn(stretches, hour * HOUR_S, (hour + 1) * HOUR_S))
}

// ---- focus ------------------------------------------------------------------------------------

/** Coding counts as focus from this many minutes without the phone. A choice of ours, the length of one sitting in the Pomodoro method; not a finding. */
export const FOCUS_MIN = 25

/** The phone unlocked for no longer than this is a glance: it breaks nothing. */
export const GLANCE_S = 30

/** Coding that stops for no longer than this is one stretch: the editor reports a file and a project at a time. */
export const SAME_STRETCH_S = 120

/**
 * The stretches of coding the phone did not break into, each at least FOCUS_MIN long. `until` is
 * how far into the day both readings go: what lies past it is not known to be unbroken yet. A
 * stretch is of one day, so one that runs over midnight is two.
 */
export function focusBlocks(coding: readonly Stretch[], phone: readonly Stretch[], until: number = DAY_S): Stretch[] {
  const worked = between(joined(coding, SAME_STRETCH_S), 0, until)
  const breaks = phone.filter((session) => session.seconds > GLANCE_S)
  return without(worked, breaks).filter((block) => block.seconds >= FOCUS_MIN * 60)
}

// ---- the phone next to sleep ------------------------------------------------------------------

/** What a phone recorded of a day: when it was unlocked, and how far into the day the reading goes (DAY_S: all of it). */
export interface PhoneDay {
  until: number
  sessions: readonly Stretch[]
}

/** A night on the clock of the day of waking. `from` is below zero when sleep began the evening before. */
export interface SleepSpan {
  from: number
  to: number
}

export interface PhoneTime {
  seconds: number
  /** The readings go as far as the moments asked about: the number will not grow. */
  final: boolean
}

/**
 * The seconds the phone was unlocked between two moments of a day. What lies before its midnight
 * is taken from the day before. null when a day that is needed has no reading at all: nothing
 * recorded is not the same as nothing done.
 */
export function phoneBetween(from: number, to: number, day: PhoneDay | null, dayBefore: PhoneDay | null): PhoneTime | null {
  let seconds = 0
  let final = true
  if (from < 0) {
    if (!dayBefore) return null
    const end = Math.min(to, 0) + DAY_S
    seconds += secondsIn(dayBefore.sessions, from + DAY_S, end)
    final &&= dayBefore.until >= end
  }
  if (to > 0) {
    if (!day) return null
    const end = Math.min(to, DAY_S)
    seconds += secondsIn(day.sessions, Math.max(from, 0), end)
    final &&= day.until >= end
  }
  return { seconds, final }
}

/** The phone in the last minutes before falling asleep is counted over this long. */
export const BEFORE_SLEEP_MIN = 60

/** And in the first minutes after waking up over this long. */
export const AFTER_WAKING_MIN = 30

export interface AroundSleep {
  /** Seconds of the phone in the BEFORE_SLEEP_MIN minutes before sleep began. null: no reading of that time. */
  beforeSec: number | null
  /** Seconds of the phone between falling asleep and waking up, and how many times it was unlocked then. */
  duringSec: number | null
  duringTimes: number | null
  /** Seconds of the phone in the AFTER_WAKING_MIN minutes after waking up. */
  afterSec: number | null
  /** Minutes between putting the phone down for the last time and falling asleep. 0: it was in the hand then. null: not known. */
  putDownMin: number | null
  /** Minutes between waking up and unlocking the phone for the first time. null: not known, or not unlocked yet. */
  pickedUpMin: number | null
}

/** The phone around a night: before it, in it and after it. Facts only; nothing here says how it should be. */
export function aroundSleep(night: SleepSpan, day: PhoneDay | null, dayBefore: PhoneDay | null): AroundSleep {
  const before = phoneBetween(night.from - BEFORE_SLEEP_MIN * 60, night.from, day, dayBefore)
  const during = phoneBetween(night.from, night.to, day, dayBefore)
  const after = phoneBetween(night.to, night.to + AFTER_WAKING_MIN * 60, day, dayBefore)
  // A reading that stops before the end of a time has not seen all of it. What it saw is not said: it would pass for the whole.
  const seen = (time: PhoneTime | null): number | null => (time?.final ? time.seconds : null)

  // Both days on the clock of the day of waking, as far as each is known.
  const known = [...(dayBefore ? dayBefore.sessions.map((session) => ({ at: session.at - DAY_S, seconds: session.seconds })) : []), ...(day ? day.sessions : [])]
  const reaches = (moment: number): boolean => (moment <= 0 ? dayBefore !== null && dayBefore.until >= moment + DAY_S : day !== null && day.until >= moment)

  let putDownMin: number | null = null
  // Known only when the reading goes up to the moment of falling asleep. Without the evening before, a phone not touched since midnight says nothing.
  if (reaches(night.from)) {
    const earlier = known.filter((session) => session.at < night.from)
    const last = earlier.reduce<number | null>((latest, session) => (latest === null || endOf(session) > latest ? endOf(session) : latest), null)
    if (last !== null) putDownMin = Math.max(0, toMinutes(night.from - last))
  }

  let pickedUpMin: number | null = null
  if (day !== null && night.to >= 0) {
    const first = day.sessions.filter((session) => endOf(session) > night.to).reduce<number | null>((earliest, session) => (earliest === null || session.at < earliest ? session.at : earliest), null)
    if (first !== null) pickedUpMin = Math.max(0, toMinutes(first - night.to))
  }

  const times = known.filter((session) => session.at >= night.from && session.at < night.to).length
  return {
    beforeSec: seen(before),
    duringSec: seen(during),
    duringTimes: during?.final ? times : null,
    afterSec: seen(after),
    putDownMin,
    pickedUpMin
  }
}

// ---- many days --------------------------------------------------------------------------------

/** What is usual is said from this many days of the four weeks before. The same numbers as for nights. */
export const USUAL_TIME_MIN_DAYS = 10
export const USUAL_TIME_WINDOW_DAYS = 28

/** Between which values most of the given ones lie (eight in ten). null with too few to call anything usual. */
export function usualOf(values: readonly number[]): UsualRange | null {
  if (values.length < USUAL_TIME_MIN_DAYS) return null
  const sorted = [...values].sort((a, b) => a - b)
  return { low: quantile(sorted, 0.1), high: quantile(sorted, 0.9) }
}

/** The mean of each of the 24 hours over the days given. null without a day. */
export function meanHours(days: readonly (readonly number[])[]): number[] | null {
  if (days.length === 0) return null
  return Array.from({ length: 24 }, (_, hour) => days.reduce((sum, day) => sum + (day[hour] ?? 0), 0) / days.length)
}

/** The mean of each weekday, Monday first, over the days that have a value. null for a weekday without one. */
export function meanByWeekday(days: readonly { date: LocalDate, value: number | null }[]): (number | null)[] {
  const sums = Array.from({ length: 7 }, () => ({ total: 0, count: 0 }))
  for (const { date, value } of days) {
    if (value === null) continue
    const slot = sums[isoWeekday(date) - 1]!
    slot.total += value
    slot.count++
  }
  return sums.map(({ total, count }) => (count === 0 ? null : total / count))
}

/** Two groups of days are put side by side only when each has this many. Fewer would be a story about single days. */
export const SIDE_MIN_DAYS = 5

export interface Side {
  days: number
  mean: number
}

/**
 * The mean of a value on the days that are of a kind (days with a workout) and on those that are
 * not. null when either side has fewer than SIDE_MIN_DAYS days with a value. What it shows is
 * that the two went together, never that one made the other.
 */
export function withAndWithout(days: readonly { is: boolean, value: number | null }[]): { with: Side, without: Side } | null {
  const side = (is: boolean): Side | null => {
    const values = days.flatMap((day) => (day.is === is && day.value !== null ? [day.value] : []))
    return values.length < SIDE_MIN_DAYS ? null : { days: values.length, mean: values.reduce((sum, value) => sum + value, 0) / values.length }
  }
  const [yes, no] = [side(true), side(false)]
  return yes && no ? { with: yes, without: no } : null
}
