/** Steps and the pulse as devices send them, and as they are read back: one number for each piece of a day. */
import { z } from 'zod'
import { BEFORE_DAYS, BEFORE_MIN_DAYS, HIGHEST_FROM, LOAD_MISSING, RECENT_DAYS, RECENT_MIN_DAYS, STRAIN_MOST, WHOLE_DAY_MIN } from '../domain/load'
import { STRESS_MOST } from '../domain/scores'
import { CALM_HRV_RANGE, HOURS, MOST_STEPS_AN_HOUR, PIECES, PIECE_MIN, PULSE_RANGE, WORKOUT_PIECE_SEC } from '../domain/signals'
import { SexSchema } from './account'
import { InstantSchema, LocalDateSchema, orNull } from './common'
import { TrackerIdSchema, TrackerInputSchema } from './nights'
import { StrainBandSchema, StressDaySchema } from './scores'

/** The most days in one request. A phone sees no more than 30 back. */
export const MAX_SIGNAL_DAYS = 31

const pulse = z.number().int().min(PULSE_RANGE.min).max(PULSE_RANGE.max).nullable()
const hours = (value: z.ZodType<number | null>) => z.array(value).length(HOURS)
const pieces = (value: z.ZodType<number | null>) => z.array(value).length(PIECES)

const daysOf = <S extends z.ZodType<{ date: string }>>(day: S) =>
  z
    .array(day)
    .max(MAX_SIGNAL_DAYS)
    .refine((days) => new Set(days.map(({ date }) => date)).size === days.length, 'The same day twice')

// ---- steps ------------------------------------------------------------------------------------

export const StepDayInputSchema = z
  .object({
    date: LocalDateSchema.describe('A day by the calendar of the person, from midnight'),
    steps: hours(z.number().int().min(0).max(MOST_STEPS_AN_HOUR).nullable()).describe('Steps in each hour on the clock of the person. null: not measured. An hour that came twice, when the clocks went back, is one'),
    wornMin: hours(z.number().int().min(0).max(60).nullable()).describe('Minutes the device was on the body in each hour. null: it cannot tell')
  })
  .meta({ id: 'StepDayInput' })
export type StepDayInput = z.infer<typeof StepDayInputSchema>

export const StepsInputSchema = z.object({ tracker: TrackerInputSchema, days: daysOf(StepDayInputSchema) }).meta({ id: 'StepsInput' })
export type StepsInput = z.infer<typeof StepsInputSchema>

export const SignalsSavedSchema = z.object({ saved: z.number().int().describe('Days that were new or different') }).meta({ id: 'SignalsSaved' })
export type SignalsSaved = z.infer<typeof SignalsSavedSchema>

export const StepDaySchema = z
  .object({
    date: LocalDateSchema,
    total: z.number().int().describe('The steps of the day, each hour from one tracker. Never a sum of what several counted'),
    steps: hours(z.number().int().nullable()),
    trackers: z.array(TrackerIdSchema.nullable()).length(HOURS).describe('Which tracker counted each hour'),
    sources: z.array(z.object({ tracker: TrackerIdSchema, total: z.number().int() }).meta({ id: 'StepSource' })).describe('What each tracker counted by itself, the main one first')
  })
  .meta({ id: 'StepDay' })
export type StepDay = z.infer<typeof StepDaySchema>

export const StepListSchema = z.object({ items: z.array(StepDaySchema) }).meta({ id: 'StepList' })

// ---- the pulse of a day -----------------------------------------------------------------------

export const HeartDayInputSchema = z
  .object({
    date: LocalDateSchema.describe('A day by the calendar of the person, from midnight'),
    beats: pieces(pulse).describe(`The mean pulse in every ${PIECE_MIN} minutes, beats a minute. null: not measured`),
    stillBeats: pieces(pulse).describe('The same, only where the body was still the whole time. null also when the device cannot tell'),
    hrv: pieces(z.number().int().min(CALM_HRV_RANGE.min).max(CALM_HRV_RANGE.max).nullable()).describe('RMSSD in milliseconds where the body was still')
  })
  .meta({ id: 'HeartDayInput' })
export type HeartDayInput = z.infer<typeof HeartDayInputSchema>

export const HeartInputSchema = z.object({ tracker: TrackerInputSchema, days: daysOf(HeartDayInputSchema) }).meta({ id: 'HeartInput' })
export type HeartInput = z.infer<typeof HeartInputSchema>

export const PulseRangeSchema = z.object({ low: z.number(), high: z.number() }).meta({ id: 'PulseRange' })

export const HeartDaySchema = z
  .object({
    date: LocalDateSchema,
    beats: pieces(z.number().int().nullable()),
    trackers: z.array(TrackerIdSchema.nullable()).length(PIECES).describe('Which tracker measured each piece'),
    average: z.number().int().nullable(),
    highest: z.number().int().nullable(),
    usual: orNull(PulseRangeSchema).describe('Between which values the pulse of this person mostly is when they are awake and still. null: not known yet'),
    usualDays: z.number().int().describe('From how many days of the last four weeks that is known'),
    aroused: z
      .array(z.object({ fromMin: z.number().int(), toMin: z.number().int() }).meta({ id: 'ArousedStretch' }))
      .describe('When the pulse was above and its variability below the usual although the body was still, in minutes since midnight'),
    levels: pieces(z.number().min(0).max(STRESS_MOST).nullable()).describe(
      `How stirred up the body was in each piece spent awake and still, from 0 to ${STRESS_MOST}: 1 is usual for the person, 2 is the edge of their usual range, with the pulse and its variability taken together. null: moving, asleep, not measured, or nothing is usual yet`
    ),
    stress: orNull(StressDaySchema).describe('The day from those levels. null: too few pieces have one')
  })
  .meta({ id: 'HeartDay' })
export type HeartDay = z.infer<typeof HeartDaySchema>

// ---- the load ---------------------------------------------------------------------------------

export const ZoneMinutesSchema = z
  .object({
    light: z.number().describe('Minutes at 30 to 39 per cent of the way from the resting pulse to the highest one'),
    moderate: z.number().describe('At 40 to 59 per cent'),
    vigorous: z.number().describe('At 60 to 89 per cent'),
    nearMax: z.number().describe('From 90 per cent')
  })
  .meta({ id: 'ZoneMinutes' })

export const LoadDaySchema = z
  .object({
    date: LocalDateSchema,
    load: z.number().nullable().describe('It grows with time and with how near the pulse was to the highest one, has no unit and no upper end. null: what it is worked out from was not known on that day'),
    strain: z.number().min(0).max(STRAIN_MOST).nullable().describe(`The same load on a scale from 0 to ${STRAIN_MOST} that rises ever more slowly: what the screen shows. null when the load is`),
    strainBand: StrainBandSchema.nullable().describe('The word for it. null when the load is'),
    zoneMin: orNull(ZoneMinutesSchema).describe('null when the load is'),
    measuredMin: z.number().describe('Minutes with a pulse outside the night'),
    whole: z.boolean().describe(`Whether that is at least ${WHOLE_DAY_MIN / 60} hours. A day measured for less has its number as it is, never scaled up, and is no part of what is usual`)
  })
  .meta({ id: 'LoadDay' })
export type LoadDay = z.infer<typeof LoadDaySchema>

export const LoadBasisSchema = z
  .object({
    resting: z.number().describe('The resting pulse: the median of the nights of the last four weeks'),
    highest: z.number().int(),
    highestFrom: z.enum(HIGHEST_FROM).describe('own: the person gave it in their profile. age: worked out from their age'),
    sex: SexSchema.nullable().describe('null: not known, and a minute weighs what it does for men')
  })
  .meta({ id: 'LoadBasis' })

export const LoadRangeSchema = z.object({ low: z.number(), high: z.number() }).meta({ id: 'LoadRange' })

export const LoadMeanSchema = z
  .object({
    load: z.number().describe('The mean load of whole days. A mean and not a sum: a day that was not measured makes it no lower'),
    strain: z.number().describe('The mean of what those days were on the scale of 0 to 21'),
    days: z.number().int().describe('Of how many whole days')
  })
  .meta({ id: 'LoadMean' })

export const LoadReportSchema = z
  .object({
    items: z.array(LoadDaySchema).describe('The days with a pulse, in order of day'),
    basis: orNull(LoadBasisSchema).describe('From which resting and highest pulse the last of the days asked for is worked out. An earlier day is worked out from its own. null: something is missing'),
    missing: z.array(z.enum(LOAD_MISSING)).describe('What that is. resting: three nights with a pulse in the last four weeks. highest: a date of birth or the highest pulse of the person, in their profile'),
    usual: orNull(LoadRangeSchema).describe('Between which values the load of this person mostly was on the whole days of the four weeks before the last day, by the trackers that measured most of that day. null: not known yet'),
    usualStrain: orNull(LoadRangeSchema).describe('The same range on the scale of 0 to 21'),
    usualDays: z.number().int().describe('From how many days that is known'),
    recent: orNull(LoadMeanSchema).describe(`The whole days among the ${RECENT_DAYS} that end on the last day, by the same trackers. null: fewer than ${RECENT_MIN_DAYS} of them`),
    before: orNull(LoadMeanSchema).describe(`The whole days among the ${BEFORE_DAYS} before those, to stand next to it and not to be divided by. null: fewer than ${BEFORE_MIN_DAYS} of them`)
  })
  .meta({ id: 'LoadReport' })
export type LoadReport = z.infer<typeof LoadReportSchema>

// ---- the pulse of a workout -------------------------------------------------------------------

const MAX_WORKOUT_PIECES = (24 * 3600) / WORKOUT_PIECE_SEC

export const WorkoutHeartInputSchema = z
  .object({
    tracker: TrackerInputSchema,
    startedAt: InstantSchema.describe('The moment the first value begins at'),
    beats: z.array(pulse).min(1).max(MAX_WORKOUT_PIECES).describe(`The mean pulse in every ${WORKOUT_PIECE_SEC} seconds. null: not measured`)
  })
  .meta({ id: 'WorkoutHeartInput' })
export type WorkoutHeartInput = z.infer<typeof WorkoutHeartInputSchema>

export const WorkoutHeartSchema = z
  .object({
    /** From the beginning of the workout, one value for every few seconds. Empty when nothing measured it. */
    beats: z.array(z.number().int().nullable()),
    everySec: z.number().int(),
    average: z.number().int().nullable(),
    highest: z.number().int().nullable(),
    trackers: z.array(TrackerIdSchema).describe('Whose values these are, the main one first'),
    load: z.number().nullable().describe('The load of the workout, from these values. null: there are none, or what it is worked out from is not known'),
    strain: z.number().min(0).max(STRAIN_MOST).nullable().describe(`The same load on the scale from 0 to ${STRAIN_MOST}. null when the load is`),
    strainBand: StrainBandSchema.nullable().describe('null when the load is'),
    zoneMin: orNull(ZoneMinutesSchema).describe('null when the load is')
  })
  .meta({ id: 'WorkoutHeart' })
export type WorkoutHeart = z.infer<typeof WorkoutHeartSchema>
