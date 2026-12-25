import { type FoodCategory, type Measure, TAP_WATER, type WantedFood, addToShopping, kitchenName, newId, scaleAmount } from '@baseline/shared'

interface Line { foodId: string, name: string, category: FoodCategory | null, grams: number, measure: Measure | null, factor: number }

/** What has to be bought for the ingredients: each food once, called as in a kitchen, and no water from the tap. */
export function toBuy(lines: readonly Line[]): WantedFood[] {
  const wanted = lines
    .filter(({ name }) => name !== TAP_WATER)
    .map(({ foodId, name, category, grams, measure, factor }) => ({ foodId, category, name: kitchenName(name), ...scaleAmount({ grams, measure }, factor) }))
  return addToShopping([], wanted, newId).map(({ foodId, name, category, grams, measure }) => ({ foodId: foodId!, name, category, grams: grams!, measure }))
}
