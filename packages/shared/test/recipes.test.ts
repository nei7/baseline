import { describe, expect, it } from 'vitest'
import { FOOD_CATEGORIES, type ShoppingEntry, type WantedFood, AISLES, addToShopping, aisleOf, kitchenName, scaleAmount, splitSteps, stepLines } from '../src'

describe('scaleAmount', () => {
  it('leaves the recipe itself exactly as it was written', () => {
    expect(scaleAmount({ grams: 137.3, measure: { count: 1.3, unit: 'cup' } }, 1)).toEqual({ grams: 137.3, measure: { count: 1.3, unit: 'cup' } })
  })

  it('rounds to what a kitchen scale and a spoon can do', () => {
    expect(scaleAmount({ grams: 250, measure: null }, 1 / 3)).toEqual({ grams: 83, measure: null })
    expect(scaleAmount({ grams: 250, measure: null }, 1.5)).toEqual({ grams: 375, measure: null })
    expect(scaleAmount({ grams: 333, measure: null }, 2)).toEqual({ grams: 665, measure: null })
    expect(scaleAmount({ grams: 5, measure: { count: 1, unit: 'tsp' } }, 0.5)).toEqual({ grams: 2.5, measure: { count: 0.5, unit: 'tsp' } })
    expect(scaleAmount({ grams: 220, measure: { count: 4, unit: 'piece' } }, 1.5)).toEqual({ grams: 330, measure: { count: 6, unit: 'piece' } })
  })

  it('never scales something down to nothing', () => {
    expect(scaleAmount({ grams: 0.5, measure: { count: 1, unit: 'pinch' } }, 0.1)).toEqual({ grams: 0.5, measure: { count: 0.25, unit: 'pinch' } })
  })
})

describe('kitchenName', () => {
  it('drops the state the numbers are for, and nothing else', () => {
    expect(kitchenName('Marchew, surowa')).toBe('Marchew')
    expect(kitchenName('Pierś z kurczaka bez skóry, surowa')).toBe('Pierś z kurczaka bez skóry')
    expect(kitchenName('Kasza bulgur, sucha')).toBe('Kasza bulgur')
    expect(kitchenName('Ciecierzyca z puszki, odsączona')).toBe('Ciecierzyca z puszki')
    expect(kitchenName('Natka pietruszki, świeża')).toBe('Natka pietruszki')
    // Cooked is not what one buys: that has to stay visible.
    expect(kitchenName('Ryż biały, gotowany')).toBe('Ryż biały, gotowany')
    expect(kitchenName('Surowa marchew')).toBe('Surowa marchew')
  })
})

describe('splitSteps', () => {
  it('makes one step of a line, without the numbers and bullets', () => {
    expect(splitSteps('1. Pokrój cebulę.\n2) Podsmaż ją.\r\n\n- Dodaj pomidory.\n• Gotuj 10 minut.')).toEqual(['Pokrój cebulę.', 'Podsmaż ją.', 'Dodaj pomidory.', 'Gotuj 10 minut.'])
    expect(splitSteps('Krok 1\nPokrój cebulę.\nKrok 2: Podsmaż ją.')).toEqual(['Pokrój cebulę.', 'Podsmaż ją.'])
  })

  it('does not take an amount for a number of a step', () => {
    expect(splitSteps('1.5 łyżki cukru wymieszaj z mąką.\n200 g mąki przesiej.')).toEqual(['1.5 łyżki cukru wymieszaj z mąką.', '200 g mąki przesiej.'])
  })

  it('finds nothing in nothing', () => {
    expect(splitSteps('  \n\n')).toEqual([])
  })

  it('cuts a step that is too long, which its lines alone do not', () => {
    const long = `1. ${'a'.repeat(1010)}`
    expect(splitSteps(long)[0]).toHaveLength(1000)
    expect(stepLines(long)[0]).toHaveLength(1010)
  })
})

describe('the shopping list', () => {
  const onion: WantedFood = { foodId: 'onion', name: 'Cebula', category: 'vegetables', grams: 100, measure: { count: 1, unit: 'piece' } }
  const item = (extra: Partial<ShoppingEntry> = {}) => ({ id: 'row', foodId: 'onion', name: 'Cebula', category: 'vegetables' as const, grams: 200, measure: { count: 2, unit: 'piece' as const }, done: false, ...extra })
  const ids = () => {
    let n = 0
    return () => `new-${++n}`
  }

  it('has a place in the shop for every category, and one for what has none', () => {
    for (const category of FOOD_CATEGORIES) expect(AISLES).toContain(aisleOf({ name: 'Cebula', category }))
    expect(aisleOf({ name: 'Papier', category: null })).toBe('other')
  })

  it('sends tins, jars and frozen food to shelves of their own', () => {
    expect(aisleOf({ name: 'Pomidory krojone z puszki', category: 'vegetables' })).toBe('canned')
    expect(aisleOf({ name: 'Tuńczyk w oleju z puszki, odsączony', category: 'fish' })).toBe('canned')
    expect(aisleOf({ name: 'Kapary ze słoika', category: 'vegetables' })).toBe('canned')
    expect(aisleOf({ name: 'Maliny mrożone', category: 'fruits' })).toBe('frozen')
    expect(aisleOf({ name: 'Pomidory suszone', category: 'vegetables' })).toBe('produce')
  })

  it('adds to what still waits to be bought, and says only what changed', () => {
    const other = item({ foodId: null, name: 'Papier' })
    expect(addToShopping([{ ...other, id: 'paper' }, item()], [onion], ids())).toEqual([{ ...item(), grams: 300, measure: { count: 3, unit: 'piece' } }])
  })

  it('lists a food again when the first one is already in the basket', () => {
    expect(addToShopping([item({ done: true })], [onion], ids())).toEqual([{ id: 'new-1', foodId: 'onion', name: 'Cebula', category: 'vegetables', grams: 100, measure: { count: 1, unit: 'piece' }, done: false }])
  })

  it('counts a food named twice in one recipe together', () => {
    expect(addToShopping([], [onion, { ...onion, grams: 50, measure: { count: 0.5, unit: 'piece' } }], ids())).toMatchObject([{ id: 'new-1', grams: 150, measure: { count: 1.5, unit: 'piece' } }])
  })

  it('keeps the weight alone when the measures differ', () => {
    expect(addToShopping([item()], [{ ...onion, measure: null }], ids())).toMatchObject([{ grams: 300, measure: null }])
    expect(addToShopping([item({ measure: null })], [onion], ids())).toMatchObject([{ grams: 300, measure: null }])
    expect(addToShopping([item()], [{ ...onion, measure: { count: 1, unit: 'handful' } }], ids())).toMatchObject([{ grams: 300, measure: null }])
  })
})
