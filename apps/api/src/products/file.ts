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
import { type Aisle, type FoodCategory, type ListedBy, type LocalDate, type OfferUnit, addDays } from '@baseline/shared'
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
  /** Its number in the shop, at Glovo, or its barcode: whoever lists it. */
  id: string
  /** Who says that the chain has it. Missing: its own site. */
  listedBy?: Exclude<ListedBy, 'site'>
  /** Of one only Open Food Facts knows of: the day of its last photograph there. */
  photographedOn?: LocalDate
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
  /** In grosze, outside an offer, or one that holds only until `priceTo`. */
  priceGr: number | null
  /** The first and the last day of the price, where the site names them, as that of Lidl does. */
  priceFrom?: LocalDate | undefined
  priceTo?: LocalDate | undefined
  per100: ShopValues | null
  /** As the page writes them out. */
  ingredients: string | null
  /** Sold as food for small children, whatever its name says: it is not scored, nor guessed at from food for grown-ups. */
  forChildren?: true
  /** The number of the product on whose page it stands as one of its kinds ("z grzybami"), where it has a number of its own. */
  kindOf?: string
}

/** A price the site had, from the first day it was read to the last. */
export interface SeenPrice extends Pick<ProductFacts, 'amount' | 'unit'> {
  priceGr: number
  from: LocalDate
  to: LocalDate
  /** The site itself named its days, so it is a price for that time only. */
  onOffer?: true
  /** Missing: the site of the chain. */
  by?: 'glovo'
}

export interface ShopProduct extends ProductFacts {
  chain: ShopSite
  /** The day its page was read, or the list it stands in; of a price of the site also the day of that. */
  readOn: LocalDate
  /** Of a product Glovo has: its number there, and the day of its price, null where the price above is not from there. The barcode above is from there too, where the site has none. */
  glovo?: { id: string, pricedOn: LocalDate | null }
  /** The address of the photograph that is kept here, of the shop or, where that has none, of Open Food Facts; null while there is none. */
  picture: string | null
  /** Its prices so far, the last one last. Missing where there was none, and in a file of an earlier version, which knows only the last. */
  prices?: SeenPrice[]
}

/** How long a price stays in the history of a product. */
const PRICES_DAYS = 730

type PriceFacts = Pick<ProductFacts, 'priceGr' | 'amount' | 'unit' | 'priceFrom' | 'priceTo'> & Pick<SeenPrice, 'by'>

/** What a page read on a day says of the price: seen on that day or, where it names the days, holding on those. */
const seenOn = ({ priceGr, amount, unit, priceFrom, priceTo, by }: PriceFacts, day: LocalDate): SeenPrice | null =>
  priceGr === null ? null : priceTo === undefined ? { priceGr, amount, unit, from: day, to: day, ...(by && { by }) } : { priceGr, amount, unit, from: priceFrom ?? day, to: priceTo, onOffer: true }

/** The prices the site, or Glovo, had for a product, as far as the file knows. A price of Glovo is not from the day the page was read. */
export const sitePrices = (product: ShopProduct): SeenPrice[] => product.prices ?? [product.glovo ? null : seenOn(product, product.readOn)].filter((price) => price !== null)

/** Those not older than anybody would ask about. */
export const keptPrices = (prices: readonly SeenPrice[], today: LocalDate): SeenPrice[] => prices.filter(({ to }) => to > addDays(today, -PRICES_DAYS))

/** The prices of a product after its page was read again: the same price goes on, and another one begins. */
export function pricesWith(before: readonly SeenPrice[], facts: PriceFacts, today: LocalDate): Pick<ShopProduct, 'prices'> {
  const prices = keptPrices(before, today)
  // On offer the site may say only what it costs now, which is no price of the product.
  const next = seenOn(facts, today)
  const last = prices.at(-1)
  if (next && last && last.priceGr === next.priceGr && last.amount === next.amount && last.unit === next.unit && last.by === next.by && last.onOffer === next.onOffer && (!next.onOffer || next.from <= last.to)) prices[prices.length - 1] = { ...last, to: next.to }
  else if (next) prices.push(next)
  return prices.length > 0 ? { prices } : {}
}

/** A page of a product that had no food on it, or was not there any more. */
export interface PageWithout {
  chain: ShopSite
  /** Of a page only its address is known of, the end of that. */
  id: string
  readOn: LocalDate
}

export interface ShopProductFile {
  /** The day the shops were last looked through; null when that has not come to an end yet. */
  asOf: LocalDate | null
  /** Somebody is looking through them, as far as anybody knows, until then: an instant. */
  busyUntil: string | null
  products: ShopProduct[]
  /** The day Glovo was last looked through. Missing where it was not yet, and in a file of an earlier version. */
  glovoAsOf?: LocalDate
  /** So that they are not asked for again every week. Not of Lidl. Missing in a file of an earlier version. */
  notFood?: PageWithout[]
  /** What products that are not listed any more have cost, by their keys: many of them come back. Missing in a file of an earlier version. */
  past?: Record<string, SeenPrice[]>
}

let folder: string = config.dataDir
/** A file of the data folder. */
export const inDataFolder = (name: string): string => resolve(folder, name)
const listPath = () => inDataFolder('shop-products.json')
const picturesPath = () => inDataFolder('shop-pictures')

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
export function writeWhole(path: string, content: unknown): void {
  mkdirSync(folder, { recursive: true })
  const next = `${path}.new`
  writeFileSync(next, `${JSON.stringify(content)}\n`)
  renameSync(next, path)
}

export const writeShopProducts = (file: ShopProductFile): void => writeWhole(listPath(), file)

const pictureFile = (key: string) => resolve(picturesPath(), `${key}.webp`)

export function writePicture(product: ShopProduct, webp: Buffer): void {
  mkdirSync(picturesPath(), { recursive: true })
  writeFileSync(pictureFile(keyOf(product)), webp)
}

/** null when the product has none, or its file is gone. */
export const readPicture = (product: ShopProduct): Promise<Buffer | null> => (product.picture === null ? Promise.resolve(null) : readFile(pictureFile(keyOf(product))).catch(() => null))

/** Takes away the photographs of products that are not in the list any more, or have none there. */
export function forgetPictures(products: ShopProduct[]): void {
  if (!existsSync(picturesPath())) return
  const kept = new Set(products.flatMap((product) => (product.picture === null ? [] : [`${keyOf(product)}.webp`])))
  for (const name of readdirSync(picturesPath())) if (/^(biedronka|lidl|dino)-\d+\.webp$/.test(name) && !kept.has(name)) rmSync(resolve(picturesPath(), name))
}
