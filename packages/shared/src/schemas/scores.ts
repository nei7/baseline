/** The scores of days, as the server answers them. No device sends them and nothing of them is kept. */
import { z } from 'zod'
import { STRAIN_BANDS, STRAIN_MOST, WHOLE_DAY_MIN } from '../domain/load'
import { USUAL_MIN_NIGHTS, USUAL_WINDOW_DAYS } from '../domain/nights'
import { RECOVERY_MISSING, LEVEL_BANDS, STRESS_MIN_PIECES, STRESS_MOST } from '../domain/scores'
import { PIECE_MIN } from '../domain/signals'
import { LocalDateSchema, orNull } from './common'
import { TrackerIdSchema } from './nights'

/** Neither is a named type: the generator of the phone's types takes only objects and unions by name. */
export const LevelBandSchema = z.enum(LEVEL_BANDS)
export const StrainBandSchema = z.enum(STRAIN_BANDS)

const part = z.number().int().min(0).max(100)
/** Used as it is, without a description of its own: a named schema that is described again is written out in place. */
export const ScoreRangeSchema = z
  .object({ low: z.number(), high: z.number() })
  .describe('Between which values eight in ten of the nights before lay')
  .meta({ id: 'ScoreRange' })

/** What the hours of a night are measured against: the person's own aim, or the default of the app. */
export const NEED_FROM = ['aim', 'default'] as const

export const SleepScoreSchema = z
  .object({
    score: part.describe('The score of the night, the app\'s own: mostly how long sleep was next to what the person needs. Not the Sleep Performance of WHOOP'),
    band: LevelBandSchema,
    hours: part.describe('How much of the sleep needed the night had, in per cent, 100 at the most'),
    regular: part.nullable().describe('How alike the night lay on the clock to those of the week before. null: fewer than three of them'),
    steady: part.describe('How much of the time between falling asleep and waking up was sleep, on a scale of its own'),
    asleepMin: z.number().int(),
    needMin: z.number().int().describe('The sleep the hours are measured against'),
    needFrom: z.enum(NEED_FROM).describe('aim: the hours of sleep the person set for themselves. default: they set none, and it is eight hours'),
    tracker: TrackerIdSchema.describe('What measured the night')
  })
  .meta({ id: 'SleepScore' })
export type SleepScore = z.infer<typeof SleepScoreSchema>

export const RecoverySchema = z
  .object({
    score: part.describe('Where the night stands among the nights of the same person in the four weeks before, on the same trackers. 50: like their usual night. The app\'s own, not the Recovery of WHOOP'),
    band: LevelBandSchema,
    hrv: part.describe('The part of the variability of the heart: the share of their nights it would lie above'),
    resting: part.describe('The part of the resting pulse: the share of their nights it would lie below'),
    sleep: part.describe('The score of the sleep of that night'),
    hrvMs: z.number().describe('RMSSD of the night, in milliseconds'),
    restingHr: z.number().describe('The resting pulse of the night'),
    usualHrv: ScoreRangeSchema,
    usualResting: ScoreRangeSchema,
    nights: z.number().int().describe('From how many nights')
  })
  .meta({ id: 'Recovery' })
export type Recovery = z.infer<typeof RecoverySchema>

export const StrainSchema = z
  .object({
    value: z.number().min(0).max(STRAIN_MOST).describe(`The load of the day on a scale from 0 to ${STRAIN_MOST} that rises ever more slowly. The app's own, not the Strain of WHOOP`),
    band: StrainBandSchema,
    whole: z.boolean().describe(`Whether the pulse of the day was measured for at least ${WHOLE_DAY_MIN / 60} hours outside the night. A day measured for less has its number as it is`)
  })
  .meta({ id: 'Strain' })
export type Strain = z.infer<typeof StrainSchema>

export const StressDaySchema = z
  .object({
    average: z.number().min(0).max(STRESS_MOST).describe(`The mean level of the pieces of the day spent awake and still, from 0 to ${STRESS_MOST}. 1: usual for the person. It is the body, not the mind: coffee, heat and joy raise it too`),
    band: LevelBandSchema,
    lowMin: z.number().int().describe('Minutes at a level below 1'),
    midMin: z.number().int().describe('From 1 to below 2'),
    highMin: z.number().int().describe('From 2: the pulse and its variability, taken together, at the edge of what is usual or beyond it'),
    measuredMin: z.number().int().describe(`Minutes that have a level, at least ${STRESS_MIN_PIECES * PIECE_MIN}. The rest of the day is not known, and not calm`)
  })
  .meta({ id: 'StressDay' })
export type StressDay = z.infer<typeof StressDaySchema>

export const ScoreDaySchema = z
  .object({
    date: LocalDateSchema.describe('The day. Its night is the one the person woke up from on it'),
    sleep: orNull(SleepScoreSchema).describe('null: no night was measured'),
    recovery: orNull(RecoverySchema).describe('null: no night, or something is missing'),
    recoveryMissing: z
      .array(z.enum(RECOVERY_MISSING))
      .describe(`Why a measured night has no recovery. hrv, resting: the night has no such number. nights: fewer than ${USUAL_MIN_NIGHTS} of the nights of the ${USUAL_WINDOW_DAYS} days before have both`),
    recoveryNights: z.number().int().describe('How many of those nights have both'),
    strain: orNull(StrainSchema).describe('null: no pulse that day, or what the load is worked out from is not known'),
    stress: orNull(StressDaySchema).describe('null: too little of the day was spent still with a tracker that can tell, or nothing is usual yet')
  })
  .meta({ id: 'ScoreDay' })
export type ScoreDay = z.infer<typeof ScoreDaySchema>

export const ScoreReportSchema = z.object({ items: z.array(ScoreDaySchema).describe('The days that have any score, in order of day') }).meta({ id: 'ScoreReport' })
export type ScoreReport = z.infer<typeof ScoreReportSchema>
