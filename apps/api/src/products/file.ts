/**
 * Products of the online shop of Biedronka and of the sites of Lidl and Dino, in the data folder of this
 * server: shop-products.json and, next to it, a small photograph of each. They are made by
 * refresh.ts and are not in the repository: the shops let their content be kept for one's own
 * use, not passed on. There is no table: the file is read into memory, and read again when it has
 * changed. Without it the app works as before, only with no products but those on offer.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Aisle, FoodCategory, LocalDate, OfferUnit } from '@baseline/shared'
import { config } from '../config'

/** Per 100 g, or 100 ml of a drink. */
export interface ShopValues {
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
  fiberG: number | null
  sugarsG: number | null
  satFatG: number | null
  saltG: number | null
}

/** The chains whose own site is read, named as in the list of shops. */
export const SHOP_SITES = ['Biedronka', 'Lidl', 'Dino'] as const
export type ShopSite = (typeof SHOP_SITES)[number]

/** What the shop says of a product. */
export interface ProductFacts {
  /** Its number in the shop. */
  id: string
  /** Without the brand, as that is shown next to it. */
  name: string
  brand: string | null
  /** The page of the product, for a person to look at. */
  url: string
  photo: string | null
  category: FoodCategory | null
  aisle: Aisle
  /** What the price is for, or how much is in a pack. */
  amount: number | null
  unit: OfferUnit | null
  /** Sold by weight: a pack has about that much, or the price is for that much. */
  loose: boolean
  barcode: string | null
  /** In grosze, outside an offer. */
  priceGr: number | null
  per100: ShopValues | null
  /** As the page writes them out. */
  ingredients: string | null
  /** Sold as food for small children, whatever its name says: it is not scored, nor guessed at from food for grown-ups. */
  forChildren?: true
  /** The number of the product on whose page it stands as one of its kinds ("z grzybami"), where it has a number of its own. */
  kindOf?: string
}

export interface ShopProduct extends ProductFacts {
  chain: ShopSite
  /** The day its page was read, which is the day of the price. */
  readOn: LocalDate
  /** The address of the photograph that is kept here; null while there is none. */
  picture: string | null
}

/** A page of a product that had no food on it, or was not there any more. */
export interface PageWithout {
  chain: ShopSite
  id: string
  readOn: LocalDate
}

export interface ShopProductFile {
  /** The day the shops were last looked through; null when that has not come to an end yet. */
  asOf: LocalDate | null
  /** Somebody is looking through them, as far as anybody knows, until then: an instant. */
  busyUntil: string | null
  products: ShopProduct[]
  /** Of a shop whose pages have no prices, so that they are not asked for again every week. Missing in a file of an earlier version. */
  notFood?: PageWithout[]
}

let folder: string = config.dataDir
const listPath = () => resolve(folder, 'shop-products.json')
const picturesPath = () => resolve(folder, 'shop-pictures')

/** Biedronka 0000017529 is "biedronka-0000017529". */
export const keyOf = ({ chain, id }: Pick<ShopProduct, 'chain' | 'id'>): string => `${chain.toLowerCase()}-${id}`

interface Loaded extends ShopProductFile {
  /** When the file was written. */
  written: number
  byKey: Map<string, ShopProduct>
}

let loaded: Loaded | null = null

/** Tests keep a folder of their own. null: back to the real one. */
export function useShopProductsIn(path: string | null): void {
  folder = path ?? config.dataDir
  loaded = null
}

export const haveShopProducts = (): boolean => existsSync(listPath())

/** The products as they are in the file now; none without a file. */
export function shopProducts(): Loaded {
  const written = haveShopProducts() ? statSync(listPath()).mtimeMs : 0
  if (loaded?.written !== written) {
    const file: ShopProductFile = written === 0 ? { asOf: null, busyUntil: null, products: [] } : (JSON.parse(readFileSync(listPath(), 'utf8')) as ShopProductFile)
    loaded = { ...file, written, byKey: new Map(file.products.map((product) => [keyOf(product), product])) }
  }
  return loaded
}

/** Put in place whole, so that nobody reads half of it. */
export function writeShopProducts(file: ShopProductFile): void {
  mkdirSync(folder, { recursive: true })
  const next = `${listPath()}.new`
  writeFileSync(next, `${JSON.stringify(file)}\n`)
  renameSync(next, listPath())
}

const pictureFile = (key: string) => resolve(picturesPath(), `${key}.webp`)

export function writePicture(product: ShopProduct, webp: Buffer): void {
  mkdirSync(picturesPath(), { recursive: true })
  writeFileSync(pictureFile(keyOf(product)), webp)
}

/** null when the product has none, or its file is gone. */
export const readPicture = (product: ShopProduct): Promise<Buffer | null> => (product.picture === null ? Promise.resolve(null) : readFile(pictureFile(keyOf(product))).catch(() => null))

/** Takes away the photographs of products that are not in the list any more. */
export function forgetPictures(products: ShopProduct[]): void {
  if (!existsSync(picturesPath())) return
  const kept = new Set(products.map((product) => `${keyOf(product)}.webp`))
  for (const name of readdirSync(picturesPath())) if (/^(biedronka|lidl|dino)-\d+\.webp$/.test(name) && !kept.has(name)) rmSync(resolve(picturesPath(), name))
}
