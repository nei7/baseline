/** Habits, their daily logs, the daily check-in, and the "today" view that brings them together. */
import { z } from 'zod'
import { JOURNAL_KINDS } from '../content/journal-templates'
import { MAX_RULE_CONDITIONS, MAX_RULE_ONLY, ruleProblem } from '../domain/habit-rules'
import { AREAS } from '../domain/xp'
import { IdSchema, InstantSchema, LocalDateSchema, orNull } from './common'
import { TimeOfDaySchema } from './planner'
import { ProgressSchema } from './progress'

/**
 * boolean   done or not ("meditate")
 * quantity  an amount to reach ("2 l of water")
 * duration  minutes to reach ("20 min walk")
 * limit     an amount not to exceed ("at most 2 coffees")
 */
export const HABIT_KINDS = ['boolean', 'quantity', 'duration', 'limit'] as const
export const HabitKindSchema = z.enum(HABIT_KINDS)
export type HabitKind = z.infer<typeof HabitKindSchema>

/**
 * When a habit is expected.
 * daily         every day
 * weekdays      on the listed ISO weekdays (1 = Monday ... 7 = Sunday)
 * timesPerWeek  any `times` days of the week, whichever suit
 */
export const HabitScheduleSchema = z
  .discriminatedUnion('type', [
    z.object({ type: z.literal('daily') }),
    z.object({
      type: z.literal('weekdays'),
      days: z
        .array(z.number().int().min(1).max(7))
        .min(1)
        .max(7)
        .refine((days) => new Set(days).size === days.length, 'A weekday can be listed once')
    }),
    z.object({ type: z.literal('timesPerWeek'), times: z.number().int().min(1).max(7) })
  ])
  .meta({ id: 'HabitSchedule' })
export type HabitSchedule = z.infer<typeof HabitScheduleSchema>

/**
 * A habit that something recorded elsewhere in the app keeps, so nothing is ticked twice.
 * workout  a workout finished that day, with at least one set done
 * sleep    the check-in of the day reports at least `hours` of sleep, or, when it says nothing of
 *          sleep, the night a strap measured was that long
 * journal  a journal entry was written that day: of the given kind, or of any kind
 * What the person logs by hand for a day always has the last word.
 */
export const HabitAutoSchema = z
  .discriminatedUnion('type', [
    z.object({ type: z.literal('workout') }),
    z.object({ type: z.literal('sleep'), hours: z.number().min(1).max(14) }),
    z.object({ type: z.literal('journal'), kind: z.enum(JOURNAL_KINDS).nullable() })
  ])
  .meta({ id: 'HabitAuto' })
export type HabitAuto = z.infer<typeof HabitAutoSchema>

/**
 * One thing a rule counts, and how much of it there has to be. The sources, and what each allows,
 * are in HABIT_SOURCES. `of` and `near` are plain words here and are checked when a habit is
 * saved: a source added later must not be a value an older app cannot read.
 */
export const HabitConditionSchema = z
  .object({
    of: z.string().min(1).max(40).describe('What is counted: one of HABIT_SOURCES, such as screen_minutes, coding_minutes, workouts, steps'),
    from: z.number().int().min(0).max(23).optional().describe('Only what lies between two hours of the day counts: from this hour. With `to`. A beginning later than the end goes over midnight and belongs to the day it ends in'),
    to: z.number().int().min(1).max(24).optional().describe('To this hour; 24 is the end of the day'),
    only: z.array(z.string().trim().min(1).max(200)).min(1).max(MAX_RULE_ONLY).optional().describe('Only these count: ids of apps, names of projects, or kinds of journal entries, by the source'),
    near: z.string().min(1).max(20).optional().describe('Next to sleep instead of between hours: bedtime (the minutes before falling asleep) or waking (the minutes after waking up). With `within`'),
    within: z.number().int().min(1).max(1440).optional().describe('How many minutes next to sleep'),
    least: z.number().min(0).max(1_000_000).optional().describe('At least this much, in the unit of the source. Only in a yes/no habit; a habit with an amount has its target'),
    most: z.number().min(0).max(1_000_000).optional().describe('At most this much. Said only once the day, or the hours asked about, are over')
  })
  .meta({ id: 'HabitCondition' })
export type HabitCondition = z.infer<typeof HabitConditionSchema>

/**
 * What keeps a habit by itself: every condition has to hold. `weekly`: the conditions are about
 * the sum from Monday to Sunday, and the habit is kept once, on the day the sum got there.
 */
export const HabitRuleSchema = z
  .object({ weekly: z.boolean(), all: z.array(HabitConditionSchema).min(1).max(MAX_RULE_CONDITIONS) })
  .meta({ id: 'HabitRule' })
export type HabitRule = z.infer<typeof HabitRuleSchema>

const habitFields = {
  name: z.string().trim().min(1).max(80),
  kind: HabitKindSchema,
  area: z.enum(AREAS),
  /** What the amount is counted in: "l", "min", "kroków". null for a boolean habit. */
  unit: z.string().trim().min(1).max(20).nullable(),
  /** quantity and duration: at least this much; limit: at most this much; boolean: null. */
  target: z.number().min(0).max(1_000_000).nullable(),
  /** A smaller amount that still counts on a hard day. Only for quantity and duration. */
  minimalTarget: z.number().min(0).max(1_000_000).nullable(),
  /** The implementation intention: after what, and where. "Po porannej kawie, w kuchni." */
  cue: z.string().trim().min(1).max(160).nullable(),
  /** The two-minute version, in the person's own words. */
  minimalLabel: z.string().trim().min(1).max(120).nullable(),
  schedule: HabitScheduleSchema,
  /** The library entry this habit was made from, if any. */
  templateId: z.string().max(60).nullable()
}

export const HabitSchema = z
  .object({
    id: IdSchema,
    ...habitFields,
    /**
     * The rule as an app from before rules reads it: set only for a yes/no habit kept by a workout,
     * by hours of sleep or by a journal entry, the three things that existed then. null otherwise.
     */
    auto: orNull(HabitAutoSchema),
    /** What keeps the habit by itself; null for a habit that is only ticked by hand. */
    rule: orNull(HabitRuleSchema),
    /** The hour to be reminded at; null for a habit that only waits on the list of the day. */
    time: TimeOfDaySchema.nullable(),
    startDate: LocalDateSchema,
    position: z.number().int(),
    archivedAt: InstantSchema.nullable(),
    createdAt: InstantSchema
  })
  .meta({ id: 'Habit' })
export type Habit = z.infer<typeof HabitSchema>

/** Why a habit with these numbers makes no sense, or null when it does. */
export function habitTargetProblem(habit: { kind: HabitKind, unit: string | null, target: number | null, minimalTarget: number | null }): { path: string, message: string } | null {
  if (habit.kind === 'boolean') {
    if (habit.target !== null) return { path: 'target', message: 'A yes/no habit has no target' }
    if (habit.minimalTarget !== null) return { path: 'minimalTarget', message: 'A yes/no habit has no minimal target' }
    return null
  }
  if (habit.target === null) return { path: 'target', message: 'This kind of habit needs a target' }
  if (habit.kind === 'limit') {
    return habit.minimalTarget === null ? null : { path: 'minimalTarget', message: 'A limit has no minimal target' }
  }
  if (habit.target <= 0) return { path: 'target', message: 'The target must be more than zero' }
  if (habit.minimalTarget !== null && (habit.minimalTarget <= 0 || habit.minimalTarget >= habit.target)) {
    return { path: 'minimalTarget', message: 'The minimal target must be more than zero and less than the target' }
  }
  return null
}

export const HabitInputSchema = z
  .object({
    ...habitFields,
    /** How an app from before rules says what keeps the habit. Read only when `rule` is left out. */
    auto: orNull(HabitAutoSchema).default(null),
    /**
     * What keeps the habit by itself, or null for one ticked by hand. Left out, by an app from
     * before rules, the rule stays as it was unless `auto` says something else than it did.
     */
    rule: orNull(HabitRuleSchema).optional(),
    time: TimeOfDaySchema.nullable().default(null),
    archived: z.boolean().default(false),
    position: z.number().int().min(0).max(10_000).optional(),
    /**
     * The person's today. A new habit starts on this day, and a changed schedule or target applies
     * from this day on, so days already lived are never graded by rules that came later.
     */
    effectiveFrom: LocalDateSchema
  })
  .superRefine((habit, context) => {
    const problem = habitTargetProblem(habit)
    if (problem) context.addIssue({ code: 'custom', path: [problem.path], message: problem.message })
    if (habit.auto !== null && habit.kind !== 'boolean') context.addIssue({ code: 'custom', path: ['auto'], message: 'Only a yes/no habit can be kept automatically' })
    const wrong = ruleProblem(habit)
    if (wrong) context.addIssue({ code: 'custom', path: wrong.path.split('.'), message: wrong.message })
  })
  .meta({ id: 'HabitInput' })
export type HabitInput = z.input<typeof HabitInputSchema>

export const HabitListSchema = z.object({ items: z.array(HabitSchema) }).meta({ id: 'HabitList' })

/**
 * done     the target was met
 * minimal  the smaller version was done; counts the same for consistency
 * partial  something was logged, below the minimal target
 * missed   a limit was exceeded
 * skipped  a planned day off; neither kept nor missed
 */
export const HABIT_LOG_STATUSES = ['done', 'minimal', 'partial', 'missed', 'skipped'] as const
export const HabitLogStatusSchema = z.enum(HABIT_LOG_STATUSES)
export type HabitLogStatus = z.infer<typeof HabitLogStatusSchema>

export const HabitLogSchema = z
  .object({
    habitId: IdSchema,
    date: LocalDateSchema,
    status: HabitLogStatusSchema,
    value: z.number().nullable(),
    /** true: nothing was logged by hand; the day is as the rule of the habit counted it. */
    auto: z.boolean(),
    updatedAt: InstantSchema
  })
  .meta({ id: 'HabitLog' })
export type HabitLog = z.infer<typeof HabitLogSchema>

/**
 * What the person did. For a yes/no habit send `status`; for the others send the amount as
 * `value` and the server works out the status. `status: "skipped"` marks a planned day off for
 * any kind. `status: "done"` or `"minimal"` without a value fills in the target for you.
 */
export const HabitLogInputSchema = z
  .object({
    status: z.enum(['done', 'minimal', 'skipped']).optional(),
    value: z.number().min(0).max(1_000_000).nullable().optional()
  })
  .refine((log) => log.status !== undefined || (log.value !== undefined && log.value !== null), 'Send a status or a value')
  .meta({ id: 'HabitLogInput' })
export type HabitLogInput = z.infer<typeof HabitLogInputSchema>

export const HabitStatsSchema = z
  .object({
    /** Kept days out of expected days in the last 30, 0..1. null while there is nothing to grade yet. */
    consistency: z.number().nullable(),
    kept: z.number().int(),
    expected: z.number().int(),
    /** Days kept in a row (weeks, for a times-per-week habit). One missed day in a row does not break it; two do. */
    streak: z.number().int(),
    streakUnit: z.enum(['days', 'weeks']),
    /** For a times-per-week habit: how many days of this week are kept so far. */
    keptThisWeek: z.number().int()
  })
  .meta({ id: 'HabitStats' })
export type HabitStats = z.infer<typeof HabitStatsSchema>

export const HabitHistorySchema = z
  .object({
    habit: HabitSchema,
    from: LocalDateSchema,
    to: LocalDateSchema,
    logs: z.array(HabitLogSchema),
    stats: HabitStatsSchema
  })
  .meta({ id: 'HabitHistory' })

/** What one condition of a rule counted, in the unit of its source. */
export const HabitCountSchema = z
  .object({
    value: z.number().nullable().describe('null: nothing to go by, such as a day the phone was not read'),
    final: z.boolean().describe('The number will not change any more. Until then "at most" is not said')
  })
  .meta({ id: 'HabitCount' })
export type HabitCount = z.infer<typeof HabitCountSchema>

/** What the rule of a habit counted for a day, also while the day has no log yet. */
export const HabitCountedSchema = z
  .object({
    value: z.number().nullable().describe('The number of the habit: what its one condition counted. null with several conditions, or with nothing to go by'),
    final: z.boolean(),
    parts: z.array(HabitCountSchema).describe('One for each condition of the rule, in its order. Over a week: the sum from Monday')
  })
  .meta({ id: 'HabitCounted' })
export type HabitCounted = z.infer<typeof HabitCountedSchema>

/** How many days back a rule is tried on before it is saved. */
export const TRY_DAYS = 28

/** A rule to try on the days already lived, before the habit is saved. */
export const HabitTryInputSchema = z
  .object({
    kind: HabitKindSchema,
    rule: HabitRuleSchema,
    target: z.number().min(0).max(1_000_000).nullable(),
    minimalTarget: z.number().min(0).max(1_000_000).nullable(),
    schedule: HabitScheduleSchema,
    /** The person's today: the last of the days tried. */
    date: LocalDateSchema
  })
  .superRefine((habit, context) => {
    const problem = habitTargetProblem({ ...habit, unit: null }) ?? ruleProblem(habit)
    if (problem) context.addIssue({ code: 'custom', path: problem.path.split('.'), message: problem.message })
  })
  .meta({ id: 'HabitTryInput' })
export type HabitTryInput = z.infer<typeof HabitTryInputSchema>

export const HabitTryDaySchema = z
  .object({
    date: LocalDateSchema,
    value: z.number().nullable().describe('What the one condition counted that day. null with several conditions, or with nothing to go by'),
    parts: z.array(HabitCountSchema),
    status: HabitLogStatusSchema.nullable().describe('What the day would have got. null: nothing'),
    known: z.boolean().describe('Every condition had something to go by')
  })
  .meta({ id: 'HabitTryDay' })

export const HabitTryRangeSchema = z.object({ low: z.number(), high: z.number() }).meta({ id: 'HabitTryRange' })

/** What a rule would have said of the last TRY_DAYS days. Nothing is saved by asking. */
export const HabitTrySchema = z
  .object({
    days: z.array(HabitTryDaySchema).describe('Oldest first'),
    kept: z.number().int().describe('Days it would have been kept on. For a rule over a week: weeks'),
    known: z.number().int().describe('Days with something to go by for every condition'),
    usual: orNull(HabitTryRangeSchema).describe('Between which values the number of one condition mostly lay on those days. null: several conditions, or too few days')
  })
  .meta({ id: 'HabitTry' })
export type HabitTry = z.infer<typeof HabitTrySchema>

const scale = z.number().int().min(1).max(5)

const checkinFields = {
  /** 1 = very low ... 5 = very good */
  mood: scale,
  energy: scale.nullable(),
  /** 1 = calm ... 5 = overwhelmed */
  stress: scale.nullable(),
  sleepHours: z.number().min(0).max(24).nullable(),
  sleepQuality: scale.nullable(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10),
  note: z.string().trim().min(1).max(500).nullable()
}

export const CheckinInputSchema = z.object(checkinFields).meta({ id: 'CheckinInput' })
export type CheckinInput = z.infer<typeof CheckinInputSchema>

export const CheckinSchema = z
  .object({ date: LocalDateSchema, ...checkinFields, updatedAt: InstantSchema })
  .meta({ id: 'Checkin' })
export type Checkin = z.infer<typeof CheckinSchema>

export const CheckinListSchema = z.object({ items: z.array(CheckinSchema) }).meta({ id: 'CheckinList' })

/** normal, or a hard day: the app then asks only for the minimal versions. */
export const DAY_MODES = ['normal', 'hard'] as const
export const DayModeSchema = z.enum(DAY_MODES)
export type DayMode = z.infer<typeof DayModeSchema>

export const DayModeInputSchema = z.object({ mode: DayModeSchema }).meta({ id: 'DayModeInput' })

export const TodayHabitSchema = z
  .object({
    habit: HabitSchema,
    /** Whether the schedule expects the habit on this day. */
    due: z.boolean(),
    log: orNull(HabitLogSchema),
    stats: HabitStatsSchema,
    /** What the rule counted for this day. null: the habit has no rule, or nothing is counted yet. */
    counted: orNull(HabitCountedSchema)
  })
  .meta({ id: 'TodayHabit' })
export type TodayHabit = z.infer<typeof TodayHabitSchema>

export const TodaySchema = z
  .object({
    date: LocalDateSchema,
    mode: DayModeSchema,
    habits: z.array(TodayHabitSchema),
    checkin: orNull(CheckinSchema),
    progress: ProgressSchema
  })
  .meta({ id: 'Today' })
export type Today = z.infer<typeof TodaySchema>
