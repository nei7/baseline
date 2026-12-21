/** The products of the shops, as the app shows them. The same for everybody: nothing here is about a person. */
import { type LocalDate, type Price, type ShopProduct as ShownProduct, type ShopProductList, listName, normaliseText } from '@baseline/shared'
import { ApiError } from '../http/errors'
import { amountOf, productOf } from '../nutrition/product-catalog'
import { shopFoodId } from '../nutrition/shop-foods'
import { factsOfRow, isLiquid } from '../offers/products'
import { type ShopProduct, keyOf, readPicture, shopProducts } from './file'

function toShown(product: ShopProduct): ShownProduct {
  const { chain, id, name, brand, url, category, aisle, loose, priceGr, readOn, picture, per100 } = product
  // Lidl gives a barcode instead of the values: the copy of Open Food Facts may have them.
  const known = per100 === null && product.barcode !== null ? productOf(product.barcode) : undefined
  const size = product.amount === null && known ? amountOf(known[3]) : null
  const unit = product.unit ?? size?.unit ?? null
  return {
    id: keyOf(product),
    chain,
    name,
    brand,
    url,
    category,
    aisle,
    amount: product.amount ?? size?.amount ?? null,
    unit,
    loose,
    priceGr,
    readOn,
    hasPicture: picture !== null,
    foodId: chain === 'Biedronka' && per100 ? shopFoodId(id) : null,
    liquid: known ? factsOfRow(known, null, unit).liquid : isLiquid(unit, null, category),
    per100: per100 ?? (known ? factsOfRow(known, null, unit).per100 : null)
  }
}

export function listShopProducts(): ShopProductList {
  const { asOf, products } = shopProducts()
  return { items: products.map(toShown), asOf }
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
