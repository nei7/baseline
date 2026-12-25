import type { Food, MealPlanDay, MealPlanItem } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { toBuy } from '../../app/utils/buying'
import { averageDay, besideTarget, copyOfDay, planDaysOf, planItemOf, withAmount } from '../../app/utils/meal-plans'

const macros = (kcal: number, proteinG = 10) => ({ kcal, proteinG, fatG: 5, carbsG: 20, fiberG: null, sugarsG: null, satFatG: null, saltG: null })
const item = (id: string, over: Partial<MealPlanItem> = {}): MealPlanItem => ({ id, meal: 'lunch', foodId: 'soup', name: 'Zupa', portions: 1, grams: 400, macros: macros(300), ...over })
const day = (id: string, ...items: MealPlanItem[]): MealPlanDay => ({ id, items })

describe('a meal plan', () => {
  it('is sent with portions or a weight, never with both', () => {
    expect(planDaysOf([day('a', item('1'), item('2', { portions: null, grams: 120 }))])[0]!.items.map(({ portions, grams }) => ({ portions, grams }))).toEqual([
      { portions: 1, grams: null },
      { portions: null, grams: 120 }
    ])
  })

  it('works out what a portion of a dish and a weight of a food have', () => {
    const food = { id: 'x', source: 'recipe', name: 'Soup', namePl: 'Zupa', servingG: 350, ...macros(80) } as Food
    expect(planItemOf(food, { portions: 1.5, grams: null }, 'dinner')).toMatchObject({ name: 'Zupa', meal: 'dinner', portions: 1.5, grams: 525, macros: { kcal: 420 } })
    expect(planItemOf(food, { portions: null, grams: 50 }, 'dinner')).toMatchObject({ portions: null, grams: 50, macros: { kcal: 40 } })
  })

  it('scales what is there to another amount', () => {
    expect(withAmount(item('1'), { portions: 2, grams: null })).toMatchObject({ portions: 2, grams: 800, macros: { kcal: 600 } })
    expect(withAmount(item('1', { portions: null, grams: 120 }), { portions: null, grams: 60 })).toMatchObject({ portions: null, grams: 60, macros: { kcal: 150 } })
  })

  it('takes the average over the days that have something', () => {
    expect(averageDay([day('a', item('1'), item('2')), day('b', item('3')), day('c')])).toMatchObject({ kcal: 450, proteinG: 15 })
    expect(averageDay([day('a')])).toBeNull()
  })

  it('copies a day under ids of its own', () => {
    const from = day('a', item('1'))
    const copy = copyOfDay(from)
    expect(copy.id).not.toBe('a')
    expect(copy.items[0]!.id).not.toBe('1')
    expect(copy.items[0]).toMatchObject({ foodId: 'soup', portions: 1 })
  })

  it('says how a day stands to the target in round numbers', () => {
    expect(besideTarget(1960, 2000)).toEqual({ key: 'near', kcal: 0 })
    expect(besideTarget(1690, 2000)).toEqual({ key: 'under', kcal: 300 })
    expect(besideTarget(2230, 2000)).toEqual({ key: 'over', kcal: 250 })
  })
})

describe('what to buy', () => {
  it('has each food once, in the amount for everybody, without water from the tap', () => {
    const carrot = { foodId: 'c', name: 'Marchew', category: null, grams: 150, measure: { count: 2, unit: 'piece' as const } }
    const rows = toBuy([{ ...carrot, factor: 1 }, { ...carrot, factor: 0.5 }, { foodId: 'w', name: 'Woda z kranu', category: null, grams: 500, measure: null, factor: 1 }])
    expect(rows).toEqual([{ foodId: 'c', name: 'Marchew', category: null, grams: 225, measure: { count: 3, unit: 'piece' } }])
  })
})
