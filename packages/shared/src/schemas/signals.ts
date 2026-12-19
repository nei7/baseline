/** Steps and the pulse as devices send them, and as they are read back: one number for each piece of a day. */
import { z } from 'zod'
import { CALM_HRV_RANGE, HOURS, MOST_STEPS_AN_HOUR, PIECES, PIECE_MIN, PULSE_RANGE, WORKOUT_PIECE_SEC } from '../domain/signals'
import { InstantSchema, LocalDateSchema, orNull } from './common'
import { TrackerIdSchema, TrackerInputSchema } from './nights'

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
      .describe('When the pulse was above and its variability below the usual although the body was still, in minutes since midnight')
  })
  .meta({ id: 'HeartDay' })
export type HeartDay = z.infer<typeof HeartDaySchema>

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
    trackers: z.array(TrackerIdSchema).describe('Whose values these are, the main one first')
  })
  .meta({ id: 'WorkoutHeart' })
export type WorkoutHeart = z.infer<typeof WorkoutHeartSchema>
