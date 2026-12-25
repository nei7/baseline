/**
 * The products of Biedronka, Lidl and Dino were kept in shop-products.json until 0.7.0. A server that has the
 * file and has not looked at these shops since puts them into its database at its first start, with their prices so far,
 * so that nobody has to ask the shops for thousands of pages again. The file stays where it is and is not read any more.
 */
import { existsSync, readFileSync } from 'node:fs'
import type { LocalDate } from '@baseline/shared'
import { SHOP_SITES, type ShopProduct, sitePrices } from './facts'
import { inDataFolder } from './folder'
import { type PageWithout, looks, noteLooks, putPagesWithout, putProducts } from './store'

interface OlderFile {
  asOf: LocalDate | null
  glovoAsOf?: LocalDate
  products: ShopProduct[]
  notFood?: PageWithout[]
}

const filePath = () => inDataFolder('shop-products.json')

/** How many products it brought over; null where there is nothing to do. */
export async function takeOverFile(): Promise<number | null> {
  if (!existsSync(filePath())) return null
  // The days are noted last: a start cut short in between is followed by one that puts all of it in again.
  const looked = await looks()
  if (SHOP_SITES.some((chain) => looked.has(chain))) return null
  const { asOf, glovoAsOf, products, notFood = [] } = JSON.parse(readFileSync(filePath(), 'utf8')) as OlderFile
  // The first files knew only the last price.
  await putProducts(products.map((product) => ({ ...product, prices: sitePrices(product) })))
  for (const chain of SHOP_SITES) await putPagesWithout(chain, notFood.filter((page) => page.chain === chain))
  await noteLooks([...SHOP_SITES.map((name) => ({ name, asOf })), { name: 'Glovo', asOf: glovoAsOf ?? null }])
  return products.length
}
