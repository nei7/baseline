/**
 * Builds data/ingredient-catalog.json: what 100 g of the ingredients in src/nutrition/ingredient-table.ts
 * has, from one download of USDA FoodData Central (https://fdc.nal.usda.gov/download-datasets),
 * "SR Legacy" as JSON.
 *
 *   pnpm --filter @baseline/api catalog:ingredients <sr_legacy.json>
 *
 * The data are in the public domain (CC0 1.0); USDA asks to be named as the source:
 * U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.
 *
 * It keeps more than data/food-catalog.json does (choline, the two fatty acids of fish oil and the
 * carotenoids), as the rating of food counts them, and only the foods of the table. A value nobody
 * has measured is null, and what American makers add to bread and milk is not in them
 * (without-additions.ts). Run it again when a number is added there. The result is committed.
 */
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { COMPOSITION_KEYS, type CompositionKey, type IngredientCatalog } from '../src/nutrition/composition'
import { INGREDIENTS } from '../src/nutrition/ingredient-table'
import { type Amounts, withoutAdditions } from './without-additions'

interface Upstream {
  description: string
  ndbNumber: number | string
  foodNutrients?: { amount?: number, nutrient?: { number?: string } }[]
}

/** FoodData Central nutrient numbers; where there are several, they are added up. */
const NUTRIENTS: Record<CompositionKey, string[]> = {
  kcal: ['208'],
  protein: ['203'],
  fat: ['204'],
  satFat: ['606'],
  unsatFat: ['645', '646'],
  carbs: ['205'],
  sugars: ['269'],
  fibre: ['291'],
  water: ['255'],
  sodium: ['307'],
  potassium: ['306'],
  calcium: ['301'],
  phosphorus: ['305'],
  magnesium: ['304'],
  iron: ['303'],
  zinc: ['309'],
  copper: ['312'],
  manganese: ['315'],
  selenium: ['317'],
  vitaminA: ['320'],
  vitaminB1: ['404'],
  vitaminB2: ['405'],
  vitaminB3: ['406'],
  vitaminB5: ['410'],
  vitaminB6: ['415'],
  folate: ['435'],
  vitaminB12: ['418'],
  vitaminC: ['401'],
  vitaminD: ['328'],
  vitaminE: ['323'],
  vitaminK: ['430'],
  choline: ['421'],
  omega3: ['629', '621'],
  carotenoids: ['321', '322', '334', '337', '338']
}

const given = process.argv[2]
if (!given) {
  console.error('Usage: pnpm --filter @baseline/api catalog:ingredients <sr_legacy.json>')
  process.exit(1)
}
const { SRLegacyFoods: all } = JSON.parse(readFileSync(resolve(process.env.INIT_CWD ?? '.', given), 'utf8')) as { SRLegacyFoods: Upstream[] }
const byNumber = new Map(all.map((food) => [Number(food.ndbNumber), food]))
const wanted = [...new Set(INGREDIENTS.flatMap(([, { ndb }]) => (ndb === null ? [] : [ndb])))].sort((a, b) => a - b)

const rounded = (value: number) => Number(value.toPrecision(4))
const inLegacy = (ndb: number | string): Amounts => {
  const food = byNumber.get(Number(ndb))
  if (!food) throw new Error(`SR Legacy has no food ${ndb}`)
  return new Map((food.foodNutrients ?? []).flatMap(({ amount, nutrient }) => (nutrient?.number && typeof amount === 'number' ? [[nutrient.number, amount] as const] : [])))
}

/** Dry grain nobody has measured for vitamins A and C, and the same boiled, which has none: neither has any grain that somebody did measure. */
const BOILED: Record<number, number> = { 20035: 20137, 20124: 20125 }
const noneWhenBoiled = (ndb: number, amounts: Amounts): Amounts =>
  ndb in BOILED ? new Map([...[...inLegacy(BOILED[ndb]!)].filter(([number, amount]) => amount === 0 && !amounts.has(number)), ...amounts]) : amounts

const foods: IngredientCatalog['foods'] = {}
for (const ndb of wanted) {
  const amounts = noneWhenBoiled(ndb, withoutAdditions(String(ndb), inLegacy(ndb), inLegacy))
  const of = (key: CompositionKey) => {
    const measured = NUTRIENTS[key].flatMap((number) => amounts.get(number) ?? [])
    const total = measured.reduce((sum, amount) => sum + amount, 0)
    // The two fatty acids are in grams there.
    return measured.length === 0 ? null : rounded(key === 'omega3' ? total * 1000 : total)
  }
  foods[ndb] = [byNumber.get(ndb)!.description, ...COMPOSITION_KEYS.map(of)]
}

const file: IngredientCatalog = {
  meta: { source: 'USDA FoodData Central, SR Legacy', license: 'CC0-1.0', url: 'https://fdc.nal.usda.gov', columns: ['name', ...COMPOSITION_KEYS] },
  foods
}
const out = resolve(import.meta.dirname, '../data/ingredient-catalog.json')
writeFileSync(out, `{"meta":${JSON.stringify(file.meta)},"foods":{\n${Object.entries(foods).map(([ndb, row]) => `"${ndb}":${JSON.stringify(row)}`).join(',\n')}\n}}\n`)
console.log(`${wanted.length} foods, ${(statSync(out).size / 1000).toFixed(0)} kB`)
