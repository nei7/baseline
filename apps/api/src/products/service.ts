/** The products of the shops, as the app shows them. The same for everybody: nothing here is about a person. */
import { type LocalDate, type NutrientsInside, type PictureFrom, type Price, type ShopProduct as ShownProduct, type ShopProductList, type SimilarProductList, listName, namedTheSame, normaliseText, withoutDoubles } from '@baseline/shared'
import { db } from '../db/client'
import { ApiError } from '../http/errors'
import { inParts, readRecipes } from '../nutrition/alike'
import { heldByKnown, toldTo } from '../nutrition/inside'
import { personAiming } from '../nutrition/nutrients'
import { picturedAt, productsAsOf, productsNamed } from '../nutrition/product-catalog'
import { isShopFood, seedShopFoods, shopFoodId } from '../nutrition/shop-foods'
import { factsOfRow, isLiquid } from '../offers/products'
import { type SeenPrice, type ShopProduct, keyOf, readPicture, shopProducts, sitePrices } from './file'
import { knownOf, sizeIn } from './known'
import { type MakerProductFile, makerProducts } from './maker-file'

/** As the shop lists it: some of them twice. */
type Listed = Omit<ShownProduct, 'sameAs'>

/** The address of a photograph says whose it is. */
function pictureFrom({ picture, barcode }: ShopProduct): PictureFrom | null {
  if (picture === null) return null
  const code = picturedAt(picture)
  return code === null ? 'shop' : code === barcode?.padStart(13, '0') ? 'barcode' : 'same'
}

/** Who has its price, and of which day that is. */
function priceOf({ priceGr, glovo, readOn }: ShopProduct): Pick<ShownProduct, 'pricedBy' | 'pricedOn'> {
  if (priceGr === null) return { pricedBy: null, pricedOn: null }
  return glovo?.pricedOn ? { pricedBy: 'glovo', pricedOn: glovo.pricedOn } : { pricedBy: 'site', pricedOn: readOn }
}

function toShown(product: ShopProduct): Listed {
  const { chain, id, name, brand, url, category, aisle, loose, barcode, priceGr, priceTo, readOn } = product
  const key = keyOf(product)
  const known = knownOf(key, product)
  const { per100, per100From, ingredients, ingredientsFrom, per100Page, ingredientsPage, score, row } = known
  const size = product.amount === null ? sizeIn(known) : null
  const unit = product.unit ?? size?.unit ?? null
  return {
    id: key,
    chain,
    listedBy: product.listedBy ?? 'site',
    photographedOn: product.photographedOn ?? null,
    name,
    brand,
    url,
    category,
    aisle,
    amount: product.amount ?? size?.amount ?? null,
    unit,
    loose,
    barcode,
    priceGr,
    ...priceOf(product),
    priceTo: priceTo ?? null,
    readOn,
    hasPicture: product.picture !== null,
    pictureFrom: pictureFrom(product),
    foodId: isShopFood(known) ? shopFoodId(product) : null,
    liquid: isLiquid(unit, row?.[3] ?? null, category),
    per100,
    per100From,
    per100Page,
    ingredients,
    ingredientsFrom,
    ingredientsPage,
    score
  }
}

function* allShown(): Generator<Listed> {
  for (const product of shopProducts().products) yield toShown(product)
}

let working: Promise<void> | null = null
/** The products that stand among the foods by now, and what their makers said of them then. */
let seeded: { products: readonly ShopProduct[], makers: MakerProductFile } | null = null

/**
 * Works out what is not known yet, which the first time takes a few seconds, while the server goes on
 * answering, and puts what is known among the foods: the list says which food a product is, so it has
 * to be there. Whoever asks meanwhile waits for the same work.
 */
const workOut = (): Promise<void> =>
  (working ??= (async () => {
    // Only where there are products: the lists of thousands of others are read for them.
    const [{ products }, makers] = [shopProducts(), makerProducts()]
    if (products.length === 0) return
    await readRecipes()
    await inParts(allShown())
    if (seeded?.products === products && seeded.makers === makers) return
    await db.transaction((tx) => seedShopFoods(tx))
    seeded = { products, makers }
  })().finally(() => {
    working = null
  }))

/**
 * Every product once. To see which are listed twice, the photographs of those with one name and
 * size are read: a couple of dozen small files. Only those of the shop, for one of Open Food Facts
 * may have been found by that very name.
 */
export async function listShopProducts(): Promise<ShopProductList> {
  await workOut()
  const { byKey, asOf } = shopProducts()
  const items = [...allShown()]
  const photos = new Map(await Promise.all(namedTheSame(items).flat().filter(({ pictureFrom: from }) => from === 'shop').map(async ({ id }) => [id, await readPicture(byKey.get(id)!)] as const)))
  const samePhoto = (a: Listed, b: Listed): boolean => {
    const [photo, other] = [photos.get(a.id), photos.get(b.id)]
    return Boolean(photo && other && photo.equals(other))
  }
  return { items: withoutDoubles(items, samePhoto), asOf }
}

/** The most of them at once: whoever wants another one adds a word. */
const MOST_OTHERS = 24

/** Products of Open Food Facts with these words in their names, but for those the page of products has as those of a shop. */
export function otherProducts(query: string): SimilarProductList {
  const there = new Set(shopProducts().products.flatMap(({ barcode }) => (barcode === null ? [] : [barcode.padStart(13, '0')])))
  return { items: productsNamed(query, MOST_OTHERS, (barcode) => !there.has(barcode.padStart(13, '0'))).map((row) => factsOfRow(row, null, null)), asOf: productsAsOf() }
}

/** The vitamins and minerals in 100 g of a product, next to what is enough for this person for a day. */
export async function nutrientsOfShopProduct(userId: string, key: string, date: LocalDate): Promise<NutrientsInside | null> {
  const product = shopProducts().byKey.get(key)
  if (!product) throw new ApiError(404, 'not_found', 'There is no such product.')
  await readRecipes()
  const held = heldByKnown(product, knownOf(key, product))
  return held && toldTo(await personAiming(userId, date), held, 100)
}

export async function pictureOfShopProduct(key: string): Promise<Buffer> {
  const product = shopProducts().byKey.get(key)
  const webp = product && (await readPicture(product))
  if (!webp) throw new ApiError(404, 'not_found', 'There is no such product, or it has no picture.')
  return webp
}

/** The prices the site, or Glovo, had for one product, week by week. */
export function sitePricesOfOne(key: string): SeenPrice[] {
  const product = shopProducts().byKey.get(key)
  return product ? sitePrices(product) : []
}

/** Prices the sites of these chains have, read on the day or later, under the name a product has on the shopping list. One whose last day is over is none any more. */
export function sitePricesOf(chains: readonly string[], since: LocalDate, today: LocalDate): Price[] {
  const wanted = new Set(chains.map(normaliseText))
  return shopProducts().products.flatMap((product): Price[] => {
    const { chain, priceGr, priceTo, amount, unit, loose } = product
    const { pricedBy, pricedOn } = priceOf(product)
    if (priceGr === null || pricedBy === null || pricedOn === null || pricedOn < since || (priceTo !== undefined && priceTo < today) || !wanted.has(normaliseText(chain))) return []
    return [{ id: `site:${keyOf(product)}`, chain, name: listName(product), product: null, foodId: null, priceGr, amount, unit, loose, source: pricedBy, seenOn: pricedOn, shopId: null }]
  })
}
