/** Nights measured by a strap or a watch: one for each day the person woke up on. */
import { z } from 'zod'
import { MAX_NIGHT_MINUTES, NIGHT_RANGES } from '../domain/nights'
import { InstantSchema, LocalDateSchema } from './common'
import { ProgressSchema } from './progress'

const minutes = z.number().int().min(0).max(MAX_NIGHT_MINUTES)
const within = (range: { min: number; max: number }) => z.number().min(range.min).max(range.max).nullable()

const nightFields = {
  startedAt: InstantSchema,
  endedAt: InstantSchema,
  /** Time asleep, without the breaks: less than the time between the two moments above. */
  asleepMin: minutes,
  /** Stages are an estimate from pulse and movement. null when the device does not tell them apart. */
  deepMin: minutes.nullable(),
  remMin: minutes.nullable(),
  lightMin: minutes.nullable(),
  /** Beats a minute. */
  restingHr: within(NIGHT_RANGES.restingHr),
  /** Heart rate variability in sleep as RMSSD, in milliseconds. */
  hrvMs: within(NIGHT_RANGES.hrvMs),
  breathsPerMin: within(NIGHT_RANGES.breathsPerMin),
  /** The app the night comes from, as the phone names it: `wtf.openstrap.openstrap_edge`. */
  source: z.string().trim().min(1).max(200)
}

export const NightInputSchema = z
  .object(nightFields)
  .superRefine((night, context) => {
    const length = (Date.parse(night.endedAt) - Date.parse(night.startedAt)) / 60_000
    if (!(length > 0)) context.addIssue({ code: 'custom', path: ['endedAt'], message: 'A night ends after it starts' })
    else if (length > MAX_NIGHT_MINUTES) context.addIssue({ code: 'custom', path: ['endedAt'], message: 'A night is at most a day long' })
    else if (night.asleepMin > Math.ceil(length)) context.addIssue({ code: 'custom', path: ['asleepMin'], message: 'More sleep than the night is long' })
  })
  .meta({ id: 'NightInput' })
export type NightInput = z.infer<typeof NightInputSchema>

export const NightSchema = z.object({ date: LocalDateSchema, ...nightFields, updatedAt: InstantSchema }).meta({ id: 'Night' })
export type Night = z.infer<typeof NightSchema>

export const NightListSchema = z.object({ items: z.array(NightSchema) }).meta({ id: 'NightList' })

/** A night can keep a habit of sleeping long enough, and that is what the points are for. */
export const NightSavedSchema = z.object({ night: NightSchema, xpGained: z.number().int(), progress: ProgressSchema }).meta({ id: 'NightSaved' })
