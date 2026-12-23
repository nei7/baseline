/**
 * How days were spent, read back from what the other modules keep. Nothing is stored here, and
 * nothing is worked out here that has a rule of its own: which night counts, which workouts and
 * steps do, what is on the plan of a day and what focus is are asked where they are decided.
 */
import {
  DAY_S,
  type LocalDate,
  MAX_TIME_DAYS,
  MOST_TIME_NAMES,
  type NamedSeconds,
  type SleepSpan,
  type Stretch,
  type TimeDay,
  type TimeReport,
  type TimeTotals,
  USUAL_TIME_WINDOW_DAYS,
  addDays,
  aroundSleep,
  dateRange,
  dayPlan,
  diffDays,
  focusBlocks,
  hoursOf,
  joined,
  meanByWeekday,
  meanHours,
  minutesOf,
  sleepHoursOf,
  usualOf,
  withAndWithout
} from '@baseline/shared'
import { and, asc, eq, gte, isNotNull, isNull, lte, sql } from 'drizzle-orm'
import { db } from '../db/client'
import { userProfiles, workoutSets, workouts } from '../db/schema'
import { loadDayFacts } from '../habits/service'
import { ApiError } from '../http/errors'
import { countedNights } from '../nights/counted'
import { listPlanner } from '../planner/service'
import { listSteps } from '../signals/service'
import { type SinceMidnight, sinceMidnight } from './clock'
import { type CodingRecorded, type ScreenRecorded, codingOn, screenOn } from './recorded'

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0)
const secondsOf = (stretches: readonly Stretch[]): number => sum(stretches.map(({ seconds }) => seconds))

/** The most first, and of two with as much the one that comes first by name: the same list always reads the same. */
const mostFirst = <Named extends NamedSeconds>(named: readonly Named[]): Named[] => [...named].sort((a, b) => b.seconds - a.seconds || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))

/** The reading goes to the end of its day: its numbers will not grow. */
const whole = (reading: { until: number } | null): boolean => reading !== null && reading.until >= DAY_S

async function clockOf(userId: string): Promise<SinceMidnight> {
  const [profile] = await db.select({ timeZone: userProfiles.timeZone }).from(userProfiles).where(eq(userProfiles.userId, userId))
  return sinceMidnight(profile?.timeZone ?? 'Europe/Warsaw')
}

/** Workouts in the order they began. The same rule as for their points and for the habits they keep: finished, with at least one set done. */
async function workoutsOn(userId: string, from: LocalDate, to: LocalDate) {
  const rows = await db
    .select({ id: workouts.id, name: workouts.name, date: workouts.localDate, startedAt: workouts.startedAt, finishedAt: workouts.finishedAt })
    .from(workouts)
    .where(
      and(
        eq(workouts.userId, userId),
        isNull(workouts.deletedAt),
        isNotNull(workouts.finishedAt),
        gte(workouts.localDate, from),
        lte(workouts.localDate, to),
        sql`exists (select 1 from ${workoutSets} where ${workoutSets.workoutId} = ${workouts.id} and ${workoutSets.completedAt} is not null)`
      )
    )
    .orderBy(asc(workouts.startedAt), asc(workouts.id))
  return rows.map(({ finishedAt, ...workout }) => ({ ...workout, seconds: Math.round(((finishedAt ?? workout.startedAt).getTime() - workout.startedAt.getTime()) / 1000) }))
}

/** Coding the phone did not break into. Known only with both, and as far into the day as the one of them that was read the least far. */
function focusOf(coding: CodingRecorded | null, screen: ScreenRecorded | null): TimeDay['focus'] {
  if (!coding?.spans || !screen) return null
  const blocks = focusBlocks(coding.spans, screen.sessions, Math.min(coding.until, screen.until))
  return { seconds: secondsOf(blocks), blocks }
}

// ---- one day ----------------------------------------------------------------------------------

function codingOf(day: CodingRecorded): NonNullable<TimeDay['coding']> {
  return {
    until: day.until,
    seconds: day.seconds,
    // Two projects open at once are one stretch of coding, not two.
    hours: day.spans && hoursOf(joined(day.spans)),
    spans: day.spans,
    projects: mostFirst(day.projects),
    languages: mostFirst(day.languages),
    editors: mostFirst(day.editors),
    categories: mostFirst(day.categories)
  }
}

/** Phones are different screens: what two of them did at once counts twice in the time, and is one stretch on the clock. */
function screenOf(day: ScreenRecorded): NonNullable<TimeDay['screen']> {
  return {
    until: day.until,
    seconds: secondsOf(day.sessions),
    unlocks: sum(day.unlocks),
    hours: hoursOf(day.sessions),
    unlocksByHour: day.unlocks,
    sessions: joined(day.sessions),
    apps: mostFirst(day.apps.map(({ id, name, seconds }) => ({ id, name, seconds: sum(seconds), hours: seconds }))),
    phones: day.phones
  }
}

/** The phone next to a night. null when none of it is known: as far as this night goes, no phone was read. */
function nextToSleep(night: SleepSpan, day: ScreenRecorded | null, dayBefore: ScreenRecorded | null): TimeDay['aroundSleep'] {
  const around = aroundSleep(night, day, dayBefore)
  return Object.values(around).some((value) => value !== null) ? around : null
}

export async function readTimeDay(userId: string, date: LocalDate): Promise<TimeDay> {
  const at = await clockOf(userId)
  const [night] = await countedNights(db, userId, date, date)
  const sleep = night ? { from: at(date, night.startedAt), to: at(date, night.endedAt), hours: sleepHoursOf(night) } : null
  const trained = await workoutsOn(userId, date, date)
  const plan = dayPlan(await listPlanner(userId, date, date, false), date)
  const coding = (await codingOn(db, userId, date, date)).get(date) ?? null
  // The evening before a night is on the phone of the day before.
  const phones = await screenOn(db, userId, addDays(date, -1), date)
  const screen = phones.get(date) ?? null
  const [steps] = await listSteps(userId, date, date)
  return {
    date,
    sleep,
    workouts: trained.map(({ id, name, startedAt, seconds }) => ({ id, name, at: at(date, startedAt), seconds })),
    plan: plan.flatMap(({ item }) =>
      item.time === null
        ? []
        : [{ id: item.id, title: item.title, event: item.kind === 'event', at: minutesOf(item.time) * 60, seconds: item.durationMin === null ? null : item.durationMin * 60, done: item.doneDate !== null }]
    ),
    coding: coding && codingOf(coding),
    screen: screen && screenOf(screen),
    steps: steps?.steps ?? null,
    focus: focusOf(coding, screen),
    aroundSleep: sleep && nextToSleep(sleep, screen, phones.get(addDays(date, -1)) ?? null)
  }
}

// ---- many days --------------------------------------------------------------------------------

/** What the phones and the editor recorded of a day, and what that adds up to. */
interface Spent {
  date: LocalDate
  screen: ScreenRecorded | null
  coding: CodingRecorded | null
  screenSec: number | null
  unlocks: number | null
  codingSec: number | null
  focusSec: number | null
}

function spentOn(date: LocalDate, screen: ScreenRecorded | null, coding: CodingRecorded | null): Spent {
  return { date, screen, coding, screenSec: screen && secondsOf(screen.sessions), unlocks: screen && sum(screen.unlocks), codingSec: coding && coding.seconds, focusSec: focusOf(coding, screen)?.seconds ?? null }
}

type Among = Pick<Spent, 'date' | 'screenSec' | 'unlocks' | 'codingSec' | 'focusSec'>

/**
 * The numbers of a day as they stand among those of other days, in what is usual and in every
 * mean: only where the reading goes to the end of the day. A day that is still going, or one a
 * phone was last read on at noon, would pass for a day with less.
 */
function among(day: Spent): Among {
  const [phone, editor] = [whole(day.screen), whole(day.coding)]
  return { date: day.date, screenSec: phone ? day.screenSec : null, unlocks: phone ? day.unlocks : null, codingSec: editor ? day.codingSec : null, focusSec: phone && editor ? day.focusSec : null }
}

const known = (values: readonly (number | null)[]): number[] => values.flatMap((value) => (value === null ? [] : [value]))

/** The apps of the days together, the most in front first. Each under the name the person saw last: apps are renamed. */
function appsOver(days: readonly Spent[]): TimeReport['apps'] {
  const apps = new Map<string, TimeReport['apps'][number]>()
  for (const { screen } of days) {
    for (const { id, name, seconds } of screen?.apps ?? []) {
      const before = apps.get(id)
      apps.set(id, { id, name, seconds: (before?.seconds ?? 0) + sum(seconds), days: (before?.days ?? 0) + 1 })
    }
  }
  return mostFirst([...apps.values()]).slice(0, MOST_TIME_NAMES)
}

/** What goes by one name on several days, added up, the most first. */
function namedOver(days: readonly (readonly NamedSeconds[])[]): NamedSeconds[] {
  const totals = new Map<string, number>()
  for (const day of days) for (const { name, seconds } of day) totals.set(name, (totals.get(name) ?? 0) + seconds)
  return mostFirst([...totals].map(([name, seconds]) => ({ name, seconds }))).filter(({ seconds }) => seconds > 0)
}

export async function readTimeReport(userId: string, from: LocalDate, to: LocalDate): Promise<TimeReport> {
  if (from > to) throw new ApiError(422, 'validation_error', '`from` is after `to`.', [{ path: 'from', message: 'Later than `to`' }])
  if (diffDays(from, to) >= MAX_TIME_DAYS) throw new ApiError(422, 'validation_error', `At most ${MAX_TIME_DAYS} days at a time.`, [{ path: 'to', message: 'Too far from `from`' }])
  // What is usual on the last day is told by the weeks before it.
  const before = addDays(to, -USUAL_TIME_WINDOW_DAYS)
  const first = from < before ? from : before
  const phones = await screenOn(db, userId, first, to)
  const coded = await codingOn(db, userId, first, to)
  const spent = dateRange(first, to).map((date) => spentOn(date, phones.get(date) ?? null, coded.get(date) ?? null))
  const earlier = spent.filter(({ date }) => date >= before && date < to).map(among)

  const trained = await workoutsOn(userId, from, to)
  // Sleep as a habit kept by sleep reads it: what the check-in says, or else the night that counts.
  const facts = await loadDayFacts(db, userId, from, to)
  const steps = new Map((await listSteps(userId, from, to)).map(({ date, total }) => [date, total]))
  const days = spent
    .filter(({ date }) => date >= from)
    .map((day) => {
      const workouts = trained.filter((workout) => workout.date === day.date)
      const totals: TimeTotals = {
        date: day.date,
        screenSec: day.screenSec,
        unlocks: day.unlocks,
        screenWhole: whole(day.screen),
        codingSec: day.codingSec,
        focusSec: day.focusSec,
        workouts: workouts.length,
        workoutSec: sum(workouts.map(({ seconds }) => seconds)),
        sleepHours: facts.get(day.date)?.sleepHours ?? null,
        steps: steps.get(day.date) ?? null
      }
      return { ...day, totals, among: among(day) }
    })

  /** One number on the days with a workout and on the days without. */
  const sides = (value: (day: (typeof days)[number]) => number | null) => {
    const found = withAndWithout(days.map((day) => ({ is: day.totals.workouts > 0, value: value(day) })))
    return found && { trained: found.with, rest: found.without }
  }
  const hasAnything = ({ screenSec, codingSec, workouts, sleepHours, steps: walked }: TimeTotals): boolean => screenSec !== null || codingSec !== null || workouts > 0 || sleepHours !== null || walked !== null

  return {
    from,
    to,
    days: days.map(({ totals }) => totals).filter(hasAnything),
    usual: {
      screenSec: usualOf(known(earlier.map((day) => day.screenSec))),
      unlocks: usualOf(known(earlier.map((day) => day.unlocks))),
      codingSec: usualOf(known(earlier.map((day) => day.codingSec))),
      focusSec: usualOf(known(earlier.map((day) => day.focusSec)))
    },
    apps: appsOver(days),
    projects: namedOver(days.map(({ coding }) => coding?.projects ?? [])).slice(0, MOST_TIME_NAMES),
    languages: namedOver(days.map(({ coding }) => coding?.languages ?? [])),
    screenByHour: meanHours(days.flatMap(({ screen }) => (screen && whole(screen) ? [hoursOf(screen.sessions)] : []))),
    codingByHour: meanHours(days.flatMap(({ coding }) => (coding?.spans && whole(coding) ? [hoursOf(joined(coding.spans))] : []))),
    screenByWeekday: meanByWeekday(days.map((day) => ({ date: day.date, value: day.among.screenSec }))),
    codingByWeekday: meanByWeekday(days.map((day) => ({ date: day.date, value: day.among.codingSec }))),
    training: {
      screenSec: sides((day) => day.among.screenSec),
      codingSec: sides((day) => day.among.codingSec),
      focusSec: sides((day) => day.among.focusSec),
      sleepHours: sides((day) => day.totals.sleepHours)
    }
  }
}
