/** The assistant: what it may read, conversations with it, what it proposes, and summaries. */
import { z } from 'zod'
import { ASSISTANT_DATA, SUMMARY_KINDS } from '../domain/assistant'
import { AREAS } from '../domain/xp'
import { IdSchema, InstantSchema, LocalDateSchema, ErrorCodeSchema, orNull } from './common'
import { HabitKindSchema, HabitScheduleSchema, habitTargetProblem } from './habits'
import { FOOD_CATEGORIES } from '../domain/nutrition'
import { KitchenMeasureSchema, MealSlotSchema, RecipeInputSchema } from './nutrition'
import { PlannerItemInputSchema } from './planner'
import { ExerciseInputSchema, PrescriptionSchema, ProgramDaySchema, ProgramExerciseSchema, ProgramInputSchema, TrackingSchema } from './training'

// ---- settings ---------------------------------------------------------------------------------

export const AssistantAllowSchema = z
  .object({ plan: z.boolean(), habits: z.boolean(), training: z.boolean(), nutrition: z.boolean(), shopping: z.boolean(), mood: z.boolean(), journal: z.boolean() } satisfies Record<(typeof ASSISTANT_DATA)[number], z.ZodBoolean>)
  .meta({ id: 'AssistantAllow' })

export const AssistantSettingsInputSchema = z
  .object({
    /** The person agreed that what the switches allow is sent to the model's provider. */
    enabled: z.boolean(),
    allow: AssistantAllowSchema
  })
  .meta({ id: 'AssistantSettingsInput' })
export type AssistantSettingsInput = z.infer<typeof AssistantSettingsInputSchema>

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
    budgetUsd: z.number()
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
    /** One portion, worked out by the app from the ingredients. */
    portion: z.object({ kcal: z.number(), proteinG: z.number(), fatG: z.number(), carbsG: z.number() }).meta({ id: 'ProposedPortion' })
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
    journal: orNull(z.object({ entries: z.number().int() }))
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
