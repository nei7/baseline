/**
 * Nutrition arithmetic: what a portion of a food contains, what a day adds up to, and a starting
 * point for daily targets. Pure functions, used by the API and by the app.
 *
 * What is measurement and what is convention (the app says so where it shows the numbers):
 *  - Resting energy expenditure is estimated by the equation of Mifflin and St Jeor (1990), which
 *    was derived from 498 healthy adults. For one person the true value can differ noticeably.
 *  - The activity factors, the 7700 kcal per kilogram of body weight, the share of fat and the
 *    fibre per 1000 kcal are conventions: reasonable starting points, not findings about a person.
 *  - Protein per kilogram follows Morton et al. (2018), cited in the habit library.
 * Every target is a suggestion the person can change, and none of them is ever shown as a failure.
 */

export const FOOD_CATEGORIES = [
  'vegetables',
  'fruits',
  'dairy_eggs',
  'poultry',
  'beef',
  'pork',
  'lamb_game',
  'sausages',
  'fish',
  'legumes',
  'nuts_seeds',
  'grains',
  'baked',
  'fats_oils',
  'sweets',
  'snacks',
  'beverages',
  'soups_sauces',
  'spices',
  'meals'
] as const
export type FoodCategory = (typeof FOOD_CATEGORIES)[number]

/** Vitamins, minerals and a few other things a food has, each in the unit of NUTRIENT_UNITS, per 100 g. */
export const NUTRIENT_KEYS = [
  'ca',
  'fe',
  'mg',
  'p',
  'k',
  'na',
  'zn',
  'cu',
  'mn',
  'se',
  'vit_a',
  'vit_c',
  'vit_d',
  'vit_e',
  'vit_k',
  'b1',
  'b2',
  'b3',
  'b5',
  'b6',
  'folate',
  'b12',
  'chol',
  'mufa',
  'pufa',
  'caffeine',
  'alcohol',
  'water'
] as const
export type NutrientKey = (typeof NUTRIENT_KEYS)[number]

export const NUTRIENT_UNITS: Record<NutrientKey, 'g' | 'mg' | 'µg'> = {
  ca: 'mg',
  fe: 'mg',
  mg: 'mg',
  p: 'mg',
  k: 'mg',
  na: 'mg',
  zn: 'mg',
  cu: 'mg',
  mn: 'mg',
  se: 'µg',
  vit_a: 'µg',
  vit_c: 'mg',
  vit_d: 'µg',
  vit_e: 'mg',
  vit_k: 'µg',
  b1: 'mg',
  b2: 'mg',
  b3: 'mg',
  b5: 'mg',
  b6: 'mg',
  folate: 'µg',
  b12: 'µg',
  chol: 'mg',
  mufa: 'g',
  pufa: 'g',
  caffeine: 'mg',
  alcohol: 'g',
  water: 'g'
}

export const MEAL_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const
export type MealSlot = (typeof MEAL_SLOTS)[number]

/** Energy and macronutrients. For a food: per 100 g. For a diary entry or a day: for what was eaten. */
export interface Macros {
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
  /** null where a food's label or source does not say. */
  fiberG: number | null
  sugarsG: number | null
  satFatG: number | null
  saltG: number | null
}

/**
 * Rounds the way a person would: 0.35 g in 150 g is 0.525 g and rounds to 0.53, although the
 * computer holds it as 0.52499999999999991. The nudge is far below anything a label prints.
 */
const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor * (1 + Number.EPSILON)) / factor
}

/** What a label or a table may leave out. */
export const OPTIONAL_MACROS = ['fiberG', 'sugarsG', 'satFatG', 'saltG'] as const
export type OptionalMacro = (typeof OPTIONAL_MACROS)[number]

/** What `grams` of a food contain, from its values per 100 g. */
export function portionOf(per100: Macros, grams: number): Macros {
  const share = Math.max(0, grams) / 100
  const scaled = (value: number | null, digits: number) => (value === null ? null : round(value * share, digits))
  return {
    kcal: round(per100.kcal * share, 1),
    proteinG: round(per100.proteinG * share, 2),
    fatG: round(per100.fatG * share, 2),
    carbsG: round(per100.carbsG * share, 2),
    fiberG: scaled(per100.fiberG, 2),
    sugarsG: scaled(per100.sugarsG, 2),
    satFatG: scaled(per100.satFatG, 2),
    saltG: scaled(per100.saltG, 3)
  }
}

/** The same for the vitamins and minerals of a food. */
export function nutrientsOf(per100: Partial<Record<string, number>>, grams: number): Record<string, number> {
  const share = Math.max(0, grams) / 100
  const scaled: Record<string, number> = {}
  for (const [key, value] of Object.entries(per100)) if (typeof value === 'number' && value > 0) scaled[key] = round(value * share, 3)
  return scaled
}

export const NO_MACROS: Macros = { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0, fiberG: 0, sugarsG: 0, satFatG: 0, saltG: 0 }

/**
 * What several entries add up to. A value an entry does not know counts as nothing, so the sums
 * of fibre, sugars, saturated fat and salt are "at least this much".
 */
export function sumMacros(items: readonly Macros[]): Macros {
  const total = { ...NO_MACROS }
  for (const item of items) {
    total.kcal += item.kcal
    total.proteinG += item.proteinG
    total.fatG += item.fatG
    total.carbsG += item.carbsG
    for (const key of OPTIONAL_MACROS) total[key] = (total[key] ?? 0) + (item[key] ?? 0)
  }
  return {
    kcal: round(total.kcal, 1),
    proteinG: round(total.proteinG, 1),
    fatG: round(total.fatG, 1),
    carbsG: round(total.carbsG, 1),
    fiberG: round(total.fiberG ?? 0, 1),
    sugarsG: round(total.sugarsG ?? 0, 1),
    satFatG: round(total.satFatG ?? 0, 1),
    saltG: round(total.saltG ?? 0, 2)
  }
}

export interface Ingredient {
  per100: Macros & { nutrients: Record<string, number> }
  grams: number
}

/**
 * What 100 g of a dish contain, from its ingredients and the weight of the finished dish: water
 * that boils away makes a gram of it richer. A value no ingredient knows stays unknown; one that
 * only some know is "at least this much", as everywhere in the diary.
 */
export function dishPer100(ingredients: readonly Ingredient[], cookedG: number): Macros & { nutrients: Record<string, number> } {
  const all = (pick: (food: Ingredient['per100']) => number | null) => ingredients.reduce((sum, { per100, grams }) => sum + ((pick(per100) ?? 0) * grams) / cookedG, 0)
  const optional = (pick: (food: Ingredient['per100']) => number | null, digits: number) => (ingredients.every(({ per100 }) => pick(per100) === null) ? null : round(all(pick), digits))
  const keys = new Set(ingredients.flatMap(({ per100 }) => Object.keys(per100.nutrients)))
  return {
    kcal: round(all((food) => food.kcal), 1),
    proteinG: round(all((food) => food.proteinG), 2),
    fatG: round(all((food) => food.fatG), 2),
    carbsG: round(all((food) => food.carbsG), 2),
    fiberG: optional((food) => food.fiberG, 2),
    sugarsG: optional((food) => food.sugarsG, 2),
    satFatG: optional((food) => food.satFatG, 2),
    saltG: optional((food) => food.saltG, 3),
    nutrients: Object.fromEntries([...keys].map((key) => [key, round(all((food) => food.nutrients[key] ?? 0), 3)]))
  }
}

/** Energy by the general Atwater factors: 4 kcal per gram of protein and carbohydrate, 9 per gram of fat. */
export const kcalFromMacros = (proteinG: number, fatG: number, carbsG: number): number => round(4 * proteinG + 9 * fatG + 4 * carbsG, 1)

// ---- a starting point for daily targets -------------------------------------------------------

export const ACTIVITY_LEVELS = ['sedentary', 'light', 'moderate', 'high', 'very_high'] as const
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number]

/** Resting energy times this is the day's energy. A convention; the person picks the closest one. */
export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, high: 1.725, very_high: 1.9 }

export const GOALS = ['lose', 'maintain', 'gain'] as const
export type Goal = (typeof GOALS)[number]

/** The fastest change of weight the app will plan for, in percent of body weight per week. */
export const MAX_RATE_PERCENT: Record<Goal, number> = { lose: 1, maintain: 0, gain: 0.5 }

/** The range of protein the app offers, in grams per kilogram of body weight per day. */
export const PROTEIN_PER_KG = { min: 1.6, max: 2.2, default: 1.8 } as const

/** A kilogram of body weight is counted as this much energy. A rough convention. */
export const KCAL_PER_KG = 7700

const FAT_SHARE = 0.275
const FAT_MIN_PER_KG = 0.6
const FIBRE_PER_1000_KCAL = 14

export interface TargetInput {
  sex: 'female' | 'male'
  ageYears: number
  heightCm: number
  weightKg: number
  activity: ActivityLevel
  goal: Goal
  /** How fast to lose or gain, in percent of body weight per week. Ignored for `maintain`. */
  ratePercent: number
  proteinPerKg: number
  /** The day's energy as it came out of the person's own diary and weight, in place of the estimate from activity. */
  measuredKcal?: number | null | undefined
}

/** Resting energy expenditure in kcal per day, by Mifflin and St Jeor (1990). */
export function restingEnergy({ sex, ageYears, heightCm, weightKg }: Pick<TargetInput, 'sex' | 'ageYears' | 'heightCm' | 'weightKg'>): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * ageYears + (sex === 'male' ? 5 : -161)
}

export interface SuggestedTargets {
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
  fiberG: number
  /** Resting energy, and the day's energy at the chosen activity: the two numbers the rest is built on. */
  restingKcal: number
  maintenanceKcal: number
  /** true when the plan asked for less than resting energy and was raised to it. */
  raisedToResting: boolean
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value))

/**
 * Daily targets to start from. Energy is the day's estimated need, moved by the chosen pace and
 * never below resting energy. Protein comes first, then fat, and carbohydrate takes what is left.
 */
export function suggestTargets(input: TargetInput): SuggestedTargets {
  const resting = restingEnergy(input)
  const maintenance = input.measuredKcal ?? resting * ACTIVITY_FACTORS[input.activity]
  const rate = clamp(input.ratePercent, 0, MAX_RATE_PERCENT[input.goal])
  const perDay = ((rate / 100) * input.weightKg * KCAL_PER_KG) / 7
  const wanted = input.goal === 'lose' ? maintenance - perDay : input.goal === 'gain' ? maintenance + perDay : maintenance
  const kcal = Math.round(Math.max(wanted, resting) / 10) * 10

  const proteinG = Math.round(clamp(input.proteinPerKg, PROTEIN_PER_KG.min, PROTEIN_PER_KG.max) * input.weightKg)
  const fatG = Math.round(Math.max((kcal * FAT_SHARE) / 9, FAT_MIN_PER_KG * input.weightKg))
  const carbsG = Math.max(0, Math.round((kcal - 4 * proteinG - 9 * fatG) / 4))

  return {
    kcal,
    proteinG,
    fatG,
    carbsG,
    fiberG: Math.round((kcal / 1000) * FIBRE_PER_1000_KCAL),
    restingKcal: Math.round(resting),
    maintenanceKcal: Math.round(maintenance),
    raisedToResting: wanted < resting
  }
}

// ---- what the person's own numbers say --------------------------------------------------------

/** How long back the energy a person really uses is worked out from, up to yesterday: today is not over. */
export const EXPENDITURE_DAYS = 28
const LEAST_DIARY_DAYS = 20
const LEAST_WEIGHINGS = 6
const LEAST_WEIGHING_SPAN = 21

export interface Expenditure {
  /** Energy used a day, to the nearest 50 kcal; null while there is too little to go by. */
  kcal: number | null
  diaryDays: number
  weighings: number
  /** Average energy written down a day. */
  eatenKcal: number | null
  /** Change of body weight per week over the same days. */
  perWeekKg: number | null
}

/**
 * The energy a person uses, from what they ate and what their weight did meanwhile: what was
 * eaten and not found back as weight was used. It is only as good as the diary. Days without
 * entries are taken to be like the others, and everything not written down makes it too low.
 * `diary` and `weighings` hold the days before `today`, in order.
 */
export function measuredExpenditure(diary: readonly { date: string, kcal: number }[], weighings: readonly { date: string, value: number }[], pace: number | null): Expenditure {
  const eaten = diary.length > 0 ? diary.reduce((sum, day) => sum + day.kcal, 0) / diary.length : null
  const [first] = weighings
  const last = weighings.at(-1)
  const span = first && last ? (Date.parse(last.date) - Date.parse(first.date)) / 86_400_000 : 0
  const enough = eaten !== null && pace !== null && diary.length >= LEAST_DIARY_DAYS && weighings.length >= LEAST_WEIGHINGS && span >= LEAST_WEIGHING_SPAN
  return {
    kcal: enough ? Math.round((eaten - (pace * KCAL_PER_KG) / 7) / 50) * 50 : null,
    diaryDays: diary.length,
    weighings: weighings.length,
    eatenKcal: eaten === null ? null : Math.round(eaten),
    perWeekKg: pace === null ? null : round(pace, 2)
  }
}

/** Whole years between a date of birth and a day, both as YYYY-MM-DD. */
export function ageOn(birthDate: string, today: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number) as [number, number, number]
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number]
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0)
}
