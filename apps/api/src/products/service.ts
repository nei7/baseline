/** The products of the shops, as the app shows them. The same for everybody: nothing here is about a person. */
import { type LocalDate, type Price, type ShopProduct as ShownProduct, type ShopProductList, listName, normaliseText } from '@baseline/shared'
import { ApiError } from '../http/errors'
import { inParts, readRecipes } from '../nutrition/alike'
import { isShopFood, shopFoodId } from '../nutrition/shop-foods'
import { isLiquid } from '../offers/products'
import { type ShopProduct, keyOf, readPicture, shopProducts } from './file'
import { knownOf, sizeIn } from './known'

function toShown(product: ShopProduct): ShownProduct {
  const { chain, id, name, brand, url, category, aisle, loose, barcode, priceGr, readOn, picture } = product
  const key = keyOf(product)
  const known = knownOf(key, product)
  const { per100, per100From, ingredients, ingredientsFrom, score, row } = known
  const size = product.amount === null ? sizeIn(known) : null
  const unit = product.unit ?? size?.unit ?? null
  return {
    id: key,
    chain,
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
    readOn,
    hasPicture: picture !== null,
    foodId: isShopFood(product) ? shopFoodId(id) : null,
    liquid: isLiquid(unit, row?.[3] ?? null, category),
    per100,
    per100From,
    ingredients,
    ingredientsFrom,
    score
  }
}

function* allShown(): Generator<ShownProduct> {
  for (const product of shopProducts().products) yield toShown(product)
}

let working: Promise<void> | null = null

/** Works out what is not known yet, which the first time takes a few seconds, while the server goes on answering. Whoever asks meanwhile waits for the same work. */
const workOut = (): Promise<void> =>
  (working ??= (async () => {
    // Only where there are products: the lists of thousands of others are read for them.
    if (shopProducts().products.length === 0) return
    await readRecipes()
    await inParts(allShown())
  })().finally(() => {
    working = null
  }))

export async function listShopProducts(): Promise<ShopProductList> {
  await workOut()
  return { items: [...allShown()], asOf: shopProducts().asOf }
}

export async function pictureOfShopProduct(key: string): Promise<Buffer> {
  const product = shopProducts().byKey.get(key)
  const webp = product && (await readPicture(product))
  if (!webp) throw new ApiError(404, 'not_found', 'There is no such product, or it has no picture.')
  return webp
}

/** Prices the sites of these chains had, read on the day or later, under the name a product has on the shopping list. */
export function sitePricesOf(chains: readonly string[], since: LocalDate): Price[] {
  const wanted = new Set(chains.map(normaliseText))
  return shopProducts().products.flatMap((product): Price[] => {
    const { chain, priceGr, amount, unit, loose, readOn } = product
    if (priceGr === null || readOn < since || !wanted.has(normaliseText(chain))) return []
    return [{ id: `site:${keyOf(product)}`, chain, name: listName(product), foodId: null, priceGr, amount, unit, loose, source: 'site', seenOn: readOn, shopId: null }]
  })
}
