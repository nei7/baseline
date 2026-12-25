/**
 * The products of Biedronka, Lidl and Dino were kept in shop-products.json until 0.7.0. A server that has the
 * file and no products in its database yet puts them there at its first start, with their prices so far, so that
 * nobody has to ask the shops for thousands of pages again. The file stays where it is and is not read any more.
 */
import { existsSync, readFileSync } from 'node:fs'
import type { LocalDate } from '@baseline/shared'
import { inArray } from 'drizzle-orm'
import { db } from '../db/client'
import { shopProducts } from '../db/schema'
import { SHOP_SITES, type ShopProduct, sitePrices } from './facts'
import { inDataFolder } from './folder'
import { type PageWithout, endLooks, beginLooks, putPagesWithout, putProducts } from './store'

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
  const [one] = await db.select({ id: shopProducts.id }).from(shopProducts).where(inArray(shopProducts.chain, [...SHOP_SITES])).limit(1)
  if (one) return null
  const { asOf, glovoAsOf, products, notFood = [] } = JSON.parse(readFileSync(filePath(), 'utf8')) as OlderFile
  // The first files knew only the last price.
  await putProducts(products.map((product) => ({ ...product, prices: sitePrices(product) })))
  for (const chain of SHOP_SITES) await putPagesWithout(chain, notFood.filter((page) => page.chain === chain))
  const looked = [...SHOP_SITES, 'Glovo']
  await beginLooks(looked)
  await endLooks(SHOP_SITES, asOf)
  await endLooks(['Glovo'], glovoAsOf ?? null)
  return products.length
}
