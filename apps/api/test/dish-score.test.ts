/** How good a dish is for health: counted from what goes into it, as one food (src/nutrition/dish-score.ts). */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type DishScore, type Macros, readIngredients } from '@baseline/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { foods } from '../src/db/schema'
import { type CatalogFood, catalogFoodId, foodCatalog } from '../src/nutrition/catalog'
import { CATALOGUE_WORDS } from '../src/nutrition/catalogue-words'
import { knownAs } from '../src/nutrition/composition'
import { toldOf } from '../src/nutrition/dish-parts'
import { LEAST_KNOWN, dishScore, scoreOfFoods } from '../src/nutrition/dish-score'
import { additiveKinds, additivesIn } from '../src/nutrition/food-processing'
import { type ScoredFood, foodScore, mixScore } from '../src/nutrition/food-score'
import { replaceProductCatalog } from '../src/nutrition/product-catalog'
import { shopFoodId } from '../src/nutrition/shop-foods'
import { type ShopProduct, keyOf, useShopProductsIn, writeShopProducts } from '../src/products/file'
import { knownOf } from '../src/products/known'
import { PRODUCTS } from './setup/products'
import { shopProduct } from './setup/shop-products'

type FoodRow = typeof foods.$inferSelect

const catalog = foodCatalog().foods
const AT = new Date('2026-12-23T12:00:00Z')
const rowOf = (food: CatalogFood): FoodRow => ({ ...food, id: catalogFoodId(food), userId: null, sourceId: food.ndb, brand: null, barcode: null, servingLabel: null, servingG: null, searchText: '', deletedAt: null, createdAt: AT, updatedAt: AT })
/** A food of the catalogue by its Polish name. */
const named = (name: string): FoodRow => {
  const food = catalog.find((entry) => entry.namePl === name)
  if (!food) throw new Error(`no "${name}" in the catalogue`)
  return rowOf(food)
}
const dish = (...lines: [string | FoodRow, number][]): DishScore | null => scoreOfFoods(lines.map(([food, grams]) => ({ food: typeof food === 'string' ? named(food) : food, grams })))

const label = (kcal: number, proteinG: number, fatG: number, carbsG: number, rest: Partial<Macros> = {}): Macros => ({ kcal, proteinG, fatG, carbsG, fiberG: null, sugarsG: null, satFatG: null, saltG: null, ...rest })
/** Products of a shop, as its site describes them. */
const PASTA = shopProduct({ id: '21000001', name: 'Makaron pełnoziarnisty świderki', category: 'grains', aisle: 'dry', amount: 500, unit: 'g', per100: label(340, 13, 2.5, 62, { fiberG: 9, sugarsG: 3, satFatG: 0.5, saltG: 0.01 }), ingredients: 'mąka pełnoziarnista z pszenicy durum 100 %' })
const SAUCE = shopProduct({ id: '21000002', name: 'Sos słodko-pikantny', category: 'soups_sauces', aisle: 'dry', amount: 250, unit: 'ml', per100: label(180, 0.5, 0.2, 43, { sugarsG: 38, saltG: 2.5 }), ingredients: 'cukier, woda, papryka chili 10 %, ocet, sól, wzmacniacz smaku: glutaminian monosodowy, aromat, barwnik: ekstrakt z papryki' })
const SYRUP = shopProduct({ id: '21000003', name: 'Syrop malinowy', category: 'sweets', aisle: 'sweets', amount: 400, unit: 'ml', per100: label(280, 0, 0, 70, { sugarsG: 68, saltG: 0 }), ingredients: 'syrop glukozowo-fruktozowy, woda, sok malinowy 5 %, aromat, barwnik: antocyjany' })
const CUBE = shopProduct({ id: '21000004', name: 'Kostka rosołowa drobiowa', category: 'spices', aisle: 'dry', amount: 60, unit: 'g', per100: label(240, 6, 14, 22, { sugarsG: 4, satFatG: 8, saltG: 52 }), ingredients: 'sól, tłuszcz palmowy, skrobia, wzmacniacz smaku: glutaminian monosodowy, cukier, tłuszcz z kurczaka 2 %, aromat, natka pietruszki' })
/** The same nuts twice: ground, and ground with something only a factory adds. */
const NUTS = shopProduct({ id: '21000005', name: 'Pasta z orzechów arachidowych 100 %', category: 'nuts_seeds', aisle: 'dry', amount: 350, unit: 'g', per100: label(610, 26, 50, 12, { fiberG: 8, sugarsG: 5, satFatG: 7, saltG: 0.01 }), ingredients: 'orzechy arachidowe 100 %' })
const NUTS_MADE = shopProduct({ ...NUTS, id: '21000006', name: 'Pasta z orzechów arachidowych gładka', ingredients: 'orzechy arachidowe 99 %, emulgator: lecytyny' })
const SHELF = [PASTA, SAUCE, SYRUP, CUBE, NUTS, NUTS_MADE]
const shopRow = (product: ShopProduct): FoodRow => ({ id: shopFoodId(product), userId: null, source: product.chain.toLowerCase(), sourceId: product.id, name: product.name, namePl: null, brand: product.brand, category: product.category, ...product.per100!, nutrients: {}, servingLabel: null, servingG: null, barcode: null, searchText: '', deletedAt: null, createdAt: AT, updatedAt: AT })

let folder: string
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'dish-score-'))
  useShopProductsIn(folder)
  replaceProductCatalog(PRODUCTS)
  writeShopProducts({ asOf: '2026-12-23', busyUntil: null, products: SHELF })
})
afterAll(() => {
  useShopProductsIn(null)
  replaceProductCatalog(null)
  rmSync(folder, { recursive: true, force: true })
})

const SOUP: [string, number][] = [['Soczewica czerwona, sucha', 200], ['Marchew, surowa', 150], ['Cebula, surowa', 80], ['Oliwa z oliwek', 15], ['Woda z kranu', 1200]]

describe('a dish', () => {
  it('is one food: the amounts count, and not how much of it there is', () => {
    const soup = dish(...SOUP)!
    expect(soup.value).toBeGreaterThanOrEqual(70)
    expect(soup).toMatchObject({ basis: 'counted', industrial: [], leftOut: [] })
    expect(dish(...SOUP.map(([name, grams]): [string, number] => [name, grams * 3]))).toEqual(soup)
    // The score is of 100 kcal, and water has none: a thinner soup is the same soup, but for the little that is in tap water.
    expect(Math.abs(dish(...SOUP.filter(([name]) => name !== 'Woda z kranu'))!.value - soup.value)).toBeLessThanOrEqual(1)
    // Two lines of one food are one ingredient.
    const twice = dish(['Soczewica czerwona, sucha', 120], ...SOUP.slice(1), ['Soczewica czerwona, sucha', 80])!
    expect(twice).toEqual(soup)
  })

  it('of one product scores as the product does', () => {
    for (const product of [PASTA, SAUCE, SYRUP]) {
      const { score } = knownOf(keyOf(product), product)
      expect(score, product.name).not.toBeNull()
      expect(dish([shopRow(product), 80]), product.name).toMatchObject({ value: score!.value, raises: score!.raises, lowers: score!.lowers, industrial: score!.industrial, basis: score!.basis })
    }
  })

  it('is scored as a whole, and not as the middle of what goes into it', () => {
    const [rice, broccoli] = [dish(['Ryż biały długoziarnisty, suchy', 100])!, dish(['Brokuły, surowe', 100])!]
    const both = dish(['Ryż biały długoziarnisty, suchy', 100], ['Brokuły, surowe', 100])!
    expect(broccoli.value).toBeGreaterThan(rice.value + 40)
    // Of the energy, broccoli gives a twelfth: the dish is rice with something green.
    expect(both.value).toBeGreaterThan(rice.value)
    expect(both.value).toBeLessThan((rice.value + broccoli.value) / 2 - 5)
  })

  it('is in the group of NOVA of its ingredients, by their energy', () => {
    const alone = (product: ShopProduct) => dish([shopRow(product), 100])!
    // By itself, what a factory made scores a fifth of the scale lower.
    expect(alone(NUTS_MADE)).toMatchObject({ industrial: ['lecytyny'] })
    expect(alone(NUTS).value - alone(NUTS_MADE).value).toBeGreaterThan(15)
    // A spoon of it does not make a pot of lentils ultra-processed, though the screen says what is in it.
    const withSpoon = (product: ShopProduct) => dish(...SOUP, [shopRow(product), 5])!
    expect(withSpoon(NUTS).value - withSpoon(NUTS_MADE).value).toBeLessThanOrEqual(1)
    expect(withSpoon(NUTS_MADE).industrial).toEqual(['lecytyny'])
    // With half of the energy from it, the dish is half way between the first group and the fourth: lower, and far from ultra-processed.
    const lentils = named('Soczewica czerwona, sucha')
    const half = (product: ShopProduct) => dish([lentils, 200], [shopRow(product), (lentils.kcal * 200) / product.per100!.kcal])!
    const between = half(NUTS).value - half(NUTS_MADE).value
    expect(between).toBeGreaterThanOrEqual(2)
    expect(between).toBeLessThanOrEqual(6)
  })

  it('has every kind of additive once, whichever ingredients bring it', () => {
    const [sauce, syrup] = [readIngredients(SAUCE.ingredients!), readIngredients(SYRUP.ingredients!)]
    expect(additivesIn(sauce)).toBe(additiveKinds(sauce).length)
    // Flavours and colours are one kind, in both; glutamate and the syrup are two more.
    expect(additiveKinds(sauce)).toEqual([0, 4])
    expect(additiveKinds(syrup)).toEqual([0, 3])
    expect(new Set([...additiveKinds(sauce), ...additiveKinds(syrup)]).size).toBe(3)
  })

  it('counts the salt of what has no score of its own', () => {
    expect(knownOf(keyOf(CUBE), CUBE).score).toBeNull()
    const soup = dish(...SOUP)!
    const salted = dish(...SOUP, [shopRow(CUBE), 20])!
    expect(salted.value).toBeLessThan(soup.value)
    expect(salted.lowers).toContain('salt')
    expect(salted.loweredBy).toEqual(['Kostka rosołowa drobiowa'])
  })

  it('has no score when too little of it is known, and names what it left out', () => {
    const cookies = named('Ciastka maślane')
    expect(toldOf(cookies)).toBeNull()
    // Nearly all of the energy from something nobody knows.
    expect(dish([cookies, 100], ['Brokuły, surowe', 100])).toBeNull()
    expect(dish([cookies, 100])).toBeNull()
    // A tenth of it: a score, called an estimate, with the name of what is missing.
    const soup = dish(...SOUP)!
    const withCookies = dish(...SOUP, [cookies, 20])!
    expect(withCookies).toMatchObject({ value: soup.value, basis: 'estimated', leftOut: ['Ciastka maślane'] })
    expect(withCookies.raisedBy.concat(withCookies.loweredBy)).not.toContain('Ciastka maślane')
    // Next to nothing: left out without a word.
    expect(dish(...SOUP, ['Proszek do pieczenia', 4])).toEqual(soup)
    // Right at the edge.
    const known = (SOUP[0]![1] * named(SOUP[0]![0]).kcal) / 100
    const unknownGrams = (grams: number) => dish(SOUP[0]!, [cookies, grams])
    const edge = ((known / LEAST_KNOWN - known) * 100) / cookies.kcal
    expect(unknownGrams(edge * 0.98)).not.toBeNull()
    expect(unknownGrams(edge * 1.02)).toBeNull()
  })

  it('has no score when a food of it is gone, or when it has no energy', () => {
    const lentils = named('Soczewica czerwona, sucha')
    const part = { grams: 200, kcal: lentils.kcal * 2, told: toldOf(lentils) }
    expect(dishScore([{ name: 'Soczewica', parts: [part] }])).not.toBeNull()
    expect(dishScore([{ name: 'Soczewica', parts: [part] }, { name: 'Coś', parts: [{ grams: 5, kcal: null, told: null }] }])).toBeNull()
    expect(dish(['Woda z kranu', 500], ['Sól kuchenna jodowana', 3])).toBeNull()
    expect(dishScore([])).toBeNull()
  })

  it('names the ingredients it would score lower and higher without', () => {
    const lines: [string, number][] = [['Makaron spaghetti, suchy', 320], ['Wołowina mielona 10% tłuszczu, surowa', 400], ['Pomidory krojone z puszki', 800], ['Marchew, surowa', 150], ['Oliwa z oliwek', 20], ['Sól kuchenna jodowana', 6], ['Woda z kranu', 100]]
    const whole = dish(...lines)!
    // The strongest first.
    expect(whole).toMatchObject({ raisedBy: ['Pomidory krojone z puszki', 'Marchew, surowa', 'Oliwa z oliwek'], loweredBy: ['Wołowina mielona 10% tłuszczu, surowa', 'Makaron spaghetti, suchy', 'Sól kuchenna jodowana'] })
    for (const names of [whole.raisedBy, whole.loweredBy]) expect(names.length).toBeLessThanOrEqual(3)
    expect(whole.raisedBy.filter((name) => whole.loweredBy.includes(name))).toEqual([])
    // What the words say is what happens.
    const without = (name: string) => dish(...lines.filter(([its]) => its !== name))!.value
    for (const name of whole.loweredBy) expect(without(name), name).toBeGreaterThan(whole.value)
    for (const name of whole.raisedBy) expect(without(name), name).toBeLessThan(whole.value)
    // What changes it by less than two points has no word: water changes nothing at all.
    expect(whole.raisedBy.concat(whole.loweredBy)).not.toContain('Woda z kranu')
    // A dish of one thing has nothing to compare it with.
    expect(dish(['Brokuły, surowe', 300])).toMatchObject({ raisedBy: [], loweredBy: [] })
  })
})

describe('the score of a mixture', () => {
  const food: ScoredFood = { per100: toldOf(named('Soczewica czerwona, sucha'))!.brought.composition, groups: { legume: 1 }, processing: 1, additives: 0, dairy: false, fried: false, fermented: 0, nitrites: 0 }

  it('is that of a food where the mixture is one', () => {
    for (const processing of [1, 2, 3, 4] as const) {
      for (const fried of [false, true]) {
        const one = foodScore({ ...food, processing, fried })!
        expect(mixScore({ ...food, nova: processing, fried: fried ? 1 : 0 })).toEqual(one)
        expect(one.value).toBe(Math.round(one.exact))
      }
    }
  })

  it('lies on the line between two groups of NOVA, as the authors score a mixed dish, and between fried and not', () => {
    const at = (nova: number, fried = 0) => mixScore({ ...food, per100: { ...food.per100, sodium: 600, satFat: 6 }, groups: {}, nova, fried })!.exact
    for (const below of [1, 2, 3]) expect(at(below + 0.5), String(below)).toBeCloseTo((at(below) + at(below + 1)) / 2, 5)
    expect(at(3.25)).toBeCloseTo(at(3) + (at(4) - at(3)) / 4, 5)
    // Two thirds of the energy from the fourth group and the rest from the first is the third group, not below it.
    expect(at((2 * 4 + 1) / 3)).toBeCloseTo(at(3), 5)
    expect(at(1, 0.5)).toBeCloseTo((at(1) + at(1, 1)) / 2, 5)
    expect(at(1, 1)).toBeLessThan(at(1))
  })
})

describe('a food of the catalogue', () => {
  const polish = catalog.filter((food) => food.namePl !== null)
  const brought = (name: string) => toldOf(named(name))!.brought

  it('is known by its Polish name, but for the few that are dishes of a factory', () => {
    const unknown = polish.filter((food) => toldOf(rowOf(food)) === null).map((food) => food.namePl)
    expect(unknown.toSorted()).toEqual([
      'Chipsy ziemniaczane solone',
      'Ciastka maślane',
      'Ciastka owsiane z rodzynkami',
      'Cola',
      'Fasola pieczona wegetariańska, z puszki',
      'Fasola pieczona z wieprzowiną, z puszki',
      'Jogurt grecki truskawkowy 0%',
      'Jogurt owocowy niskotłuszczowy',
      'Krążki cebulowe panierowane, pieczone',
      'Lody waniliowe',
      'Pizza z serem, mrożona, upieczona',
      'Proszek do pieczenia',
      'Rosół z makaronem (zupa z puszki)',
      'Soda oczyszczona',
      'Sos ranch',
      'Sos włoski do sałatek'
    ])
  })

  it('has every word it is read by in the table, and every such food in the catalogue', () => {
    const numbers = new Set(catalog.map((food) => food.ndb))
    for (const [number, as] of Object.entries(CATALOGUE_WORDS)) {
      expect(numbers.has(number), number).toBe(true)
      if (as !== null) expect(knownAs(typeof as === 'string' ? as : as.words), `${number}: ${typeof as === 'string' ? as : as.words}`).not.toBeNull()
    }
  })

  it('is the thing its name says, also where a word of it means something else', () => {
    expect(brought('Chleb żytni')).toMatchObject({ processing: 3 })
    expect(brought('Chleb żytni').groups.refinedGrain).toBeGreaterThan(2)
    expect(brought('Chleb pszenny pełnoziarnisty').groups).toMatchObject({ wholeGrain: expect.closeTo(3, 0) as number })
    expect(brought('Chleb pszenny pełnoziarnisty').groups.refinedGrain ?? 0).toBe(0)
    expect(brought('Mleko kokosowe z puszki')).toMatchObject({ milk: 0 })
    expect(brought('Masło migdałowe')).toMatchObject({ milk: 0 })
    expect(brought('Masło migdałowe').groups.nuts).toBeGreaterThan(3)
    expect(brought('Sałata liściasta zielona, surowa').groups).toMatchObject({ vegetable: expect.any(Number) as number })
    expect(brought('Sałata liściasta zielona, surowa').groups.refinedGrain ?? 0).toBe(0)
    expect(brought('Dynia makaronowa, surowa').groups.refinedGrain ?? 0).toBe(0)
    expect(brought('Por, surowy').groups.vegetable).toBeGreaterThan(0)
    expect(brought('Bekon smażony')).toMatchObject({ nitrites: 1, fried: true, processing: 3 })
    expect(brought('Szynka gotowana w plastrach')).toMatchObject({ nitrites: 1, processing: 3 })
    expect(brought('Olej kokosowy').groups.plantOil ?? 0).toBe(0)
  })

  it('has its own values, and of the thing of the table only what its row lacks', () => {
    const row = named('Brokuły, surowe')
    const { composition } = toldOf(row)!.brought
    expect(composition).toMatchObject({ kcal: row.kcal, protein: row.proteinG, fibre: row.fiberG, vitaminC: row.nutrients.vit_c, potassium: row.nutrients.k })
    expect(composition.carotenoids).toBeGreaterThan(0)
    // Salt in the row is sodium in the score.
    expect(toldOf(named('Sól kuchenna jodowana'))!.brought.composition.sodium).toBeGreaterThan(35000)
  })

  it('holds as much of its kind as there is of it: cooked rice a third of dry rice, and no more meat than its weight', () => {
    for (const [group, dry, cooked] of [['wholeGrain', 'Ryż brązowy długoziarnisty, suchy', 'Ryż brązowy, gotowany'], ['legume', 'Soczewica, sucha', 'Soczewica, gotowana']] as const) {
      const less = brought(cooked).groups[group]! / brought(dry).groups[group]!
      expect(less, cooked).toBeGreaterThan(0.25)
      expect(less, cooked).toBeLessThan(0.45)
    }
    const most: Record<string, number> = { redMeat: 3.53, curedMeat: 3.53, poultry: 3.53, seafood: 3.53, nuts: 7.05 }
    const over = polish.flatMap((food) => {
      const told = toldOf(rowOf(food))
      return Object.entries(told?.brought.groups ?? {}).filter(([key, value]) => value > (most[key] ?? Infinity)).map(([key, value]) => `${food.namePl}: ${key} ${value}`)
    })
    expect(over).toEqual([])
  })

  it('loses nothing for refined grain when it goes into the pot, and does when it is flour, bread or puffed', () => {
    for (const name of ['Ryż biały długoziarnisty, suchy', 'Ryż biały, gotowany', 'Kasza jęczmienna perłowa, sucha', 'Kuskus, suchy', 'Kuskus, gotowany', 'Makaron spaghetti, suchy', 'Makaron, gotowany', 'Makaron jajeczny, suchy']) expect(brought(name).groups.refinedGrain ?? 0, name).toBe(0)
    for (const name of ['Mąka pszenna uniwersalna', 'Mąka ryżowa biała', 'Ryż dmuchany', 'Chleb żytni']) expect(brought(name).groups.refinedGrain, name).toBeGreaterThan(2)
    // Whole grain counts for it whichever way it is eaten.
    for (const name of ['Ryż brązowy długoziarnisty, suchy', 'Kasza gryczana palona, sucha', 'Makaron spaghetti pełnoziarnisty, suchy', 'Płatki owsiane górskie, suche']) expect(brought(name).groups.wholeGrain, name).toBeGreaterThan(3)
  })

  it('has the vitamins of its row, and says which of them nobody has measured', () => {
    const { composition, unknown } = brought('Kasza gryczana palona, sucha')
    expect(composition.magnesium).toBeGreaterThan(200)
    expect(unknown.magnesium).toBe(0)
    // A plant has none of these two, though nobody wrote it down.
    expect([composition.vitaminD, composition.vitaminB12, unknown.vitaminD, unknown.vitaminB12]).toEqual([0, 0, 0, 0])
  })

  it('has nothing of what American mills and dairies add', () => {
    const flour = named('Mąka pszenna uniwersalna').nutrients
    // The law there asks for 4.4 mg of iron and 154 µg of folic acid in 100 g (21 CFR 137.165); the grain itself leaves a quarter of that.
    expect(flour.fe).toBeLessThan(2)
    expect(flour.b1).toBeLessThan(0.2)
    expect(flour.folate).toBeLessThan(60)
    expect(named('Makaron spaghetti, suchy').nutrients.fe).toBeLessThan(2.5)
    expect(named('Ryż biały długoziarnisty, suchy').nutrients.fe).toBeLessThan(1.5)
  })

  it('without a Polish name is known where the table has its number', () => {
    const english = catalog.filter((food) => food.namePl === null)
    const known = english.filter((food) => toldOf(rowOf(food)) !== null)
    expect(known.length).toBeGreaterThan(100)
    expect(known.length).toBeLessThan(english.length / 10)
  })
})
