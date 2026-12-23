/** The assistant: what it may read, conversations with it, what it proposes, and summaries. */
import { z } from 'zod'
import { ASSISTANT_DATA, SUMMARY_KINDS, WEEK_AREAS } from '../domain/assistant'
import { AREAS } from '../domain/xp'
import { IdSchema, InstantSchema, LocalDateSchema, ErrorCodeSchema, orNull } from './common'
import { HabitKindSchema, HabitLogStatusSchema, HabitScheduleSchema, habitTargetProblem } from './habits'
import { FOOD_CATEGORIES } from '../domain/nutrition'
import { KitchenMeasureSchema, MealSlotSchema, ProposedPortionSchema, RecipeInputSchema } from './nutrition'
import { PlannerItemInputSchema, TimeOfDaySchema } from './planner'
import { ExerciseInputSchema, MuscleSchema, PrescriptionSchema, ProgramDaySchema, ProgramExerciseSchema, ProgramInputSchema, TrackingSchema } from './training'

// ---- settings ---------------------------------------------------------------------------------

const allowFields = { plan: z.boolean(), habits: z.boolean(), training: z.boolean(), nutrition: z.boolean(), shopping: z.boolean(), mood: z.boolean(), journal: z.boolean() }

export const AssistantAllowSchema = z
  .object({ ...allowFields, body: z.boolean(), screen: z.boolean(), coding: z.boolean() } satisfies Record<(typeof ASSISTANT_DATA)[number], z.ZodBoolean>)
  .meta({ id: 'AssistantAllow' })

/** As it is sent. An app from before a switch existed leaves it out, and the switch stays as it was. */
export const AssistantAllowInputSchema = z
  .object({ ...allowFields, body: z.boolean().optional(), screen: z.boolean().optional(), coding: z.boolean().optional() })
  .meta({ id: 'AssistantAllowInput' })

export const AssistantSettingsInputSchema = z
  .object({
    /** The person agreed that what the switches allow is sent to the model's provider. */
    enabled: z.boolean(),
    allow: AssistantAllowInputSchema
  })
  .meta({ id: 'AssistantSettingsInput' })
export type AssistantSettingsInput = z.infer<typeof AssistantSettingsInputSchema>

/**
 * The review of a week written by itself: on Monday, from this hour of the person's own clock on,
 * about the week that ended. Off until asked for: it sends the week to the model's provider with
 * nobody pressing a button.
 */
export const AssistantWeeklySchema = z.object({ on: z.boolean(), time: TimeOfDaySchema }).meta({ id: 'AssistantWeekly' })
export type AssistantWeekly = z.infer<typeof AssistantWeeklySchema>

export const AssistantStateSchema = z
  .object({
    /** Whether this server has a key to the model at all. */
    available: z.boolean(),
    enabled: z.boolean(),
    allow: AssistantAllowSchema,
    /** The model that answers; null without a key. */
    model: z.string().nullable(),
    /** What this person's use cost this month, and the most it may cost, in US dollars. */
    spentUsd: z.number(),
    budgetUsd: z.number(),
    weekly: AssistantWeeklySchema
  })
  .meta({ id: 'AssistantState' })
export type AssistantState = z.infer<typeof AssistantStateSchema>

// ---- proposals --------------------------------------------------------------------------------

/** A habit as the assistant proposes it. It starts on the day it is accepted. */
export const ProposedHabitSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    kind: HabitKindSchema,
    area: z.enum(AREAS),
    unit: z.string().trim().min(1).max(20).nullable(),
    target: z.number().min(0).max(1_000_000).nullable(),
    minimalTarget: z.number().min(0).max(1_000_000).nullable(),
    cue: z.string().trim().min(1).max(160).nullable(),
    minimalLabel: z.string().trim().min(1).max(120).nullable(),
    schedule: HabitScheduleSchema
  })
  .superRefine((habit, context) => {
    const problem = habitTargetProblem(habit)
    if (problem) context.addIssue({ code: 'custom', path: [problem.path], message: problem.message })
  })
  .meta({ id: 'ProposedHabit' })
export type ProposedHabit = z.infer<typeof ProposedHabitSchema>

const amount = (max: number) => z.number().min(0).max(max)

/** Part of a proposed meal: an amount of a food from the list, or an estimate without one. */
export const ProposedFoodSchema = z
  .object({
    /** null: an estimate; the numbers are the assistant's guess and the screen says so. */
    foodId: IdSchema.nullable(),
    name: z.string().trim().min(1).max(120),
    grams: z.number().min(0.1).max(5000).nullable(),
    kcal: amount(10_000),
    proteinG: amount(1000),
    fatG: amount(1000),
    carbsG: amount(1000)
  })
  .refine((food) => food.foodId === null || food.grams !== null, { path: ['grams'], message: 'A food from the list needs a weight' })
  .meta({ id: 'ProposedFood' })
export type ProposedFood = z.infer<typeof ProposedFoodSchema>

/** Something to buy: a food of the app, which joins the same food on the list, or a name alone. */
export const ProposedShoppingItemSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    foodId: IdSchema.nullable(),
    category: z.enum(FOOD_CATEGORIES).nullable(),
    grams: z.number().min(0.1).max(20_000).nullable(),
    measure: orNull(KitchenMeasureSchema)
  })
  .meta({ id: 'ProposedShoppingItem' })
export type ProposedShoppingItem = z.infer<typeof ProposedShoppingItemSchema>

/** An exercise of a proposed plan. The app fills in the name and how it is tracked, for the card. */
export const ProposedProgramExerciseSchema = z
  .object({
    exerciseId: IdSchema,
    name: z.string(),
    tracking: TrackingSchema,
    supersetGroup: ProgramExerciseSchema.shape.supersetGroup,
    note: ProgramExerciseSchema.shape.note,
    ...PrescriptionSchema.shape
  })
  .refine((exercise) => exercise.repMin <= exercise.repMax, { path: ['repMax'], message: 'The top of the rep range is below its bottom' })
  .meta({ id: 'ProposedProgramExercise' })
export type ProposedProgramExercise = z.infer<typeof ProposedProgramExerciseSchema>

/** A training plan as the assistant proposes it. Its days and exercises get their ids when it is accepted. */
export const ProposedProgramSchema = z
  .object({
    name: ProgramInputSchema.shape.name,
    note: ProgramInputSchema.shape.note,
    days: z
      .array(z.object({ name: ProgramDaySchema.shape.name, weekdays: ProgramDaySchema.shape.weekdays, exercises: z.array(ProposedProgramExerciseSchema).min(1).max(30) }).meta({ id: 'ProposedProgramDay' }))
      .min(1)
      .max(10)
  })
  .meta({ id: 'ProposedProgram' })
export type ProposedProgram = z.infer<typeof ProposedProgramSchema>

/** A recipe as the assistant proposes it, made of foods of the app. */
export const ProposedRecipeSchema = z
  .object({
    name: RecipeInputSchema.shape.name,
    ingredients: z
      .array(z.object({ foodId: IdSchema, name: z.string(), grams: RecipeInputSchema.shape.ingredients.element.shape.grams, measure: orNull(KitchenMeasureSchema) }).meta({ id: 'ProposedIngredient' }))
      .min(1)
      .max(60),
    steps: RecipeInputSchema.shape.steps,
    minutes: RecipeInputSchema.shape.minutes,
    servings: RecipeInputSchema.shape.servings,
    portion: ProposedPortionSchema
  })
  .meta({ id: 'ProposedRecipe' })
export type ProposedRecipe = z.infer<typeof ProposedRecipeSchema>

/** What an action does once it is accepted. Nothing is written before that. */
export const AssistantProposalSchema = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('plan'), items: z.array(PlannerItemInputSchema).min(1).max(20) }),
    z.object({ kind: z.literal('habit'), habit: ProposedHabitSchema }),
    z.object({ kind: z.literal('meal'), date: LocalDateSchema, meal: MealSlotSchema, foods: z.array(ProposedFoodSchema).min(1).max(20) }),
    z.object({ kind: z.literal('shopping'), items: z.array(ProposedShoppingItemSchema).min(1).max(30) }),
    z.object({ kind: z.literal('exercise'), exercise: ExerciseInputSchema }),
    z.object({ kind: z.literal('program'), program: ProposedProgramSchema }),
    z.object({ kind: z.literal('recipe'), recipe: ProposedRecipeSchema })
  ])
  .meta({ id: 'AssistantProposal' })
export type AssistantProposal = z.infer<typeof AssistantProposalSchema>

export const ACTION_STATUSES = ['pending', 'accepted', 'rejected'] as const

export const AssistantActionSchema = z
  .object({
    id: IdSchema,
    proposal: AssistantProposalSchema,
    status: z.enum(ACTION_STATUSES),
    createdAt: InstantSchema,
    decidedAt: InstantSchema.nullable()
  })
  .meta({ id: 'AssistantAction' })
export type AssistantAction = z.infer<typeof AssistantActionSchema>

export const ActionDecisionSchema = z
  .object({
    accept: z.boolean(),
    /** The person's today: a habit accepted starts on it. */
    date: LocalDateSchema
  })
  .meta({ id: 'ActionDecision' })

// ---- conversations ----------------------------------------------------------------------------

/**
 * refusal  the model declined to answer
 * length   the answer was cut off at the longest allowed
 */
export const STOPPED_REASONS = ['refusal', 'length'] as const

export const AssistantMessageSchema = z
  .object({
    id: IdSchema,
    role: z.enum(['user', 'assistant']),
    text: z.string(),
    /** What the assistant proposed in this answer. */
    actions: z.array(AssistantActionSchema),
    /** Show the numbers to call next to this message. */
    crisis: z.boolean(),
    stopped: z.enum(STOPPED_REASONS).nullable(),
    createdAt: InstantSchema
  })
  .meta({ id: 'AssistantMessage' })
export type AssistantMessage = z.infer<typeof AssistantMessageSchema>

export const ConversationSchema = z
  .object({
    id: IdSchema,
    /** The beginning of the first message. */
    title: z.string(),
    /** false: started under older rules of the assistant; it can be read, not continued. */
    open: z.boolean(),
    createdAt: InstantSchema,
    lastMessageAt: InstantSchema
  })
  .meta({ id: 'Conversation' })
export type Conversation = z.infer<typeof ConversationSchema>

export const ConversationListSchema = z.object({ items: z.array(ConversationSchema) }).meta({ id: 'ConversationList' })

export const ConversationViewSchema = z
  .object({
    conversation: ConversationSchema,
    messages: z.array(AssistantMessageSchema),
    /** An answer is being written right now. */
    running: z.boolean()
  })
  .meta({ id: 'ConversationView' })
export type ConversationView = z.infer<typeof ConversationViewSchema>

export const AssistantAskSchema = z
  .object({
    /** The id of the message, chosen by the client: asking again with it continues the same question. */
    id: IdSchema,
    text: z.string().trim().min(1).max(4000),
    /** The person's today. */
    date: LocalDateSchema
  })
  .meta({ id: 'AssistantAsk' })
export type AssistantAsk = z.infer<typeof AssistantAskSchema>

/** One event of an answer on its way. The last one is always `done` or `failed`. */
export const AssistantEventSchema = z
  .discriminatedUnion('type', [
    /** A piece of the answer, to add to what is already there. */
    z.object({ type: z.literal('text'), text: z.string() }),
    /** The assistant is looking something up; the name of the tool says what. */
    z.object({ type: z.literal('tool'), name: z.string() }),
    z.object({ type: z.literal('action'), action: AssistantActionSchema }),
    /** The numbers to call belong next to this answer. */
    z.object({ type: z.literal('crisis') }),
    z.object({ type: z.literal('done'), message: AssistantMessageSchema }),
    z.object({ type: z.literal('failed'), code: ErrorCodeSchema })
  ])
  .meta({ id: 'AssistantEvent' })
export type AssistantEvent = z.infer<typeof AssistantEventSchema>

// ---- summaries --------------------------------------------------------------------------------

/** What the app counted for some days. A part is null when the assistant may not read it. */
export const PeriodFactsSchema = z
  .object({
    from: LocalDateSchema,
    to: LocalDateSchema,
    habits: orNull(z.object({ kept: z.number().int(), expected: z.number().int() })),
    tasks: orNull(z.object({ done: z.number().int(), open: z.number().int() })),
    training: orNull(z.object({ workouts: z.number().int(), sets: z.number().int(), volumeKg: z.number() })),
    weight: orNull(z.object({ trendKg: z.number(), perWeekKg: z.number().nullable() })),
    nutrition: orNull(z.object({ days: z.number().int(), kcal: z.number(), proteinG: z.number(), targetKcal: z.number().nullable(), targetProteinG: z.number().nullable() })),
    mood: orNull(z.object({ checkins: z.number().int(), mood: z.number(), energy: z.number().nullable(), stress: z.number().nullable(), sleepHours: z.number().nullable() })),
    journal: orNull(z.object({ entries: z.number().int() })),
    /**
     * Nights the person's devices measured: how many, and the mean hours asleep. `usual`: between
     * which hours most nights of the four weeks before lay, on the same device; null with too few
     * nights, or when the nights are of devices that are not compared with each other.
     */
    sleep: orNull(z.object({ nights: z.number().int(), hours: z.number(), usual: orNull(z.object({ low: z.number(), high: z.number() })) })),
    /** Days with steps counted, and the mean of them. */
    steps: orNull(z.object({ days: z.number().int(), perDay: z.number().int() }))
  })
  .meta({ id: 'PeriodFacts' })
export type PeriodFacts = z.infer<typeof PeriodFactsSchema>

/** The words of a summary. The numbers next to them come from PeriodFacts, never from here. */
export const SummaryTextSchema = z.object({
  headline: z.string(),
  good: z.array(z.string()),
  noticed: z.array(z.string()),
  suggestions: z.array(z.string())
})
export type SummaryText = z.infer<typeof SummaryTextSchema>

export const AssistantSummarySchema = z
  .object({ kind: z.enum(SUMMARY_KINDS), ...SummaryTextSchema.shape, facts: PeriodFactsSchema, createdAt: InstantSchema })
  .meta({ id: 'AssistantSummary' })
export type AssistantSummary = z.infer<typeof AssistantSummarySchema>

export const AssistantSummariesSchema = z
  .object({ day: orNull(AssistantSummarySchema), week: orNull(AssistantSummarySchema) })
  .meta({ id: 'AssistantSummaries' })

// ---- the review of a week ---------------------------------------------------------------------

/**
 * A day of a habit in a week: what was logged, or else `off` for a day the habit was not expected
 * on and `open` for one it was.
 */
export const WEEK_DAY_MARKS = [...HabitLogStatusSchema.options, 'off', 'open'] as const
export type WeekDayMark = (typeof WEEK_DAY_MARKS)[number]

export const WeekHabitSchema = z
  .object({
    id: IdSchema,
    name: z.string(),
    area: z.enum(AREAS),
    kept: z.number().int(),
    expected: z.number().int(),
    /** One for each day of the review, from Monday on. */
    days: z.array(z.enum(WEEK_DAY_MARKS))
  })
  .meta({ id: 'WeekHabit' })
export type WeekHabit = z.infer<typeof WeekHabitSchema>

export const WeekTimeDaySchema = z
  .object({ date: LocalDateSchema, screenMin: z.number().int().nullable(), unlocks: z.number().int().nullable(), codingMin: z.number().int().nullable(), focusMin: z.number().int().nullable() })
  .meta({ id: 'WeekTimeDay' })

export const WeekTimeNameSchema = z.object({ name: z.string(), minutes: z.number().int() }).meta({ id: 'WeekTimeName' })

export const WeekTimeRangeSchema = z.object({ low: z.number(), high: z.number() }).meta({ id: 'WeekTimeRange' })

/** The phone in a week: only days read to their end count, so that a day half read does not pass for a quiet one. */
export const WeekScreenSchema = z
  .object({
    days: z.number().int(),
    perDayMin: z.number().int(),
    unlocksPerDay: z.number().int(),
    /** Between which minutes most days of the four weeks before lay. null with too few days. */
    usual: orNull(WeekTimeRangeSchema),
    /** The same mean of the week before. null: it had no such days. */
    beforePerDayMin: z.number().int().nullable(),
    /** The apps most in front, most first. */
    apps: z.array(WeekTimeNameSchema)
  })
  .meta({ id: 'WeekScreen' })

export const WeekCodingSchema = z
  .object({
    days: z.number().int(),
    minutes: z.number().int(),
    perDayMin: z.number().int(),
    usual: orNull(WeekTimeRangeSchema),
    beforePerDayMin: z.number().int().nullable(),
    projects: z.array(WeekTimeNameSchema),
    /** Minutes of coding the phone did not break into. null: not known without the phone and the hours of coding. */
    focusMin: z.number().int().nullable()
  })
  .meta({ id: 'WeekCoding' })

/** The time of the phone and of coding in a week. Each half is null when the assistant may not read it, or it has nothing. */
export const WeekTimeSchema = z
  .object({ days: z.array(WeekTimeDaySchema), screen: orNull(WeekScreenSchema), coding: orNull(WeekCodingSchema) })
  .meta({ id: 'WeekTime' })
export type WeekTime = z.infer<typeof WeekTimeSchema>

/**
 * What the app counted for a week, day by day where a chart can show it. A part is null when the
 * assistant may not read it, or when there is nothing in it.
 */
export const WeekFactsSchema = z
  .object({
    /** The Monday. */
    from: LocalDateSchema,
    /** The last day counted: the Sunday, or the day the review was asked for. */
    to: LocalDateSchema,
    /** The week is over: its last day is expected of habits like the others. */
    over: z.boolean(),
    habits: orNull(z.object({ kept: z.number().int(), expected: z.number().int(), each: z.array(WeekHabitSchema) })),
    /** Tasks of the days of the week: done by its last day, and still open. */
    tasks: orNull(z.object({ done: z.number().int(), open: z.number().int() })),
    training: orNull(
      z.object({
        workouts: z.number().int(),
        sets: z.number().int(),
        volumeKg: z.number(),
        /** Hard sets per muscle; a muscle that only assists counts half. */
        muscles: z.array(z.object({ muscle: MuscleSchema, sets: z.number() })),
        /** Records set in the workouts of the week. */
        records: z.number().int(),
        sessions: z.array(z.object({ date: LocalDateSchema, name: z.string(), sets: z.number().int(), volumeKg: z.number() }))
      })
    ),
    weight: orNull(z.object({ trendKg: z.number(), perWeekKg: z.number().nullable() })),
    nutrition: orNull(
      z.object({
        /** Only days with something written down. */
        days: z.array(z.object({ date: LocalDateSchema, kcal: z.number(), proteinG: z.number() })),
        kcal: z.number(),
        proteinG: z.number(),
        targetKcal: z.number().nullable(),
        targetProteinG: z.number().nullable()
      })
    ),
    /** Nights by the day of waking up. Never a grade: the hours, next to what is usual for this person. */
    sleep: orNull(
      z.object({
        nights: z.array(z.object({ date: LocalDateSchema, hours: z.number() })),
        hours: z.number(),
        usual: orNull(z.object({ low: z.number(), high: z.number() }))
      })
    ),
    steps: orNull(z.object({ days: z.array(z.object({ date: LocalDateSchema, steps: z.number().int() })), perDay: z.number().int() })),
    mood: orNull(
      z.object({
        days: z.array(z.object({ date: LocalDateSchema, mood: z.number(), energy: z.number().nullable(), stress: z.number().nullable() })),
        mood: z.number(),
        energy: z.number().nullable(),
        stress: z.number().nullable(),
        sleepHours: z.number().nullable()
      })
    ),
    journal: orNull(z.object({ entries: z.number().int() })),
    /** The week before, for the numbers to stand next to; null when it had nothing. */
    before: orNull(PeriodFactsSchema),
    /** The phone and coding. Left out in a review written before the app knew of them. */
    time: orNull(WeekTimeSchema).optional()
  })
  .meta({ id: 'WeekFacts' })
export type WeekFacts = z.infer<typeof WeekFactsSchema>

/** The words of a review. Every number on the page comes from WeekFacts, never from here. */
export const WeekTextSchema = z.object({
  headline: z.string(),
  overview: z.string(),
  sections: z.array(z.object({ area: z.enum(WEEK_AREAS), text: z.string() })),
  good: z.array(z.string()),
  noticed: z.array(z.string()),
  suggestions: z.array(z.string())
})
export type WeekText = z.infer<typeof WeekTextSchema>

/**
 * The same words with a paragraph about the phone and coding, asked for only in a week that has
 * numbers of them. It is not a section: the areas of a review are a closed list an older app reads.
 */
export const WeekTimeTextSchema = z.object({ ...WeekTextSchema.shape, time: z.string() })
export type WeekTimeText = z.infer<typeof WeekTimeTextSchema>

export const WeekReviewSchema = z
  .object({
    /** The Monday of the week. */
    monday: LocalDateSchema,
    ...WeekTextSchema.shape,
    /** The paragraph about the phone and coding. null or left out: the week has no numbers of them, or was written before the app knew of them. */
    time: z.string().nullable().optional(),
    facts: WeekFactsSchema,
    /** The journal or a note of the week speaks of death or of hurting oneself: show the numbers to call. */
    crisis: z.boolean(),
    createdAt: InstantSchema
  })
  .meta({ id: 'WeekReview' })
export type WeekReview = z.infer<typeof WeekReviewSchema>

/** The weeks that have a review, newest first. */
export const WeekListSchema = z
  .object({ items: z.array(z.object({ monday: LocalDateSchema, headline: z.string(), createdAt: InstantSchema }).meta({ id: 'WeekListed' })) })
  .meta({ id: 'WeekList' })
export type WeekList = z.infer<typeof WeekListSchema>
