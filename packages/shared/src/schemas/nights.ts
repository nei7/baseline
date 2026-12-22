/**
 * Nights measured by straps and watches, and the trackers they come from. What is described here in
 * words is the documentation of the API for whoever writes a program that sends nights.
 */
import { z } from 'zod'
import { MAX_STAGES, STAGES, STAGE_SEC } from '../domain/night-detail'
import { MAX_NIGHT_MINUTES, NIGHT_RANGES } from '../domain/nights'
import { PIECE_MIN, SIGNALS } from '../domain/signals'
import { InstantSchema, LocalDateSchema, orNull } from './common'

// ---- what measures them -----------------------------------------------------------------------

/**
 * A tracker is whatever measures nights, steps or the pulse: a strap the phone reads over Bluetooth,
 * the app of another one, which leaves them on the phone, the phone itself, a file with the nights
 * WHOOP measured, or a program that sends nights by itself with a key.
 */
export const TrackerIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/, 'Expected letters, digits, dots, dashes and underscores')
  .describe('Given by the client: `baseline.strap.` and the serial number for a strap the phone reads over Bluetooth, the package of an app whose nights it reads (`wtf.openstrap.openstrap_edge`), `baseline.phone.` and a random part for the steps a phone counts by itself, `whoop.export` for a copy of their data a person got from WHOOP, a UUID for anything else')

const trackerName = z.string().trim().min(1).max(120).describe('What the person calls it')

export const TrackerInputSchema = z.object({ id: TrackerIdSchema, name: trackerName }).meta({ id: 'TrackerInput' })
export type TrackerInput = z.infer<typeof TrackerInputSchema>

export const SignalSchema = z.enum(SIGNALS)

export const TrackerSchema = z
  .object({
    id: TrackerIdSchema,
    name: trackerName,
    hasKey: z.boolean().describe('Whether it has a key to send nights with'),
    nights: z.number().int().describe('How many nights it has here'),
    lastNight: LocalDateSchema.nullable(),
    syncedAt: InstantSchema.nullable().describe('When it was last heard of, also with nothing new. null: never'),
    main: z.boolean().describe('Its night counts on a day measured by several trackers. Always one of them'),
    measures: z.array(SignalSchema).describe('What it has measured here so far'),
    mainFor: z.array(SignalSchema).describe('What it is the main one for, among those that measure it. `main` says the same about sleep'),
    joinedTo: TrackerIdSchema.nullable().describe('The tracker it is shown as one with: their nights share a line on the chart and a usual range. That one is never joined to another. null: it stands by itself')
  })
  .meta({ id: 'Tracker' })
export type Tracker = z.infer<typeof TrackerSchema>

/** Which tracker counts, and for what. */
export const TrackerChoiceSchema = z
  .object({ id: TrackerIdSchema, signal: SignalSchema.default('sleep').describe('What it is to be the main one for. Left out, it is sleep') })
  .meta({ id: 'TrackerChoice' })

/** What a tracker is joined to. Joined to one that is joined already, it goes to the same place. */
export const TrackerJoinSchema = z
  .object({ to: TrackerIdSchema.nullable().describe('The tracker to join it to. null takes it apart again') })
  .meta({ id: 'TrackerJoin' })
export type TrackerJoin = z.infer<typeof TrackerJoinSchema>

export const TrackerListSchema = z.object({ items: z.array(TrackerSchema) }).meta({ id: 'TrackerList' })

/** The answer to adding a tracker: the only time its key can be read. */
export const TrackerKeySchema = z
  .object({ tracker: TrackerSchema, key: z.string().describe('Sent as `Authorization: Bearer <key>`. Shown only now') })
  .meta({ id: 'TrackerKey' })
export type TrackerKey = z.infer<typeof TrackerKeySchema>

// ---- nights -----------------------------------------------------------------------------------

/** The most nights in one request: those of a year. */
export const MAX_NIGHTS_AT_ONCE = 366

const minutes = z.number().int().min(0).max(MAX_NIGHT_MINUTES)
const within = (range: { min: number, max: number }) => z.number().min(range.min).max(range.max)

const moments = {
  startedAt: InstantSchema.describe('When the person fell asleep'),
  endedAt: InstantSchema.describe('When they woke up'),
  asleepMin: minutes.describe('Minutes asleep, without the breaks')
}

/** null for what the tracker does not measure. Stages are an estimate from pulse and movement. */
const details = {
  deepMin: minutes.nullable().describe('Minutes of deep sleep'),
  remMin: minutes.nullable().describe('Minutes of REM sleep'),
  lightMin: minutes.nullable().describe('Minutes of light sleep'),
  restingHr: within(NIGHT_RANGES.restingHr).nullable().describe('Resting heart rate, beats a minute'),
  hrvMs: within(NIGHT_RANGES.hrvMs).nullable().describe('Heart rate variability in sleep, RMSSD in milliseconds'),
  breathsPerMin: within(NIGHT_RANGES.breathsPerMin).nullable().describe('Breaths a minute')
}

/**
 * When in the night each stage was. Only a tracker that knows it sends one, and the list of nights
 * leaves it out: a year of them at once would be a lot to carry for the chart of one night.
 */
const timeline = z
  .string()
  .min(1)
  .max(MAX_STAGES)
  .regex(new RegExp(`^[${Object.values(STAGES).join('').replace('-', '\\-')}]*$`), 'Expected the letters of stages and nothing else')
  .nullable()
const TIMELINE = `The night in stretches of ${STAGE_SEC} seconds counted from \`startedAt\`, one letter for each: \`${STAGES.awake}\` awake, \`${STAGES.light}\` light sleep, \`${STAGES.deep}\` deep sleep, \`${STAGES.rem}\` REM, \`${STAGES.asleep}\` asleep with the stage not told apart, \`${STAGES.missing}\` nothing recorded`

const DAY_MS = 86_400_000

export const NightInputSchema = z
  .object({
    date: LocalDateSchema.describe('The day the person woke up on, by their own clock'),
    ...moments,
    deepMin: details.deepMin.default(null),
    remMin: details.remMin.default(null),
    lightMin: details.lightMin.default(null),
    restingHr: details.restingHr.default(null),
    hrvMs: details.hrvMs.default(null),
    breathsPerMin: details.breathsPerMin.default(null),
    stages: timeline.default(null).describe(`${TIMELINE}. Never longer than the night. Left out, the night has none, also when one was sent before`)
  })
  .superRefine((night, context) => {
    const fail = (path: keyof typeof night, message: string) => context.addIssue({ code: 'custom', path: [path], message })
    const end = Date.parse(night.endedAt)
    const length = (end - Date.parse(night.startedAt)) / 60_000
    if (!(length > 0)) fail('endedAt', 'A night ends after it starts')
    else if (length > MAX_NIGHT_MINUTES) fail('endedAt', 'A night is at most a day long')
    else if (night.asleepMin > Math.ceil(length)) fail('asleepMin', 'More sleep than the night is long')
    // Clocks around the world are up to a day apart from UTC, and the day of a person may begin at three in the morning.
    else if (Math.abs(Date.parse(new Date(end).toISOString().slice(0, 10)) - Date.parse(night.date)) > DAY_MS) fail('date', 'Not the day the night ended on')
    // The last letter may reach past the end of the night, as long as it begins before it.
    else if (night.stages !== null && (night.stages.length - 1) * STAGE_SEC >= length * 60) fail('stages', 'Longer than the night')
  })
  .meta({ id: 'NightInput' })
export type NightInput = z.output<typeof NightInputSchema>

export const NightsInputSchema = z
  .object({
    tracker: orNull(TrackerInputSchema).default(null).describe('Which tracker measured them. Left out with a key, because a key belongs to one tracker'),
    complete: z
      .object({ from: LocalDateSchema, to: LocalDateSchema })
      .nullable()
      .default(null)
      .describe('Days for which the list is complete: a night of this tracker from these days that is not on it is removed. Left out, nothing is'),
    nights: z.array(NightInputSchema).max(MAX_NIGHTS_AT_ONCE)
  })
  .superRefine(({ complete, nights }, context) => {
    const fail = (path: (string | number)[], message: string) => context.addIssue({ code: 'custom', path, message })
    if (complete && complete.from > complete.to) fail(['complete', 'to'], 'Earlier than `from`')
    const days = new Set<string>()
    nights.forEach(({ date }, index) => {
      if (days.has(date)) fail(['nights', index, 'date'], 'A second night on one day')
      if (complete && (date < complete.from || date > complete.to)) fail(['nights', index, 'date'], 'Not one of the days the list is complete for')
      days.add(date)
    })
  })
  .meta({ id: 'NightsInput' })
export type NightsInput = z.output<typeof NightsInputSchema>

/** What became of the nights that were sent. Sent again, the same ones change nothing. */
export const NightsSavedSchema = z
  .object({ saved: z.number().int().describe('Nights that were new or different'), removed: z.number().int().describe('Nights that were taken away') })
  .meta({ id: 'NightsSaved' })
export type NightsSaved = z.infer<typeof NightsSavedSchema>

export const NightSchema = z
  .object({ date: LocalDateSchema, tracker: TrackerIdSchema.describe('Which tracker measured it'), ...moments, ...details, updatedAt: InstantSchema })
  .meta({ id: 'Night' })
export type Night = z.infer<typeof NightSchema>

export const NightListSchema = z.object({ items: z.array(NightSchema) }).meta({ id: 'NightList' })

// ---- one night --------------------------------------------------------------------------------

/** The pulse through a night. Each piece is from one tracker, and so is what is known of its variability. */
export const NightHeartSchema = z
  .object({
    startedAt: InstantSchema.describe('The moment the first value begins at: that of the piece of the day the person fell asleep in'),
    everyMin: z.number().int().describe(`How long a piece is, in minutes: ${PIECE_MIN}`),
    beats: z.array(z.number().int().nullable()).describe('The mean pulse of each piece up to waking up, beats a minute. null: not measured'),
    hrv: z.array(z.number().int().nullable()).describe('RMSSD in milliseconds where the body was still, from the tracker whose pulse counts in that piece. As many as `beats`')
  })
  .meta({ id: 'NightHeart' })
export type NightHeart = z.infer<typeof NightHeartSchema>

export const NightDetailSchema = z
  .object({
    night: NightSchema,
    stages: timeline.describe(`${TIMELINE}. null: the tracker sent none`),
    heart: orNull(NightHeartSchema).describe('null: nothing measured the pulse in that time')
  })
  .meta({ id: 'NightDetail' })
export type NightDetail = z.infer<typeof NightDetailSchema>
