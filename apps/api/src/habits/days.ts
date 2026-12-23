/**
 * The days of a person as the rules of habits read them (`RuleDay` of the shared package): what
 * training, sleep, the journal, the trackers, the phone, the editor and the food diary hold for
 * each, all of it on the clock of the person. Read through the handle it is given, so that what has
 * just been written in the same transaction is seen: a habit is settled together with what keeps it.
 */
import {
  DAY_S,
  type LocalDate,
  type RuleDay,
  type RuleHabit,
  type RuleStanding,
  type SleepSpan,
  type Stretch,
  addDays,
  countedSteps,
  dateRange,
  localDateAt,
  ruleStanding,
  startOfIsoWeek
} from '@baseline/shared'
import { and, asc, eq, gte, lte } from 'drizzle-orm'
import { eatenOn, targetsUpTo } from '../aims/facts'
import type { Tx } from '../db/client'
import { stepDays, trackers, userProfiles, workouts } from '../db/schema'
import { countedNights, itsLeader, leaders, mainFirst } from '../nights/counted'
import { type SinceMidnight, sinceMidnight } from '../time/clock'
import { codingOn, screenOn } from '../time/recorded'
import { journalKindsOn, showedUp, sleepHoursOn } from './facts'

/** The clock of a person at a moment. */
export interface PersonClock {
  /**
   * The day it is for them, by the calendar of their time zone. The hour their own day begins at
   * plays no part: the phone and the editor count their days from midnight.
   */
  today: LocalDate
  /** The day a moment lies in, by the same calendar. */
  dayOf: (moment: Date) => LocalDate
  /** How far into a day the clock is, in seconds: DAY_S once the day is over, nothing before it begins. */
  passed: (day: LocalDate) => number
  /** Where a moment lies in a day, in seconds since its midnight: below zero before the day, past DAY_S after it. */
  secondsInto: SinceMidnight
}

export async function clockOf(tx: Tx, userId: string, now: Date): Promise<PersonClock> {
  const [profile] = await tx.select({ timeZone: userProfiles.timeZone }).from(userProfiles).where(eq(userProfiles.userId, userId))
  const timeZone = profile?.timeZone ?? 'Europe/Warsaw'
  const secondsInto = sinceMidnight(timeZone)
  const dayOf = (moment: Date): LocalDate => localDateAt(moment, timeZone)
  const today = dayOf(now)
  const soFar = secondsInto(today, now)
  return { today, dayOf, passed: (day) => (day < today ? DAY_S : day === today ? soFar : 0), secondsInto }
}

/** The workouts that count on each day between two days, as stretches on the clock of their day. */
async function workoutsOn(tx: Tx, userId: string, clock: PersonClock, from: LocalDate, to: LocalDate): Promise<Map<LocalDate, Stretch[]>> {
  const rows = await tx
    .select({ date: workouts.localDate, startedAt: workouts.startedAt, finishedAt: workouts.finishedAt })
    .from(workouts)
    .where(and(eq(workouts.userId, userId), showedUp, gte(workouts.localDate, from), lte(workouts.localDate, to)))
    .orderBy(asc(workouts.startedAt))
  const days = new Map<LocalDate, Stretch[]>()
  for (const { date, startedAt, finishedAt } of rows) {
    const seconds = Math.max(0, Math.round(((finishedAt ?? startedAt).getTime() - startedAt.getTime()) / 1000))
    days.set(date, [...(days.get(date) ?? []), { at: clock.secondsInto(date, startedAt), seconds }])
  }
  return days
}

/** The steps of each hour of each day between two days that anything counted, every hour from one tracker (countedSteps). */
async function stepsOn(tx: Tx, userId: string, from: LocalDate, to: LocalDate): Promise<Map<LocalDate, (number | null)[]>> {
  const rows = await tx
    .select({ localDate: stepDays.localDate, tracker: stepDays.trackerId, steps: stepDays.steps, wornMin: stepDays.wornMin })
    .from(stepDays)
    .innerJoin(trackers, and(eq(trackers.userId, stepDays.userId), eq(trackers.id, stepDays.trackerId)))
    .innerJoin(leaders, itsLeader)
    .where(and(eq(stepDays.userId, userId), gte(stepDays.localDate, from), lte(stepDays.localDate, to)))
    .orderBy(asc(stepDays.localDate), ...mainFirst('steps'))
  const sources = new Map<LocalDate, typeof rows>()
  for (const row of rows) sources.set(row.localDate, [...(sources.get(row.localDate) ?? []), row])
  const hours = new Map<LocalDate, (number | null)[]>()
  for (const [date, its] of sources) {
    const counted = countedSteps(its)
    if (counted) hours.set(date, counted.steps)
  }
  return hours
}

/**
 * What is recorded for each day between two days. It also reads back to the Monday of the week the
 * first of them lies in and the day before that Monday: the sum of a week begins there, and a window
 * over midnight and the evening before a night reach into the day before.
 */
export async function ruleDays(tx: Tx, userId: string, clock: PersonClock, from: LocalDate, to: LocalDate): Promise<(date: LocalDate) => RuleDay> {
  const first = addDays(startOfIsoWeek(from), -1)
  const nights = await countedNights(tx, userId, first, to)
  // A night lies on the clock of the day of waking, so sleep that began the evening before begins below zero.
  const slept = new Map<LocalDate, SleepSpan>(nights.map((night) => [night.localDate, { from: clock.secondsInto(night.localDate, night.startedAt), to: clock.secondsInto(night.localDate, night.endedAt) }]))
  const sleepHours = await sleepHoursOn(tx, userId, first, to, nights)
  const journalKinds = await journalKindsOn(tx, userId, first, to)
  const trained = await workoutsOn(tx, userId, clock, first, to)
  const steps = await stepsOn(tx, userId, first, to)
  const screen = await screenOn(tx, userId, first, to)
  const coding = await codingOn(tx, userId, first, to)
  const eaten = await eatenOn(tx, userId, first, to)
  const target = await targetsUpTo(tx, userId, to)
  return (date) => ({
    passed: clock.passed(date),
    workouts: trained.get(date) ?? [],
    sleepHours: sleepHours.get(date) ?? null,
    night: slept.get(date) ?? null,
    journalKinds: journalKinds.get(date) ?? [],
    steps: steps.get(date) ?? null,
    screen: screen.get(date) ?? null,
    coding: coding.get(date) ?? null,
    eaten: eaten.get(date) ?? null,
    target: target(date)
  })
}

/**
 * Where a habit kept by a rule stands on a day: by that day alone, or for a rule over a week by the
 * days from its Monday on. `dayOf` has to know the days back to that Monday and the day before it.
 */
export function standingOn(dayOf: (date: LocalDate) => RuleDay, habit: RuleHabit, date: LocalDate): RuleStanding {
  const first = habit.rule.weekly ? startOfIsoWeek(date) : date
  return ruleStanding(habit, dateRange(first, date).map(dayOf), dayOf(addDays(first, -1)))
}
