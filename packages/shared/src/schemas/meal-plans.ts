/** Meal plans: a few days of eating under a name, without dates, with what they bring and how good they are for health. */
import { z } from 'zod'
import { REFERENCE_KEYS } from '../domain/nutrients'
import { FOOD_CATEGORIES } from '../domain/nutrition'
import { IdSchema, InstantSchema, LocalDateSchema, orNull } from './common'
import { KitchenMeasureSchema, MacrosSchema, MealSlotSchema, NutritionTargetsSchema } from './nutrition'

export const MAX_PLAN_DAYS = 14
export const MAX_PLAN_ITEMS = 40
/** For one person at one meal. More would also weigh more than an entry of the diary may. */
export const MAX_PLAN_PORTIONS = 8

// ---- what a plan is made of -------------------------------------------------------------------

/** A dish or a food at a meal: a dish by its portions, anything else by its weight. */
export const MealPlanItemInputSchema = z
  .object({
    id: IdSchema,
    meal: MealSlotSchema,
    foodId: IdSchema,
    portions: z.number().min(0.25).max(MAX_PLAN_PORTIONS).nullable(),
    grams: z.number().min(0.1).max(5000).nullable()
  })
  .refine(({ portions, grams }) => (portions === null) !== (grams === null), { path: ['grams'], message: 'Either portions or grams' })
  .meta({ id: 'MealPlanItemInput' })
export type MealPlanItemInput = z.infer<typeof MealPlanItemInputSchema>

export const MealPlanDayInputSchema = z.object({ id: IdSchema, items: z.array(MealPlanItemInputSchema).max(MAX_PLAN_ITEMS) }).meta({ id: 'MealPlanDayInput' })
export type MealPlanDayInput = z.infer<typeof MealPlanDayInputSchema>

const daysField = { days: z.array(MealPlanDayInputSchema).min(1).max(MAX_PLAN_DAYS) }

/** The whole plan, as a device has it. */
export const MealPlanInputSchema = z
  .object({
    /** Goes up with every change on a device; what is not newer than what is stored changes nothing. */
    rev: z.number().int().min(1).max(1_000_000),
    name: z.string().trim().min(1).max(80),
    ...daysField
  })
  .meta({ id: 'MealPlanInput' })
export type MealPlanInput = z.infer<typeof MealPlanInputSchema>

export const MealPlanItemSchema = z
  .object({
    id: IdSchema,
    meal: MealSlotSchema,
    foodId: IdSchema,
    name: z.string(),
    /** null for what is not a dish. */
    portions: z.number().nullable(),
    /** What it weighs, of a dish too. */
    grams: z.number(),
    /** What there is in it, by the food as it is now. */
    macros: MacrosSchema
  })
  .meta({ id: 'MealPlanItem' })
export type MealPlanItem = z.infer<typeof MealPlanItemSchema>

export const MealPlanDaySchema = z.object({ id: IdSchema, items: z.array(MealPlanItemSchema) }).meta({ id: 'MealPlanDay' })
export type MealPlanDay = z.infer<typeof MealPlanDaySchema>

// ---- how good it is ---------------------------------------------------------------------------

/**
 * How good a day or a whole plan is for health: the middle of the scores of what is in it, weighed by
 * energy (apps/api/src/nutrition/plan-score.ts). It is of the plan, never of what somebody ate.
 */
export const PlanScoreSchema = z
  .object({
    /** From 1 to 100, more is better. The bands of a food are not for a whole diet. */
    value: z.number().int().min(1).max(100),
    /** What raises it and what lowers it the most, the strongest first. */
    raisedBy: z.array(z.string()),
    loweredBy: z.array(z.string()),
    /** What it was counted without, because too little is known of it. */
    leftOut: z.array(z.string()),
    /** Some of the scores in it are estimates, or something was left out. */
    estimated: z.boolean()
  })
  .meta({ id: 'PlanScore' })
export type PlanScore = z.infer<typeof PlanScoreSchema>

export const MealPlanSchema = z
  .object({ id: IdSchema, rev: z.number().int(), name: z.string(), days: z.array(MealPlanDaySchema), score: orNull(PlanScoreSchema), updatedAt: InstantSchema })
  .meta({ id: 'MealPlan' })
export type MealPlan = z.infer<typeof MealPlanSchema>

export const MealPlanListSchema = z.object({ items: z.array(MealPlanSchema) }).meta({ id: 'MealPlanList' })

/** Days nobody has to have saved yet, and the person's today: their targets are those of that day. */
export const MealPlanDaysSchema = z.object({ date: LocalDateSchema, ...daysField }).meta({ id: 'MealPlanDays' })
export type MealPlanDays = z.infer<typeof MealPlanDaysSchema>

export const MealPlanRatingSchema = z
  .object({
    score: orNull(PlanScoreSchema),
    days: z.array(z.object({ id: IdSchema, totals: MacrosSchema, score: orNull(PlanScoreSchema) }).meta({ id: 'MealPlanDayRating' })),
    targets: orNull(NutritionTargetsSchema),
    /** Vitamins and minerals of a day on average, over the days with something in them; null for a plan with nothing. */
    nutrients: orNull(
      z
        .object({
          /** Those the plan has little of, next to what is enough for this person for a day, with common foods that have much of them. */
          low: z.array(
            z
              .object({ key: z.enum(REFERENCE_KEYS), amount: z.number(), reference: z.number(), richIn: z.array(z.object({ name: z.string(), grams: z.number(), amount: z.number() }).meta({ id: 'PlanRichFood' })) })
              .meta({ id: 'PlanLowNutrient' })
          ),
          /** How many there is enough of. */
          enough: z.number().int(),
          /** Of these too little is known to say anything. */
          unknown: z.array(z.enum(REFERENCE_KEYS)),
          leftOut: z.array(z.string())
        })
        .meta({ id: 'PlanNutrients' })
    )
  })
  .meta({ id: 'MealPlanRating' })
export type MealPlanRating = z.infer<typeof MealPlanRatingSchema>

// ---- filling it -------------------------------------------------------------------------------

export const MealPlanProposalInputSchema = z
  .object({
    ...MealPlanDaysSchema.shape,
    /** Only dishes with neither meat nor fish. */
    meatless: z.boolean(),
    /** The same number gives the same dishes; another one, others. */
    seed: z.number().int().min(0).max(1_000_000)
  })
  .meta({ id: 'MealPlanProposalInput' })
export type MealPlanProposalInput = z.infer<typeof MealPlanProposalInputSchema>

export const MealPlanProposalSchema = z
  .object({
    /** What to add to each day that had an empty meal. Nothing is saved. */
    days: z.array(MealPlanDaySchema),
    /** The energy of a day it aimed at. */
    kcal: z.number(),
    /** Whether that is a target of the person, or that of an average adult. */
    ownTargets: z.boolean()
  })
  .meta({ id: 'MealPlanProposal' })
export type MealPlanProposal = z.infer<typeof MealPlanProposalSchema>

// ---- buying for it ----------------------------------------------------------------------------

export const MealPlanIngredientsSchema = z
  .object({
    days: z.array(
      z
        .object({
          id: IdSchema,
          lines: z.array(
            z
              .object({
                foodId: IdSchema,
                name: z.string(),
                category: z.enum(FOOD_CATEGORIES).nullable(),
                /** As the recipe has it, for all its portions. */
                grams: z.number(),
                measure: orNull(KitchenMeasureSchema),
                /** How much of that the day needs, for one person. */
                factor: z.number().positive()
              })
              .meta({ id: 'PlanIngredient' })
          )
        })
        .meta({ id: 'PlanDayIngredients' })
    )
  })
  .meta({ id: 'MealPlanIngredients' })
export type MealPlanIngredients = z.infer<typeof MealPlanIngredientsSchema>
