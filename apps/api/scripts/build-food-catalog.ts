/**
 * Builds data/food-catalog.json, the generic foods every person starts with, from two downloads
 * of USDA FoodData Central (https://fdc.nal.usda.gov/download-datasets): "Foundation Foods" and
 * "SR Legacy", both as JSON.
 *
 *   pnpm --filter @baseline/api catalog:foods <foundation.json> <sr_legacy.json>
 *
 * The data are in the public domain (CC0 1.0); USDA asks to be named as the source:
 * U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.
 *
 * What is kept: the name, the food group, and per 100 g the energy, the macronutrients and the
 * vitamins and minerals listed in NUTRIENTS. What is left out: baby, fast and restaurant foods,
 * products named after their brand, and everything else of the source (portions, amino acids,
 * single fatty acids). Where both sets have a food, the newer Foundation analysis wins, and what
 * nobody measured in it is from the older one, by the same or the nearest food (from-older-set.ts).
 * Polish names for the common foods come from data/food-names-pl.json, by NDB number, and those
 * foods are as they are here: without what American makers add to flour and milk (without-additions.ts).
 *
 * The result is committed. The server writes it to the database when it starts (src/nutrition/catalog.ts).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { FOOD_CATEGORIES, type FoodCategory, NUTRIENT_KEYS, type NutrientKey } from '@baseline/shared'
import { withOlder } from './from-older-set'
import { type Amounts, withoutAdditions } from './without-additions'

interface Upstream {
  description: string
  ndbNumber: number | string
  foodCategory?: { description?: string }
  foodNutrients?: { amount?: number, nutrient?: { number?: string } }[]
}

type Dataset = 'usda_foundation' | 'usda_sr'

/** FoodData Central nutrient numbers, per key of the app. */
const NUTRIENTS: Record<NutrientKey, string[]> = {
  ca: ['301'],
  fe: ['303'],
  mg: ['304'],
  p: ['305'],
  k: ['306'],
  na: ['307'],
  zn: ['309'],
  cu: ['312'],
  mn: ['315'],
  se: ['317'],
  vit_a: ['320'],
  vit_c: ['401'],
  vit_d: ['328'],
  vit_e: ['323'],
  vit_k: ['430'],
  b1: ['404'],
  b2: ['405'],
  b3: ['406'],
  b5: ['410'],
  b6: ['415'],
  // Dietary folate equivalents where the source has them, total folate otherwise.
  folate: ['435', '417'],
  b12: ['418'],
  chol: ['601'],
  mufa: ['645'],
  pufa: ['646'],
  caffeine: ['262'],
  alcohol: ['221'],
  water: ['255']
}

const CATEGORIES: Record<string, FoodCategory> = {
  'Vegetables and Vegetable Products': 'vegetables',
  'Fruits and Fruit Juices': 'fruits',
  'Dairy and Egg Products': 'dairy_eggs',
  'Poultry Products': 'poultry',
  'Beef Products': 'beef',
  'Pork Products': 'pork',
  'Lamb, Veal, and Game Products': 'lamb_game',
  'Sausages and Luncheon Meats': 'sausages',
  'Finfish and Shellfish Products': 'fish',
  'Legumes and Legume Products': 'legumes',
  'Nut and Seed Products': 'nuts_seeds',
  'Cereal Grains and Pasta': 'grains',
  'Breakfast Cereals': 'grains',
  'Baked Products': 'baked',
  'Fats and Oils': 'fats_oils',
  'Sweets': 'sweets',
  'Snacks': 'snacks',
  'Beverages': 'beverages',
  'Soups, Sauces, and Gravies': 'soups_sauces',
  'Spices and Herbs': 'spices',
  'Meals, Entrees, and Side Dishes': 'meals'
}

/** Groups of SR Legacy that are of no use in a Polish kitchen diary. */
const DROPPED = new Set(['Baby Foods', 'Fast Foods', 'Restaurant Foods', 'American Indian/Alaska Native Foods'])
/** A word in capitals is a brand name in SR Legacy, except these. */
const NOT_A_BRAND = new Set(['USDA', 'UHT', 'NFS', 'DHA', 'ARA', 'EPA', 'MUFA', 'PUFA', 'UPC', 'RTE', 'RTF', 'RTD', 'II', 'III'])
const looksBranded = (description: string) => (description.match(/\b[A-Z][A-Z'&.-]{2,}\b/g) ?? []).some((word) => !NOT_A_BRAND.has(word.replace(/[.'-]+$/, '')))

const round = (value: number, digits: number) => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

const [foundationPath, srPath] = process.argv.slice(2)
if (!foundationPath || !srPath) {
  console.error('usage: build-food-catalog.ts <Foundation Foods json> <SR Legacy json>')
  process.exit(2)
}

const data = resolve(import.meta.dirname, '../data')
const namesPl = JSON.parse(readFileSync(resolve(data, 'food-names-pl.json'), 'utf8')) as Record<string, string>

function load(path: string, key: string): Upstream[] {
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as Record<string, Upstream[]>
  const foods = parsed[key]
  if (!foods) throw new Error(`${path} has no "${key}"; is this the right download?`)
  return foods
}

function amountsOf(food: Upstream): Amounts {
  const amounts = new Map<string, number>()
  for (const entry of food.foodNutrients ?? []) {
    const number = entry.nutrient?.number
    if (number && typeof entry.amount === 'number' && Number.isFinite(entry.amount)) amounts.set(number, entry.amount)
  }
  return amounts
}

function convert(food: Upstream, source: Dataset) {
  const ndb = String(food.ndbNumber)
  const measured = withOlder(ndb, amountsOf(food), plainInLegacy)
  const amounts = ndb in namesPl ? withoutAdditions(ndb, measured, inLegacy) : measured
  const first = (...numbers: string[]) => numbers.map((number) => amounts.get(number)).find((amount) => amount !== undefined)

  const protein = first('203')
  const fat = first('204')
  // "by difference" where the source has it, "by summation" in newer Foundation analyses.
  const carbs = first('205', '205.2')
  if (protein === undefined || fat === undefined || carbs === undefined) return null
  // Measured energy where there is one; otherwise the general Atwater factors (4, 9, 4 kcal per gram).
  const kcal = first('208', '958', '957') ?? 4 * protein + 9 * fat + 4 * Math.max(0, carbs)
  const sodium = first('307')

  const nutrients: Partial<Record<NutrientKey, number>> = {}
  for (const key of NUTRIENT_KEYS) {
    const amount = first(...NUTRIENTS[key])
    if (amount !== undefined && amount > 0) nutrients[key] = round(amount, 3)
  }

  const category = CATEGORIES[food.foodCategory?.description ?? ''] ?? null
  if (category !== null && !(FOOD_CATEGORIES as readonly string[]).includes(category)) throw new Error(`unknown category ${category}`)

  const optional = (amount: number | undefined) => (amount === undefined ? null : round(Math.max(0, amount), 2))
  return {
    source,
    ndb,
    name: food.description.trim().replace(/\s+/g, ' '),
    namePl: namesPl[ndb] ?? null,
    category,
    kcal: round(Math.max(0, kcal), 1),
    proteinG: round(Math.max(0, protein), 2),
    fatG: round(Math.max(0, fat), 2),
    carbsG: round(Math.max(0, carbs), 2),
    fiberG: optional(first('291')),
    sugarsG: optional(first('269', '269.3')),
    satFatG: optional(first('606')),
    // Salt is sodium times 2.5; the label of a Polish product gives salt, the source gives sodium.
    saltG: sodium === undefined ? null : round((sodium * 2.5) / 1000, 3),
    nutrients
  }
}

type Food = NonNullable<ReturnType<typeof convert>>

const foundation = load(foundationPath, 'FoundationFoods')
const sr = load(srPath, 'SRLegacyFoods')
const legacy = new Map(sr.map((food) => [String(food.ndbNumber), food]))
const inLegacy = (ndb: string): Amounts => {
  const food = legacy.get(ndb)
  if (!food) throw new Error(`SR Legacy has no food ${ndb}`)
  return amountsOf(food)
}
/** The same without what American makers add; undefined for a food that is not there. */
const plainInLegacy = (ndb: string): Amounts | undefined => (legacy.has(ndb) ? withoutAdditions(ndb, inLegacy(ndb), inLegacy) : undefined)
const stats = { noMacros: 0, droppedGroup: 0, branded: 0, replaced: 0 }

const kept = new Map<string, Food>()
for (const food of foundation) {
  const converted = convert(food, 'usda_foundation')
  if (!converted) stats.noMacros++
  // Two Foundation analyses of one food: the first one stays.
  else if (!kept.has(converted.ndb)) kept.set(converted.ndb, converted)
}
for (const food of sr) {
  const ndb = String(food.ndbNumber)
  if (kept.has(ndb)) {
    stats.replaced++
    continue
  }
  const named = ndb in namesPl
  if (!named && DROPPED.has(food.foodCategory?.description ?? '')) {
    stats.droppedGroup++
    continue
  }
  if (!named && looksBranded(food.description)) {
    stats.branded++
    continue
  }
  const converted = convert(food, 'usda_sr')
  if (!converted) stats.noMacros++
  else kept.set(ndb, converted)
}

const strangers = Object.keys(namesPl).filter((ndb) => !kept.has(ndb))
if (strangers.length > 0) throw new Error(`food-names-pl.json names foods that are not in the catalogue: ${strangers.join(', ')}`)
const polish = Object.values(namesPl)
const repeated = polish.filter((name, index) => polish.indexOf(name) !== index)
if (repeated.length > 0) throw new Error(`food-names-pl.json gives the same name to two foods: ${repeated.join(', ')}`)

// Named foods first, then the alphabet: a stable order, so a new download shows up as a readable diff.
const foods = [...kept.values()].sort((a, b) => Number(b.namePl !== null) - Number(a.namePl !== null) || a.name.localeCompare(b.name, 'en') || a.ndb.localeCompare(b.ndb))

const header = {
  source: 'USDA FoodData Central',
  datasets: ['Foundation Foods 2026-10-29', 'SR Legacy 2018-04'],
  license: 'CC0-1.0',
  citation: 'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.',
  changes: 'Foods with a Polish name are without the iron, vitamins and folic acid that are added to flour, milk and juice in the United States. What was not measured in a food is from the same or the nearest food of SR Legacy.',
  per: '100 g'
}
const lines = foods.map((food) => `    ${JSON.stringify(food)}`).join(',\n')
writeFileSync(resolve(data, 'food-catalog.json'), `{\n  "meta": ${JSON.stringify(header)},\n  "foods": [\n${lines}\n  ]\n}\n`)

console.log(`${foods.length} foods (${foods.filter((food) => food.namePl).length} with a Polish name; ${foods.filter((food) => food.source === 'usda_foundation').length} from Foundation Foods)`)
console.log(`left out: ${stats.droppedGroup} from dropped groups, ${stats.branded} named after a brand, ${stats.noMacros} without macronutrients; ${stats.replaced} SR Legacy foods replaced by their Foundation analysis`)
