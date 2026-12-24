/**
 * The time of days as a model reads it: sleep, workouts, coding and the phone on the clock of the
 * person. Nothing is counted here. The numbers are those of the page of the day (time/service.ts),
 * cut down to the parts the person shares and said the way a clock shows them: hours as HH:MM,
 * lengths in whole minutes.
 *
 * Facts only. No score, no target and no word on how a day should be leaves from here.
 */
import {
  type AssistantAllow,
  DAY_S,
  type LocalDate,
  type NamedSeconds,
  type TimeDay,
  type TimeReport,
  type TimeTotals,
  type WeekTime,
  addDays,
  dateRange,
  diffDays,
  sleepHoursOf,
  toMinutes
} from '@baseline/shared'
import { db } from '../db/client'
import { countedNights } from '../nights/counted'
import { codingOn, screenOn } from '../time/recorded'
import { readTimeDay, readTimeReport } from '../time/service'

/** What of a day is shared apart from the rest. */
export const TIME_PARTS = ['sleep', 'workouts', 'phone', 'coding'] as const
export type TimePart = (typeof TIME_PARTS)[number]
type Shared = Record<TimePart, boolean>

/**
 * Which switch shares which part. The night is with what the devices measured and a workout with
 * training. Focus is made of two parts and needs both, and so does the phone around sleep.
 */
const sharedBy = (allow: AssistantAllow): Shared => ({ sleep: allow.body, workouts: allow.training, phone: allow.screen, coding: allow.coding })

/** Up to this many days come on the clock, hour by hour. More come as the totals of each day. */
export const CLOCK_DAYS = 7

/** The most apps and projects named for one day, for many days together, and in the review of a week. */
const NAMED_A_DAY = 6
const NAMED = 10
const NAMED_A_WEEK = 5

/** A name is what the person or an app called something. A long one is cut: a model needs no more to tell two apart. */
const NAME_CHARS = 80

/** A moment of a day as a clock shows it. One below zero is of the evening before, one past the end of the day of the night after. */
function clock(seconds: number): string {
  const minutes = ((Math.floor(seconds / 60) % 1440) + 1440) % 1440
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

const minutes = (seconds: number | null | undefined): number | undefined => (seconds === null || seconds === undefined ? undefined : toMinutes(seconds))

/** Where a reading stops short of the end of its day. A day read to its end says nothing. */
const readUntil = (until: number | null | undefined): string | undefined => (until === null || until === undefined || until >= DAY_S ? undefined : clock(until))

/** The first names of a list that has the most first, without those that come to no minute. */
const named = (list: readonly NamedSeconds[], most: number): { name: string, minutes: number }[] =>
  list
    .slice(0, most)
    .map(({ name, seconds }) => ({ name: name.slice(0, NAME_CHARS), minutes: toMinutes(seconds) }))
    .filter((entry) => entry.minutes > 0)

/** Whether a day says anything next to its date. */
const said = (day: { date: LocalDate }): boolean => Object.entries(day).some(([key, value]) => key !== 'date' && value !== undefined)

/** How far into each day the phone and the editor were read, in seconds since midnight; null for a day that was not read. */
async function reachOn(userId: string, from: LocalDate, to: LocalDate, shared: Shared) {
  const [phones, coded] = await Promise.all([shared.phone ? screenOn(db, userId, from, to) : null, shared.coding ? codingOn(db, userId, from, to) : null])
  return (date: LocalDate) => ({ phone: phones?.get(date)?.until ?? null, coding: coded?.get(date)?.until ?? null })
}

// ---- a few days, on the clock -----------------------------------------------------------------

function onTheClock(day: TimeDay, shared: Shared) {
  const sleep = shared.sleep ? day.sleep : null
  const coding = shared.coding ? day.coding : null
  const phone = shared.phone ? day.screen : null
  const focus = shared.phone && shared.coding ? day.focus : null
  const around = shared.phone && shared.sleep ? day.aroundSleep : null
  return {
    date: day.date,
    sleep: sleep ? { fellAsleep: clock(sleep.from), wokeUp: clock(sleep.to), hours: sleep.hours } : undefined,
    workouts: shared.workouts && day.workouts.length > 0 ? day.workouts.map(({ name, at, seconds }) => ({ name, began: clock(at), minutes: toMinutes(seconds) })) : undefined,
    coding: coding ? { minutes: toMinutes(coding.seconds), readUntil: readUntil(coding.until), byHour: coding.hours?.map(toMinutes), projects: named(coding.projects, NAMED_A_DAY) } : undefined,
    phone: phone
      ? {
          minutes: toMinutes(phone.seconds),
          unlocks: phone.unlocks,
          readUntil: readUntil(phone.until),
          byHour: phone.hours.map(toMinutes),
          apps: named(phone.apps, NAMED_A_DAY),
          phones: phone.phones > 1 ? phone.phones : undefined
        }
      : undefined,
    focus: focus ? { minutes: toMinutes(focus.seconds), blocks: focus.blocks.map(({ at, seconds }) => ({ from: clock(at), to: clock(at + seconds), minutes: toMinutes(seconds) })) } : undefined,
    phoneAroundSleep: around
      ? {
          beforeSleepMin: minutes(around.beforeSec),
          duringSleepMin: minutes(around.duringSec),
          unlocksDuringSleep: around.duringTimes ?? undefined,
          afterWakingMin: minutes(around.afterSec),
          putDownMinBeforeSleep: around.putDownMin ?? undefined,
          firstUnlockMinAfterWaking: around.pickedUpMin ?? undefined
        }
      : undefined
  }
}

async function clockDays(userId: string, from: LocalDate, to: LocalDate, shared: Shared) {
  const days: ReturnType<typeof onTheClock>[] = []
  // One day after another: each asks the database several things, and the question of a model is not worth every connection at once.
  for (const date of dateRange(from, to)) days.push(onTheClock(await readTimeDay(userId, date), shared))
  return days.filter(said)
}

// ---- many days, as totals ---------------------------------------------------------------------

async function totalDays(userId: string, report: TimeReport, shared: Shared) {
  const { from, to } = report
  // The night a device measured, as on the clock of a day. The hours typed in a check-in are shared with the mood, not here.
  const [nights, reach] = await Promise.all([shared.sleep ? countedNights(db, userId, from, to) : [], reachOn(userId, from, to, shared)])
  const slept = new Map(nights.map((night) => [night.localDate, sleepHoursOf(night)]))
  const counted = new Map(report.days.map((day) => [day.date, day]))
  return dateRange(from, to)
    .map((date) => {
      const day = counted.get(date)
      const trained = shared.workouts && day !== undefined && day.workouts > 0
      return {
        date,
        sleepHours: slept.get(date),
        workouts: trained ? day.workouts : undefined,
        workoutMin: trained ? toMinutes(day.workoutSec) : undefined,
        codingMin: shared.coding ? minutes(day?.codingSec) : undefined,
        codingReadUntil: readUntil(reach(date).coding),
        phoneMin: shared.phone ? minutes(day?.screenSec) : undefined,
        unlocks: shared.phone ? (day?.unlocks ?? undefined) : undefined,
        phoneReadUntil: readUntil(reach(date).phone),
        focusMin: shared.phone && shared.coding ? minutes(day?.focusSec) : undefined
      }
    })
    .filter(said)
}

// ---- what a tool answers ----------------------------------------------------------------------

type Range = { low: number, high: number } | null
const rangeOf = (range: Range, as: (value: number) => number): { low: number, high: number } | undefined => (range ? { low: as(range.low), high: as(range.high) } : undefined)

/** Between which values most days lay before the last one asked about, for the parts that are shared and have enough days. */
function usualOf({ usual }: TimeReport, shared: Shared) {
  const ranges = {
    codingMin: shared.coding ? rangeOf(usual.codingSec, toMinutes) : undefined,
    phoneMin: shared.phone ? rangeOf(usual.screenSec, toMinutes) : undefined,
    unlocks: shared.phone ? rangeOf(usual.unlocks, Math.round) : undefined,
    focusMin: shared.phone && shared.coding ? rangeOf(usual.focusSec, toMinutes) : undefined
  }
  return Object.values(ranges).some((range) => range !== undefined) ? ranges : undefined
}

/**
 * The days from `from` to `to` for a model: a few of them on the clock, more as totals. Only the
 * parts the person shares are in the answer, and the others are named.
 */
export async function readTime(userId: string, from: LocalDate, to: LocalDate, allow: AssistantAllow) {
  const shared = sharedBy(allow)
  const notShared = TIME_PARTS.filter((part) => !shared[part])
  if (notShared.length === TIME_PARTS.length) return { from, to, days: [], notShared }
  const report = await readTimeReport(userId, from, to)
  if (diffDays(from, to) < CLOCK_DAYS) return { from, to, days: await clockDays(userId, from, to, shared), usual: usualOf(report, shared), notShared }
  return {
    from,
    to,
    days: await totalDays(userId, report, shared),
    usual: usualOf(report, shared),
    apps: shared.phone ? report.apps.slice(0, NAMED).map(({ name, seconds, days }) => ({ name: name.slice(0, NAME_CHARS), minutes: toMinutes(seconds), days })) : undefined,
    projects: shared.coding ? named(report.projects, NAMED) : undefined,
    notShared
  }
}

// ---- the review of a week ---------------------------------------------------------------------

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0)
const meanOf = (values: readonly number[]): number | null => (values.length === 0 ? null : sum(values) / values.length)
const known = <Value>(values: readonly (Value | null)[]): Value[] => values.flatMap((value) => (value === null ? [] : [value]))

/**
 * The phone and coding of a week, for its review. Only a day read to its end counts, so that a day
 * half read, or one still going, does not pass for a quiet one. The week before stands next to it,
 * and what is usual is told by the four weeks before the Monday. null when neither is shared, or
 * neither has such a day.
 */
export async function readWeekTime(userId: string, monday: LocalDate, to: LocalDate, allow: AssistantAllow): Promise<WeekTime | null> {
  const shared = sharedBy(allow)
  if (!shared.phone && !shared.coding) return null
  const weekBefore = addDays(monday, -7)
  const [week, earlier, reach] = await Promise.all([readTimeReport(userId, monday, to), readTimeReport(userId, weekBefore, monday), reachOn(userId, weekBefore, to, shared)])

  /** The seconds of a day that count: of the phone and of coding where each was read to the end of the day, of focus where both were. */
  const counted = (day: TimeTotals) => {
    const phone = shared.phone && day.screenWhole
    const coding = shared.coding && (reach(day.date).coding ?? 0) >= DAY_S
    return { date: day.date, screenSec: phone ? day.screenSec : null, unlocks: phone ? day.unlocks : null, codingSec: coding ? day.codingSec : null, focusSec: phone && coding ? day.focusSec : null }
  }
  const days = week.days.map(counted)
  const before = earlier.days.filter(({ date }) => date < monday).map(counted)
  const perDayMin = (seconds: readonly (number | null)[]): number | null => {
    const mean = meanOf(known(seconds))
    return mean === null ? null : toMinutes(mean)
  }

  const screenMin = perDayMin(days.map((day) => day.screenSec))
  const codingMin = perDayMin(days.map((day) => day.codingSec))
  const focus = known(days.map((day) => day.focusSec))
  const time: WeekTime = {
    days: days
      .map(({ date, screenSec, unlocks, codingSec, focusSec }) => ({ date, screenMin: minutes(screenSec) ?? null, unlocks, codingMin: minutes(codingSec) ?? null, focusMin: minutes(focusSec) ?? null }))
      .filter(({ screenMin: phone, codingMin: coding }) => phone !== null || coding !== null),
    screen:
      screenMin === null
        ? null
        : {
            days: known(days.map((day) => day.screenSec)).length,
            perDayMin: screenMin,
            unlocksPerDay: Math.round(meanOf(known(days.map((day) => day.unlocks))) ?? 0),
            usual: rangeOf(earlier.usual.screenSec, toMinutes) ?? null,
            beforePerDayMin: perDayMin(before.map((day) => day.screenSec)),
            // Of everything read in the week: they say what was in front, not how long a day was.
            apps: named(week.apps, NAMED_A_WEEK)
          },
    coding:
      codingMin === null
        ? null
        : {
            days: known(days.map((day) => day.codingSec)).length,
            minutes: toMinutes(sum(known(days.map((day) => day.codingSec)))),
            perDayMin: codingMin,
            usual: rangeOf(earlier.usual.codingSec, toMinutes) ?? null,
            beforePerDayMin: perDayMin(before.map((day) => day.codingSec)),
            projects: named(week.projects, NAMED_A_WEEK),
            focusMin: focus.length === 0 ? null : toMinutes(sum(focus))
          }
  }
  return time.screen === null && time.coding === null ? null : time
}
