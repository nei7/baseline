import { type Food, type Macros, MEAL_SLOTS, type MealPlan, type MealPlanDay, type MealPlanDayInput, type MealPlanInput, type MealPlanItem, type MealSlot, newId, portionOf, sumMacros } from '@baseline/shared'

/**
 * A meal plan as this device has it. Only the server can score: after a change here there is no score
 * until it answers, which is something else than a plan too little is known of (null).
 */
export type KeptPlan = Omit<MealPlan, 'score'> & { score?: MealPlan['score'] }

/** How much of something: a dish by its portions, anything else by its weight. */
export type PlanAmount = { portions: number, grams: null } | { portions: null, grams: number }

/** What the server takes: what is in an item and how much it weighs, it works out itself. */
export const planDaysOf = (days: readonly MealPlanDay[]): MealPlanDayInput[] =>
  days.map(({ id, items }) => ({
    id,
    items: items.map(({ id, meal, foodId, portions, grams }) => ({ id, meal, foodId, portions, grams: portions === null ? grams : null }))
  }))

export const planInputOf = ({ rev, name, days }: KeptPlan): MealPlanInput => ({ rev, name, days: planDaysOf(days) })

export const emptyDay = (): MealPlanDay => ({ id: newId(), items: [] })
export const copyOfDay = ({ items }: MealPlanDay): MealPlanDay => ({ id: newId(), items: items.map(item => ({ ...item, id: newId() })) })

const round1 = (value: number) => Math.round(value * 10) / 10

/** A food put into a meal, with its numbers worked out like on the server. */
export function planItemOf(food: Food, amount: PlanAmount, meal: MealSlot): MealPlanItem {
  const grams = amount.grams ?? round1(amount.portions * (food.servingG ?? 100))
  return { id: newId(), meal, foodId: food.id, name: food.namePl ?? food.name, portions: amount.portions, grams, macros: portionOf(food, grams) }
}

/** The same with another amount: its own numbers are scaled until the server answers with the food's. */
export function withAmount(item: MealPlanItem, amount: PlanAmount): MealPlanItem {
  const factor = amount.portions !== null && item.portions !== null ? amount.portions / item.portions : (amount.grams ?? item.grams) / item.grams
  return { ...item, portions: amount.portions, grams: round1(item.grams * factor), macros: portionOf(item.macros, factor * 100) }
}

/** The meals of a day in their order, the empty ones too. */
export const mealsOfDay = ({ items }: MealPlanDay) => MEAL_SLOTS.map(meal => ({ meal, items: items.filter(item => item.meal === meal) }))

export const totalsOf = (items: readonly MealPlanItem[]): Macros => sumMacros(items.map(({ macros }) => macros))

/** What a day brings on average: days that are still empty do not count. */
export function averageDay(days: readonly MealPlanDay[]): Macros | null {
  const filled = days.filter(({ items }) => items.length > 0)
  return filled.length === 0 ? null : portionOf(totalsOf(filled.flatMap(({ items }) => items)), 100 / filled.length)
}

/** Closer than this to a target is at the target: no recipe is weighed out better. */
const CLOSE = 0.05

/** How the energy of a planned day stands to the target, in round numbers: a plan is no measurement. */
export function besideTarget(kcal: number, target: number): { key: 'near' | 'under' | 'over', kcal: number } {
  const off = kcal - target
  if (Math.abs(off) <= CLOSE * target) return { key: 'near', kcal: 0 }
  return { key: off < 0 ? 'under' : 'over', kcal: Math.max(50, Math.round(Math.abs(off) / 50) * 50) }
}
