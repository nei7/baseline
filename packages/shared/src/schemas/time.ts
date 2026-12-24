/**
 * How a day was spent, read back: one day on the clock (sleep, workouts, the plan, coding, the
 * phone, steps), and many days as totals with what is usual for the person.
 *
 * Facts next to the person's own usual range. Nothing here is a score, has a target or earns points.
 */
import { z } from 'zod'
import { AFTER_WAKING_MIN, BEFORE_SLEEP_MIN, FOCUS_MIN, GLANCE_S } from '../domain/time-use'
import { IdSchema, LocalDateSchema, orNull } from './common'
import { StretchSchema } from './screen'

/** The most days of totals in one answer: a quarter of a year. */
export const MAX_TIME_DAYS = 92

/** The most apps and projects named in the totals of many days. */
export const MOST_TIME_NAMES = 30

const hours = <S extends z.ZodType>(value: S) => z.array(value).length(24)
const seconds = z.number().int().min(0)

export const NamedSecondsSchema = z.object({ name: z.string(), seconds }).meta({ id: 'NamedSeconds' })
export type NamedSeconds = z.infer<typeof NamedSecondsSchema>

// ---- one day ----------------------------------------------------------------------------------

export const TimeSleepSchema = z
  .object({
    from: z.number().int().describe('When sleep began, in seconds since the midnight of the day. Below zero: the evening before'),
    to: z.number().int().describe('When it ended'),
    hours: z.number().describe('Hours asleep')
  })
  .meta({ id: 'TimeSleep' })

export const TimeWorkoutSchema = z
  .object({
    id: IdSchema,
    name: z.string(),
    at: z.number().int().describe('When it began, in seconds since the midnight of its day'),
    seconds: seconds.describe('From its beginning to its end')
  })
  .meta({ id: 'TimeWorkout' })

export const TimePlanItemSchema = z
  .object({
    id: IdSchema,
    title: z.string(),
    event: z.boolean().describe('An event; false: a task'),
    at: z.number().int().min(0).describe('The hour it has in the plan, in seconds since midnight'),
    seconds: seconds.nullable().describe('How long it was planned to take. null: not said'),
    done: z.boolean()
  })
  .meta({ id: 'TimePlanItem' })

export const CodingSpanSchema = z.object({ at: z.number().int().min(0), seconds, project: z.string() }).meta({ id: 'CodingSpan' })

export const TimeCodingSchema = z
  .object({
    until: z.number().int().describe('How far into the day the reading goes, in seconds since midnight'),
    seconds: seconds.describe('The coding of the day, as WakaTime counts it'),
    hours: hours(seconds).nullable().describe('Seconds in each hour. null: the token cannot read the hours of a day'),
    spans: z.array(CodingSpanSchema).nullable().describe('When it was, project by project, in order. null: as above'),
    projects: z.array(NamedSecondsSchema).describe('Most first'),
    languages: z.array(NamedSecondsSchema),
    editors: z.array(NamedSecondsSchema),
    categories: z.array(NamedSecondsSchema)
  })
  .meta({ id: 'TimeCoding' })

export const TimeAppSchema = z.object({ id: z.string(), name: z.string(), seconds, hours: hours(seconds) }).meta({ id: 'TimeApp' })

export const TimeScreenSchema = z
  .object({
    until: z.number().int().describe('How far into the day the reading goes, in seconds since midnight'),
    seconds: seconds.describe('Seconds the phone was unlocked, the home screen included: a little more than the apps add up to'),
    unlocks: z.number().int().describe('How many times it was unlocked'),
    hours: hours(seconds),
    unlocksByHour: hours(z.number().int()),
    sessions: z.array(StretchSchema).describe('When it was unlocked, in order. What two phones did at once is one stretch here'),
    apps: z.array(TimeAppSchema).describe('Most used first'),
    phones: z.number().int().describe('How many phones this is from. Their times are added up')
  })
  .meta({ id: 'TimeScreen' })

export const TimeFocusSchema = z
  .object({
    seconds,
    blocks: z.array(StretchSchema).describe(`Stretches of coding of at least ${FOCUS_MIN} minutes in which the phone was not unlocked for longer than ${GLANCE_S} seconds`)
  })
  .meta({ id: 'TimeFocus' })

export const AroundSleepSchema = z
  .object({
    beforeSec: seconds.nullable().describe(`Seconds of the phone in the ${BEFORE_SLEEP_MIN} minutes before falling asleep. null: no reading of that time`),
    duringSec: seconds.nullable().describe('Seconds of the phone between falling asleep and waking up'),
    duringTimes: z.number().int().nullable().describe('How many times it was unlocked then'),
    afterSec: seconds.nullable().describe(`Seconds of the phone in the ${AFTER_WAKING_MIN} minutes after waking up`),
    putDownMin: z.number().int().nullable().describe('Minutes between putting the phone down for the last time and falling asleep. 0: it was in the hand'),
    pickedUpMin: z.number().int().nullable().describe('Minutes between waking up and unlocking the phone for the first time. null: not unlocked yet, or not known')
  })
  .meta({ id: 'AroundSleep' })

export const TimeDaySchema = z
  .object({
    date: LocalDateSchema,
    sleep: orNull(TimeSleepSchema).describe('The night that ended on this day and counts. null: none was measured'),
    workouts: z.array(TimeWorkoutSchema).describe('Finished workouts with at least one set done'),
    plan: z.array(TimePlanItemSchema).describe('Tasks and events of the day that have an hour'),
    coding: orNull(TimeCodingSchema).describe('null: the day was not read from WakaTime'),
    screen: orNull(TimeScreenSchema).describe('null: no phone was read that day'),
    steps: hours(z.number().int().nullable()).nullable().describe('Steps in each hour, each from one tracker. null: nothing counted them'),
    focus: orNull(TimeFocusSchema).describe('null: not known without both the phone and the hours of coding'),
    aroundSleep: orNull(AroundSleepSchema).describe('null: no night, or no phone')
  })
  .meta({ id: 'TimeDay' })
export type TimeDay = z.infer<typeof TimeDaySchema>

// ---- many days --------------------------------------------------------------------------------

export const TimeTotalsSchema = z
  .object({
    date: LocalDateSchema,
    screenSec: seconds.nullable().describe('null: no phone was read that day'),
    unlocks: z.number().int().nullable(),
    screenWhole: z.boolean().describe('The reading of the phone goes to the end of the day'),
    codingSec: seconds.nullable().describe('null: the day was not read from WakaTime'),
    focusSec: seconds.nullable().describe('null: not known without both the phone and the hours of coding'),
    workouts: z.number().int(),
    workoutSec: seconds.describe('From the beginning of each finished workout to its end'),
    sleepHours: z.number().nullable(),
    steps: z.number().int().nullable()
  })
  .meta({ id: 'TimeTotals' })
export type TimeTotals = z.infer<typeof TimeTotalsSchema>

export const TimeRangeSchema = z.object({ low: z.number(), high: z.number() }).meta({ id: 'TimeRange' })

/**
 * Between which values each number mostly lay on the USUAL_TIME_WINDOW_DAYS days before the last day
 * asked for. null: fewer than USUAL_TIME_MIN_DAYS days to go by. Only days read to their end count,
 * of the phone as of coding: a day that is still going would pass for a day with less. The same
 * holds for the means by hour and by weekday and for the days with and without a workout.
 */
export const TimeUsualSchema = z
  .object({ screenSec: orNull(TimeRangeSchema), unlocks: orNull(TimeRangeSchema), codingSec: orNull(TimeRangeSchema), focusSec: orNull(TimeRangeSchema) })
  .meta({ id: 'TimeUsual' })

export const TimeAppTotalSchema = z.object({ id: z.string(), name: z.string(), seconds, days: z.number().int().describe('On how many of the days it was in front') }).meta({ id: 'TimeAppTotal' })

export const TimeSideSchema = z.object({ days: z.number().int(), mean: z.number() }).meta({ id: 'TimeSide' })

/** One number on the days with a workout and on the days without. */
export const TimeSidesSchema = z.object({ trained: TimeSideSchema, rest: TimeSideSchema }).meta({ id: 'TimeSides' })

/**
 * Each number on the days with a workout and on the days without, when both have at least
 * SIDE_MIN_DAYS days. It says the two went together, never that one made the other.
 */
export const TimeTrainingSchema = z
  .object({ screenSec: orNull(TimeSidesSchema), codingSec: orNull(TimeSidesSchema), focusSec: orNull(TimeSidesSchema), sleepHours: orNull(TimeSidesSchema) })
  .meta({ id: 'TimeTraining' })

export const TimeReportSchema = z
  .object({
    from: LocalDateSchema,
    to: LocalDateSchema,
    days: z.array(TimeTotalsSchema).describe('Every day between the two that has anything, in order'),
    // No words on the two named below: described in place, a named schema is written out again instead of being pointed at.
    usual: TimeUsualSchema,
    apps: z.array(TimeAppTotalSchema).describe(`The apps most in front on these days, most first, at most ${MOST_TIME_NAMES}`),
    projects: z.array(NamedSecondsSchema).describe('The same for projects'),
    languages: z.array(NamedSecondsSchema),
    screenByHour: hours(z.number()).nullable().describe('The mean seconds of the phone in each hour of the day, over the days read to their end. null: no such day'),
    codingByHour: hours(z.number()).nullable().describe('The same for coding, over the days whose hours are known'),
    screenByWeekday: z.array(z.number().nullable()).length(7).describe('The mean seconds of the phone on each weekday, Monday first. null: no such day'),
    codingByWeekday: z.array(z.number().nullable()).length(7),
    training: TimeTrainingSchema
  })
  .meta({ id: 'TimeReport' })
export type TimeReport = z.infer<typeof TimeReportSchema>
