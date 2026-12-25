/**
 * What the makers say of their products, and what Lisek and Open Food Facts said of single barcodes, in the
 * data folder of this server (folder.ts): maker-products.json, made by maker-refresh.ts. It is not in the
 * repository. Without it the app works as before, and nobody is asked. Pages with nothing on them are in it
 * too, so that they are not asked for again every week.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import type { LocalDate } from '@baseline/shared'
import type { ShopValues } from './facts'
import { inDataFolder, writeWhole } from './folder'
import type { MakerFacts } from './maker-pages'

export interface MakerPage {
  /** Of the maker: its host. */
  host: string
  /** For a person to look at. */
  url: string
  readOn: LocalDate
  /** Mostly one. None on a page without a product, or that is gone. */
  products: MakerFacts[]
}

/** What somebody has under a barcode. All null: nothing. */
export interface BarcodeAnswer {
  readOn: LocalDate
  name: string | null
  ingredients: string | null
  per100: ShopValues | null
}

export interface MakerProductFile {
  /** Somebody is reading the pages, as far as anybody knows, until then: an instant. */
  busyUntil: string | null
  /** The day each maker was last looked through to the end, by its host. */
  looked: Record<string, LocalDate>
  pages: MakerPage[]
  /** By the barcode, what the shop Lisek says (lisek.ts). */
  lisek: Record<string, BarcodeAnswer>
  /** By the barcode, what Open Food Facts has now, where its copy (nutrition/product-catalog.ts) has less. */
  openFoodFacts: Record<string, BarcodeAnswer>
}

const EMPTY: MakerProductFile = { busyUntil: null, looked: {}, pages: [], lisek: {}, openFoodFacts: {} }
const path = () => inDataFolder('maker-products.json')

let loaded: { at: string, file: MakerProductFile } | null = null

export const haveMakerProducts = (): boolean => existsSync(path())

/** Another one when the file has changed, and the same after a restart. */
export const makersStamp = (): string => (haveMakerProducts() ? `${path()} ${statSync(path()).mtimeMs}` : path())

/** What is in the file now; nothing without a file. It is the same object until the file changes. */
export function makerProducts(): MakerProductFile {
  const at = makersStamp()
  if (loaded?.at !== at) loaded = { at, file: at === path() ? EMPTY : (JSON.parse(readFileSync(path(), 'utf8')) as MakerProductFile) }
  return loaded.file
}

export const writeMakerProducts = (file: MakerProductFile): void => writeWhole(path(), file)
