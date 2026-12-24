/** Foods, the meal diary and daily targets. */
import { z } from 'zod'
import { barcodeOf } from '../domain/barcode'
import { REFERENCE_KEYS } from '../domain/nutrients'
import { ACTIVITY_LEVELS, FOOD_CATEGORIES, GOALS, MEAL_SLOTS, OPTIONAL_MACROS } from '../domain/nutrition'
import { MAX_STEPS, MAX_STEP_LENGTH, MEASURE_UNITS } from '../domain/recipes'
import { IdSchema, InstantSchema, LocalDateSchema, orNull } from './common'
import { DishScoreSchema } from './food-score'
import { ProgressSchema } from './progress'

const amount = (max: number) => z.number().min(0).max(max)

/** Energy and macronutrients; optional ones are null where a label or a source does not say. */
const macroFields = {
  kcal: amount(20_000),
  proteinG: amount(2000),
  fatG: amount(2000),
  carbsG: amount(2000),
  fiberG: amount(2000).nullable(),
  sugarsG: amount(2000).nullable(),
  satFatG: amount(2000).nullable(),
  saltG: amount(2000).nullable()
}

export const MacrosSchema = z.object(macroFields).meta({ id: 'Macros' })

// ---- foods ------------------------------------------------------------------------------------

/** custom: a product typed in from its label. recipe: a dish worked out from its ingredients. */
export const FOOD_SOURCES = ['usda_foundation', 'usda_sr', 'custom', 'recipe'] as const

export const FoodSchema = z
  .object({
    id: IdSchema,
    source: z.enum(FOOD_SOURCES),
    /** English for catalogue foods, the person's own words for theirs. */
    name: z.string(),
    namePl: z.string().nullable(),
    brand: z.string().nullable(),
    category: z.enum(FOOD_CATEGORIES).nullable(),
    // Per 100 g.
    ...macroFields,
    /** Vitamins and minerals per 100 g, by nutrient key, in the unit of that nutrient. */
    nutrients: z.record(z.string(), z.number()),
    /** A serving the person named for their own product ("kromka"), with its weight. */
    servingLabel: z.string().nullable(),
    servingG: z.number().nullable(),
    /** On the packaging of the person's own product, to find it again by scanning. */
    barcode: z.string().nullable(),
    custom: z.boolean(),
    /** Removed by the person: old diary entries keep their numbers, the search no longer offers it. */
    archived: z.boolean(),
    /** How much of it the person took last time, to offer the same amount again. */
    lastGrams: z.number().nullable()
  })
  .meta({ id: 'Food' })
export type Food = z.infer<typeof FoodSchema>

export const FoodListSchema = z.object({ items: z.array(FoodSchema) }).meta({ id: 'FoodList' })

export const FoodInputSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    brand: z.string().trim().min(1).max(80).nullable(),
    // Per 100 g, as on the label.
    kcal: amount(900),
    proteinG: amount(100),
    fatG: amount(100),
    carbsG: amount(100),
    fiberG: amount(100).nullable(),
    sugarsG: amount(100).nullable(),
    satFatG: amount(100).nullable(),
    saltG: amount(100).nullable(),
    servingLabel: z.string().trim().min(1).max(40).nullable(),
    servingG: z.number().min(1).max(5000).nullable(),
    /** 8 or 13 digits. Left out, it stays as it is: an app from before barcodes must not erase it. */
    barcode: z.string().regex(/^(\d{8}|\d{13})$/).refine((code) => barcodeOf(code) === code, 'Not a barcode: the check digit is wrong').nullable().optional()
  })
  // A hundred grams cannot hold more than a hundred grams; a little room for rounding on labels.
  .refine((food) => food.proteinG + food.fatG + food.carbsG <= 101, { path: ['carbsG'], message: 'Protein, fat and carbohydrate add up to more than 100 g' })
  .refine((food) => (food.servingLabel === null) === (food.servingG === null), { path: ['servingG'], message: 'A serving needs both a name and a weight' })
  .meta({ id: 'FoodInput' })
export type FoodInput = z.infer<typeof FoodInputSchema>

/**
 * What Open Food Facts knows about a product, per 100 g: a beginning for the person's own one, to
 * be compared with the label. Volunteers type it in, so anything may be missing.
 */
export const BarcodeProductSchema = z
  .object({
    name: z.string().nullable(),
    brand: z.string().nullable(),
    kcal: z.number().nullable(),
    proteinG: z.number().nullable(),
    fatG: z.number().nullable(),
    carbsG: z.number().nullable(),
    fiberG: z.number().nullable(),
    sugarsG: z.number().nullable(),
    satFatG: z.number().nullable(),
    saltG: z.number().nullable(),
    servingG: z.number().nullable()
  })
  .meta({ id: 'BarcodeProduct' })
export type BarcodeProduct = z.infer<typeof BarcodeProductSchema>

/**
 * own: the person has this product already. found: Open Food Facts knows it. unknown: it does not.
 * unavailable: it did not answer. disabled: this server does not ask it.
 */
export const BARCODE_OUTCOMES = ['own', 'found', 'unknown', 'unavailable', 'disabled'] as const

export const BarcodeLookupSchema = z
  .object({
    /** In the form it is kept in: pass it on when saving the product. */
    barcode: z.string(),
    outcome: z.enum(BARCODE_OUTCOMES),
    food: orNull(FoodSchema),
    product: orNull(BarcodeProductSchema)
  })
  .meta({ id: 'BarcodeLookup' })
export type BarcodeLookup = z.infer<typeof BarcodeLookupSchema>

// ---- the meal diary ---------------------------------------------------------------------------

export const MealSlotSchema = z.enum(MEAL_SLOTS)

export const DiaryEntrySchema = z
  .object({
    id: IdSchema,
    date: LocalDateSchema,
    meal: MealSlotSchema,
    /** food: an amount of a food. quick: numbers typed in directly. */
    kind: z.enum(['food', 'quick']),
    /** The food the entry was made from; null for a quick entry, or when the food is gone. */
    foodId: IdSchema.nullable(),
    /** The name as it was when the entry was made. */
    name: z.string(),
    grams: z.number().nullable(),
    // For what was eaten, fixed when the entry was made: changing the food later changes no history.
    ...macroFields,
    createdAt: InstantSchema,
    updatedAt: InstantSchema
  })
  .meta({ id: 'DiaryEntry' })
export type DiaryEntry = z.infer<typeof DiaryEntrySchema>

export const DiaryEntryInputSchema = z
  .discriminatedUnion('kind', [
    z.object({
      kind: z.literal('food'),
      date: LocalDateSchema,
      meal: MealSlotSchema,
      foodId: IdSchema,
      grams: z.number().min(0.1).max(5000)
    }),
    z.object({
      kind: z.literal('quick'),
      date: LocalDateSchema,
      meal: MealSlotSchema,
      name: z.string().trim().min(1).max(120),
      kcal: amount(10_000),
      proteinG: amount(1000).nullable(),
      fatG: amount(1000).nullable(),
      carbsG: amount(1000).nullable()
    })
  ])
  .meta({ id: 'DiaryEntryInput' })
export type DiaryEntryInput = z.infer<typeof DiaryEntryInputSchema>

// ---- targets ----------------------------------------------------------------------------------

const targetFields = {
  kcal: z.number().int().min(800).max(10_000),
  proteinG: z.number().int().min(0).max(1000),
  fatG: z.number().int().min(0).max(1000),
  carbsG: z.number().int().min(0).max(2000),
  fiberG: z.number().int().min(0).max(200)
}

/** What the targets were worked out from, kept so the person can see and redo it. */
export const TargetMethodSchema = z
  .object({
    sex: z.enum(['female', 'male']),
    ageYears: z.number().int().min(14).max(110),
    heightCm: z.number().min(100).max(250),
    weightKg: z.number().min(30).max(400),
    activity: z.enum(ACTIVITY_LEVELS),
    goal: z.enum(GOALS),
    ratePercent: z.number().min(0).max(1),
    proteinPerKg: z.number().min(1).max(3),
    /** The day's energy worked out from the person's own diary and weight, when that was used. */
    measuredKcal: z.number().min(800).max(10_000).nullable().optional()
  })
  .meta({ id: 'TargetMethod' })
export type TargetMethod = z.infer<typeof TargetMethodSchema>

export const NutritionTargetsInputSchema = z
  .object({
    ...targetFields,
    /** null when the person typed the numbers in themselves. */
    method: orNull(TargetMethodSchema),
    /** The person's today: the targets apply from this day on, earlier days keep theirs. */
    effectiveFrom: LocalDateSchema
  })
  .meta({ id: 'NutritionTargetsInput' })
export type NutritionTargetsInput = z.infer<typeof NutritionTargetsInputSchema>

export const NutritionTargetsSchema = z
  .object({ ...targetFields, method: orNull(TargetMethodSchema), effectiveFrom: LocalDateSchema })
  .meta({ id: 'NutritionTargets' })
export type NutritionTargets = z.infer<typeof NutritionTargetsSchema>

// ---- a day ------------------------------------------------------------------------------------

/** A day of the diary: what was eaten, what it adds up to, and the targets in force on that day. */
export const NutritionDaySchema = z
  .object({
    date: LocalDateSchema,
    entries: z.array(DiaryEntrySchema),
    totals: MacrosSchema,
    targets: orNull(NutritionTargetsSchema)
  })
  .meta({ id: 'NutritionDay' })
export type NutritionDay = z.infer<typeof NutritionDaySchema>

export const DiaryEntrySavedSchema = z
  .object({ entry: DiaryEntrySchema, day: NutritionDaySchema, xpGained: z.number().int(), progress: ProgressSchema })
  .meta({ id: 'DiaryEntrySaved' })

// ---- vitamins and minerals --------------------------------------------------------------------

/** Average vitamins and minerals over the days with a diary, next to reference values for adults. */
export const NutrientReportSchema = z
  .object({
    from: LocalDateSchema,
    to: LocalDateSchema,
    /** Days with something in the diary; the averages are over these. */
    days: z.number().int(),
    /** Share of the energy, 0..1, that comes from foods whose nutrients are known. */
    coverage: z.number(),
    nutrients: z.array(
      z.object({
        key: z.enum(REFERENCE_KEYS),
        /** A day on average, in the unit of NUTRIENT_UNITS. */
        average: z.number(),
        reference: z.number(),
        /** What most of it came from, the most first, in a day's average. */
        from: z.array(z.object({ name: z.string(), amount: z.number() })),
        /** For one that is low: common foods with much of it in a helping of `grams`. */
        richIn: z.array(z.object({ name: z.string(), grams: z.number(), amount: z.number() }))
      })
    )
  })
  .meta({ id: 'NutrientReport' })
export type NutrientReport = z.infer<typeof NutrientReportSchema>

/** What they were counted from: the list of ingredients, what tables say of a thing its name says it is, or the lists of products like it. */
export const NUTRIENTS_FROM = ['ingredients', 'table', 'alike'] as const
export type NutrientsFrom = (typeof NUTRIENTS_FROM)[number]

/** The vitamins and minerals in some of a product or a dish: an estimate, for no label says how much of them there is. */
export const NutrientsInsideSchema = z
  .object({
    from: z.enum(NUTRIENTS_FROM),
    /** In how much of it: 100 for a product, a portion for a dish. */
    grams: z.number().positive(),
    /** Those of which enough is known, in the units of NUTRIENT_UNITS, next to what is enough for a day for this person. */
    nutrients: z.array(z.object({ key: z.enum(REFERENCE_KEYS), amount: z.number().min(0), reference: z.number().positive() })),
    /** The maker put them in, by the list, and only the pack says how much. */
    added: z.array(z.enum(REFERENCE_KEYS)),
    /** Of these too little is known to say anything. */
    unknown: z.array(z.enum(REFERENCE_KEYS)),
    /** Ingredients of a dish it was counted without, by their names in the recipe. */
    leftOut: z.array(z.string())
  })
  .meta({ id: 'NutrientsInside' })
export type NutrientsInside = z.infer<typeof NutrientsInsideSchema>

/** null for what nobody eats by the 100 g, and where too little is known. */
export const ProductNutrientsSchema = z.object({ nutrients: orNull(NutrientsInsideSchema) }).meta({ id: 'ProductNutrients' })

// ---- recipes ----------------------------------------------------------------------------------

/** The same amount the way people say it: two cloves, a spoon. */
export const KitchenMeasureSchema = z.object({ count: z.number().min(0.01).max(1000), unit: z.enum(MEASURE_UNITS) }).meta({ id: 'KitchenMeasure' })

/**
 * One thing to do. `timerMin`: how long to wait, for the ones with something to wait for.
 * `pictureId`: what it looks like, a photograph sent before with PUT /pictures/{id}. When it is left
 * out, a step of the same words keeps the one it had: an app from before photographs must not erase it.
 */
export const RecipeStepSchema = z
  .object({ text: z.string().trim().min(1).max(MAX_STEP_LENGTH), timerMin: z.number().min(0.25).max(1440).nullable(), pictureId: IdSchema.nullable().optional() })
  .meta({ id: 'RecipeStep' })
export type RecipeStep = z.infer<typeof RecipeStepSchema>

export const RecipeInputSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    ingredients: z
      .array(z.object({ foodId: IdSchema, grams: z.number().min(0.1).max(20_000), measure: orNull(KitchenMeasureSchema) }))
      .min(1)
      .max(60),
    /** In order; empty for a dish somebody only wants to count. */
    steps: z.array(RecipeStepSchema).max(MAX_STEPS),
    /** About how long it takes to make. */
    minutes: z.number().int().min(1).max(2880).nullable(),
    /** What the finished dish weighs; null when nobody weighed it: then what went in. */
    cookedG: z.number().min(1).max(50_000).nullable(),
    servings: z.number().int().min(1).max(50),
    /** The finished dish. Left out, it stays as it is; one that is not there is left out. */
    pictureId: IdSchema.nullable().optional()
  })
  .meta({ id: 'RecipeInput' })
export type RecipeInput = z.infer<typeof RecipeInputSchema>

export const RecipeIngredientSchema = z
  .object({ foodId: IdSchema, name: z.string(), grams: z.number(), measure: orNull(KitchenMeasureSchema), category: z.enum(FOOD_CATEGORIES).nullable() })
  .meta({ id: 'RecipeIngredient' })
export type RecipeIngredient = z.infer<typeof RecipeIngredientSchema>

export const RecipeSchema = z
  .object({
    id: IdSchema,
    name: z.string(),
    /** One that came with the app: everybody has it and nobody changes it. */
    ready: z.boolean(),
    ingredients: z.array(RecipeIngredientSchema),
    steps: z.array(RecipeStepSchema),
    minutes: z.number().int().nullable(),
    cookedG: z.number().nullable(),
    servings: z.number().int(),
    /** The person's photograph of the finished dish: GET /pictures/{id}. */
    pictureId: IdSchema.nullable(),
    /** The dish as a food of its own, found in the search like any other; its serving is one portion. */
    food: FoodSchema,
    /** Some ingredients do not say how much of these they have, so the dish has at least as much as `food` says. A server from before this leaves it out. */
    atLeast: z.array(z.enum(OPTIONAL_MACROS)).optional(),
    /** How good the dish is for health, from its ingredients as they are now; null where too little is known of them. */
    score: orNull(DishScoreSchema)
  })
  .meta({ id: 'Recipe' })
export type Recipe = z.infer<typeof RecipeSchema>

export const RecipeListSchema = z.object({ items: z.array(RecipeSchema) }).meta({ id: 'RecipeList' })

/** A ready-made recipe as it is listed: enough to choose by. */
export const ReadyRecipeSchema = z
  .object({
    id: IdSchema,
    name: z.string(),
    minutes: z.number().int(),
    servings: z.number().int(),
    meals: z.array(MealSlotSchema),
    /** Neither meat nor fish. */
    meatless: z.boolean(),
    ingredients: z.array(z.string()),
    /** One portion. */
    portionG: z.number(),
    kcal: z.number(),
    proteinG: z.number(),
    fatG: z.number(),
    carbsG: z.number(),
    score: orNull(DishScoreSchema)
  })
  .meta({ id: 'ReadyRecipe' })
export type ReadyRecipe = z.infer<typeof ReadyRecipeSchema>

export const ReadyRecipeListSchema = z.object({ items: z.array(ReadyRecipeSchema) }).meta({ id: 'ReadyRecipeList' })

/** What one portion of a proposed dish has, worked out by the app from its ingredients. */
export const ProposedPortionSchema = z.object({ kcal: z.number(), proteinG: z.number(), fatG: z.number(), carbsG: z.number() }).meta({ id: 'ProposedPortion' })

// ---- the score of a dish that is being written ------------------------------------------------

/** What goes into a dish nobody has saved yet, to learn how it would score. */
export const DishToScoreSchema = z
  .object({ ingredients: z.array(z.object({ foodId: IdSchema, grams: z.number().min(0.1).max(20_000) })).min(1).max(60) })
  .meta({ id: 'DishToScore' })
export type DishToScore = z.infer<typeof DishToScoreSchema>

export const DishScoredSchema = z.object({ score: orNull(DishScoreSchema) }).meta({ id: 'DishScored' })

// ---- new recipes out of picked products -------------------------------------------------------

/** How many products may be picked for a meal. */
export const MAX_PICKED = 15
/** How many portions a new recipe may be asked for. */
export const MAX_IDEA_SERVINGS = 12

export const RecipeIdeasInputSchema = z
  .object({
    products: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(120),
            /** The food of the app it is, when that is known: a recipe with it counts what this very product has. */
            foodId: IdSchema.nullable()
          })
          .meta({ id: 'PickedProduct' })
      )
      .min(1)
      .max(MAX_PICKED),
    servings: z.number().int().min(1).max(MAX_IDEA_SERVINGS),
    /** Dishes proposed before, so that others come. */
    without: z.array(z.string().trim().min(1).max(120)).max(30)
  })
  .meta({ id: 'RecipeIdeasInput' })
export type RecipeIdeasInput = z.infer<typeof RecipeIdeasInputSchema>

/** A recipe composed by the model out of foods of the app. It is saved nowhere until the person saves it as their own. */
export const RecipeIdeaSchema = z
  .object({
    name: RecipeInputSchema.shape.name,
    ingredients: z
      .array(
        RecipeIngredientSchema.extend({
          /** The picked product it is, by the name it was sent with; null for what is needed besides. */
          product: z.string().nullable()
        }).meta({ id: 'RecipeIdeaIngredient' })
      )
      .min(1)
      .max(60),
    steps: RecipeInputSchema.shape.steps,
    minutes: RecipeInputSchema.shape.minutes,
    servings: RecipeInputSchema.shape.servings,
    portion: ProposedPortionSchema,
    score: orNull(DishScoreSchema)
  })
  .meta({ id: 'RecipeIdea' })
export type RecipeIdea = z.infer<typeof RecipeIdeaSchema>

export const RecipeIdeaListSchema = z.object({ items: z.array(RecipeIdeaSchema) }).meta({ id: 'RecipeIdeaList' })

// ---- the energy a person really uses ----------------------------------------------------------

export const ExpenditureSchema = z
  .object({
    /** null while there is too little to go by. */
    kcal: z.number().nullable(),
    diaryDays: z.number().int(),
    weighings: z.number().int(),
    eatenKcal: z.number().nullable(),
    perWeekKg: z.number().nullable()
  })
  .meta({ id: 'Expenditure' })
