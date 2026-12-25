/**
 * What is known of each product beyond what its shop says of it (known.ts), worked out in the background
 * and kept next to it in the database: that takes some milliseconds a product, and there are tens of
 * thousands of them, so whoever asks never waits for it. A product is worked out again only when
 * something that goes into it has changed: what a shop, its maker or another chain says, or the rules
 * and the catalogues themselves. Then those a shop lists twice are found, and what is food is put among the foods.
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { type Claim, claimsOf, namedTheSame, proteinPerZloty, soldInSeveral, withoutDoubles } from '@baseline/shared'
import { and, eq, inArray, isNotNull, or, sql } from 'drizzle-orm'
import { db } from '../db/client'
import { shopProducts } from '../db/schema'
import { inParts } from '../in-parts'
import { readRecipes } from '../nutrition/alike'
import { catalogDigest, picturedAt } from '../nutrition/product-catalog'
import { foodOf, isShopFood, seedShopFoods } from '../nutrition/shop-foods'
import { isLiquid } from '../offers/products'
import { SHOP_SITES, type ShopProduct, keyOf } from './facts'
import { readPicture } from './folder'
import { type Asked, type ElsewhereSays, type KnownProduct, askedAbout, askedOf, sizeIn, workedOut } from './known'
import { makersStamp } from './maker-file'
import { type ToWorkOut, beginWork, endWork, isListed, toWorkOut } from './store'
import { findThings, saysTheSameElsewhere } from './things'

// ---- by which rules -----------------------------------------------------------------------------

const API = resolve(import.meta.dirname, '../..')
const SHARED = resolve(API, '../../packages/shared/src')
const codeIn = (folder: string) => readdirSync(folder).filter((name) => name.endsWith('.ts')).sort().map((name) => resolve(folder, name))
const digest = (...parts: (string | Buffer)[]) => parts.reduce((hash, part) => hash.update(part).update('\u0000'), createHash('sha1')).digest('hex')

let ruled: string | null = null
/** What the rules are written in. After a new version of any of it everything is worked out anew, once: nobody has to remember to say so. */
const code = (): string =>
  (ruled ??= digest(
    ...[
      ...codeIn(resolve(API, 'src/nutrition')),
      ...['known', 'worked', 'things', 'maker-match', 'makers', 'lisek'].map((name) => resolve(API, `src/products/${name}.ts`)),
      ...codeIn(resolve(SHARED, 'domain')),
      ...['additives', 'nutrient-forms'].map((name) => resolve(SHARED, `content/${name}.ts`)),
      resolve(API, 'data/ingredient-catalog.json')
    ].map((path) => readFileSync(path))
  ))
const rules = (): string => digest(code(), catalogDigest())

// ---- one after another --------------------------------------------------------------------------

/** What a chain says of a thing, and the food it is by now. */
interface Elsewhere extends ElsewhereSays {
  chain: string
  foodId: string | null
}

/** By the thing. Those that say the most first, and then always in the same order. */
async function elsewhere(products: readonly ToWorkOut[]): Promise<Map<string, Elsewhere[]>> {
  const things = [...new Set(products.flatMap((product) => (product.thing !== null && saysTheSameElsewhere(product.thing) ? [product.thing] : [])))]
  if (things.length === 0) return new Map()
  const { id, chain, url, name, thing, label, ingredients, foodId } = shopProducts
  const rows = await db
    .select({ id, chain, url, name, thing, label, ingredients, foodId })
    .from(shopProducts)
    .where(and(isListed, inArray(thing, things), or(isNotNull(label), isNotNull(ingredients), and(isNotNull(foodId), inArray(chain, [...SHOP_SITES])))))
  const says = (row: (typeof rows)[number]) => Number(row.ingredients !== null) + Number(row.label !== null)
  const found = new Map<string, Elsewhere[]>()
  for (const row of rows.sort((a, b) => says(b) - says(a) || (a.id < b.id ? -1 : 1))) {
    found.set(row.thing!, [...(found.get(row.thing!) ?? []), { chain: row.chain, foodId: row.foodId, name: row.name, ingredients: row.ingredients, per100: row.label, page: { name: row.chain, url: row.url } }])
  }
  return found
}

interface Worked {
  id: string
  known: KnownProduct
  known_by: string
  food_id: string | null
  score: number | null
  claims: Claim[]
  has_list: boolean
  protein_per_zloty: number | null
}

interface Todo {
  product: ShopProduct
  asked: Asked
  foodId: string
  by: string
}

/** Of a few products those of which something has changed. */
function* changedOf(rows: readonly ToWorkOut[], rules: string, others: ReadonlyMap<string, Elsewhere[]>, todo: Todo[]): Generator<undefined> {
  for (const { product, knownBy, thing } of rows) {
    const there = (thing === null ? undefined : others.get(thing))?.filter(({ chain }) => chain !== product.chain) ?? []
    const foodId = foodOf(product, thing, there.find((other) => other.foodId !== null)?.foodId ?? null)
    const asked = askedAbout(product, there.filter(({ ingredients, per100 }) => ingredients !== null || per100 !== null).map(({ name, ingredients, per100, page }) => ({ name, ingredients, per100, page })))
    const by = digest(rules, askedOf(product), JSON.stringify([asked, foodId, product.priceGr]))
    if (by !== knownBy) todo.push({ product, asked, foodId, by })
    yield
  }
}

function* workingOut(todo: readonly Todo[], found: Worked[]): Generator<undefined> {
  for (const { product, asked, foodId, by } of todo) {
    const known = workedOut(product, asked)
    const { per100, per100From, ingredients, score } = known
    const size = product.amount === null ? sizeIn(known) : null
    const unit = product.unit ?? size?.unit ?? null
    found.push({
      id: keyOf(product),
      known,
      known_by: by,
      food_id: isShopFood(known) ? foodId : null,
      score: score?.value ?? null,
      claims: per100 && per100From !== 'alike' ? claimsOf(per100, isLiquid(unit, known.quantity, product.category)) : [],
      has_list: ingredients !== null,
      protein_per_zloty: per100 && proteinPerZloty({ priceGr: product.priceGr, amount: product.amount ?? size?.amount ?? null, unit }, per100.proteinG)
    })
    yield
  }
}

const keep = (found: readonly Worked[]) =>
  db.execute(sql`
    update shop_products set known = w.known, known_by = w.known_by, food_id = w.food_id, score = w.score, claims = w.claims, has_list = w.has_list, protein_per_zloty = w.protein_per_zloty
    from jsonb_to_recordset(${JSON.stringify(found)}::jsonb) as w(id text, known jsonb, known_by text, food_id uuid, score int, claims text[], has_list boolean, protein_per_zloty float8)
    where shop_products.id = w.id`)

/** Those whose own site is read page by page first: their numbers are the older ones of the foods. */
async function chainsThere(): Promise<string[]> {
  const chains = (await db.selectDistinct({ chain: shopProducts.chain }).from(shopProducts).where(isListed)).map(({ chain }) => chain).sort()
  const isOld = (chain: string) => (SHOP_SITES as readonly string[]).includes(chain)
  return [...chains.filter(isOld), ...chains.filter((chain) => !isOld(chain))]
}

// ---- listed twice -------------------------------------------------------------------------------

/**
 * Finds what a chain lists under two numbers (withoutDoubles), and notes it. To see whether two photographs are one,
 * those of the shop itself are read: one of Open Food Facts may have been found by that very name.
 */
async function pairUp(chain: string): Promise<void> {
  const { id, shop, name, brand, url, foodId, amount, unit, loose, barcode, twinOf } = shopProducts
  const light = await db.select({ id, chain: shopProducts.chain, shop, name, brand, url, foodId, amount, unit, loose, barcode, twinOf }).from(shopProducts).where(and(isListed, eq(shopProducts.chain, chain)))
  // The pages of Dino that only show a product have no size (shownAgain): there all are looked at.
  const alike = chain === 'Dino' ? light : [...new Set([...namedTheSame(light), ...soldInSeveral(light)].flat())]
  const twins = new Map<string, string>()
  if (alike.length > 0) {
    const { priceGr, picture, known } = shopProducts
    const rest = await db.select({ id, priceGr, picture, known }).from(shopProducts).where(inArray(id, alike.map((product) => product.id)))
    const byId = new Map(rest.map((row) => [row.id, row]))
    const all = alike.flatMap((product) => {
      const more = byId.get(product.id)
      return more?.known ? [{ ...product, ...more, hasPicture: more.picture !== null, per100: more.known.per100, per100From: more.known.per100From, ingredients: more.known.ingredients, ingredientsFrom: more.known.ingredientsFrom }] : []
    })
    const ofShop = namedTheSame(all).flat().filter(({ picture: address }) => address !== null && picturedAt(address) === null)
    const photos = new Map(await Promise.all(ofShop.map(async (product) => [product.id, await readPicture(product.id)] as const)))
    const samePhoto = (a: { id: string }, b: { id: string }): boolean => {
      const [photo, other] = [photos.get(a.id), photos.get(b.id)]
      return Boolean(photo && other && photo.equals(other))
    }
    for (const { id: stays, sameAs } of withoutDoubles(all, samePhoto)) for (const twin of sameAs) twins.set(twin.id, stays)
  }
  const changed = light.flatMap((product) => ((twins.get(product.id) ?? null) === product.twinOf ? [] : [{ id: product.id, twin_of: twins.get(product.id) ?? null }]))
  if (changed.length === 0) return
  await db.execute(sql`update shop_products set twin_of = w.twin_of from jsonb_to_recordset(${JSON.stringify(changed)}::jsonb) as w(id text, twin_of text) where shop_products.id = w.id`)
}

// ---- all of it ----------------------------------------------------------------------------------

let working: Promise<number> | null = null

async function work(tell: (text: string) => void): Promise<number> {
  const by = rules()
  const stamp = digest(by, makersStamp())
  const begun = await beginWork(stamp)
  if (begun === null) return 0
  let done = 0
  await findThings()
  for (const chain of await chainsThere()) {
    let ofChain = 0
    for await (const rows of toWorkOut(chain)) {
      const [todo, found]: [Todo[], Worked[]] = [[], []]
      const others = await elsewhere(rows)
      await inParts(changedOf(rows, by, others, todo))
      if (todo.length === 0) continue
      // Only where there is something to do: the lists of thousands of others are read for it.
      await readRecipes()
      await inParts(workingOut(todo, found))
      await keep(found)
      ofChain += found.length
    }
    await pairUp(chain)
    if (ofChain > 0) tell(`${chain}: ${ofChain} products worked out`)
    done += ofChain
  }
  // Now that it is known what a chain lists twice.
  await findThings()
  await seedShopFoods()
  await endWork(begun, stamp)
  return done
}

/**
 * Works out what is not known yet, a little at a time, so that the server goes on answering, and tells of how many products.
 * Nothing is done where nothing has changed since the last time. Whoever asks meanwhile waits for the same work.
 */
export const workOut = (tell: (text: string) => void = () => undefined): Promise<number> =>
  (working ??= work(tell).finally(() => {
    working = null
  }))
