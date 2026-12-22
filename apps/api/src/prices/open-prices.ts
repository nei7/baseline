/**
 * Prices of Open Prices (Open Food Facts) in złoty: data/prices-pl.json, made by
 * scripts/build-price-catalog.ts. Like the shops and the products, it is a file without a table,
 * read into memory the first time somebody asks. The app never asks Open Prices itself.
 *
 * People type them in from price tags and receipts, so there are few, of a few chains, and some
 * are months old: the screen says where each price comes from and of which day it is.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { type LocalDate, type OfferUnit, type Price, normaliseText } from '@baseline/shared'

/** id, chain, the shop of OpenStreetMap (node/123), name, barcode (0: none), price in grosze, amount and unit (0: one pack or piece), sold by weight, day. */
export type OpenPriceRow = [id: number, chain: string, shopId: string, name: string, barcode: string | 0, priceGr: number, amount: number | 0, unit: OfferUnit | 0, loose: 0 | 1, date: LocalDate]

export interface OpenPriceFile {
  meta: { source: string, attribution: string, license: string, url: string, asOf: LocalDate }
  prices: OpenPriceRow[]
}

interface Copy {
  asOf: LocalDate | null
  byChain: Map<string, Price[]>
  /** By the chain and the barcode. */
  byProduct: Map<string, Price[]>
}

const productKey = (chain: string, barcode: string) => `${normaliseText(chain)}|${barcode}`

const toPrice = ([id, chain, shopId, name, , priceGr, amount, unit, loose, date]: OpenPriceRow): Price => ({
  id: `open-prices:${id}`,
  chain,
  name,
  product: null,
  foodId: null,
  priceGr,
  amount: amount === 0 ? null : amount,
  unit: unit === 0 ? null : unit,
  loose: loose === 1,
  source: 'open_prices',
  seenOn: date,
  shopId
})

function read(file: OpenPriceFile | null): Copy {
  const [byChain, byProduct] = [new Map<string, Price[]>(), new Map<string, Price[]>()]
  const put = (map: Map<string, Price[]>, key: string, price: Price) => map.set(key, [...(map.get(key) ?? []), price])
  for (const row of file?.prices ?? []) {
    const price = toPrice(row)
    put(byChain, normaliseText(row[1]), price)
    if (row[4] !== 0) put(byProduct, productKey(row[1], row[4]), price)
  }
  return { asOf: file?.meta.asOf ?? null, byChain, byProduct }
}

const PATH = resolve(import.meta.dirname, '../../data/prices-pl.json')

let loaded: Copy | null = null
/** A server without the file has no prices of Open Prices, and works as before. */
const copy = (): Copy => (loaded ??= read(existsSync(PATH) ? (JSON.parse(readFileSync(PATH, 'utf8')) as OpenPriceFile) : null))

/** Tests and the end-to-end server use a small file of their own. null: back to the real one. */
export function replaceOpenPrices(file: OpenPriceFile | null): void {
  loaded = file && read(file)
}

/** What people have seen one product cost in the shops of a chain. */
export const openPricesOfProduct = (chain: string, barcode: string): Price[] => copy().byProduct.get(productKey(chain, barcode)) ?? []

/** The prices of these chains, and the day of the copy. */
export function openPricesOf(chains: readonly string[]): { items: Price[], asOf: LocalDate | null } {
  const { byChain, asOf } = copy()
  return { items: [...new Set(chains.map(normaliseText))].flatMap((chain) => byChain.get(chain) ?? []), asOf }
}
