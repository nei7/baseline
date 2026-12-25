/**
 * Open Food Facts, the open database of products volunteers type in from labels. The server asks
 * it, never the phone or the browser: what leaves is a barcode and the address of whoever runs
 * this server.
 */
import type { BarcodeProduct } from '@baseline/shared'
import { config } from '../config'
import { Refused } from '../http/asking'
import { throttle } from '../http/throttle'
import { wholeListIn } from './printed-list'
import { pictureNamed } from './product-catalog'

const PRODUCTS = 'https://world.openfoodfacts.org/api/v3.4/product/'
// 3.4 is the last version with the values per 100 g in plain fields. The structure that replaces
// them in 3.5 is marked as still changing, and mixes in values estimated from the ingredients.
const FIELDS = 'product_name,product_name_pl,brands,serving_quantity,serving_quantity_unit,nutriments'
const PATIENCE_MS = 6000

export type OpenFoodFactsAnswer = { outcome: 'found', product: BarcodeProduct } | { outcome: 'unknown' | 'unavailable' | 'disabled' }

interface Connection {
  contact: string | null
  fetch: typeof fetch
  /** Before a lookup nobody waits for. */
  pauseMs?: number
  /** Before a picture that is kept: plain files, of which the server may want a thousand at once. */
  picturePauseMs?: number
}
const real: Connection = { contact: config.openFoodFacts.contact, fetch: (...request) => fetch(...request), pauseMs: 10_000, picturePauseMs: 1000 }
let connection = real

/** They allow 15 lookups a minute from one address, which all the people of this server share. */
const limit = () => throttle(14, 60_000)
let allowed = limit()

/** Tests answer in place of Open Food Facts. */
export function replaceOpenFoodFacts(stand: Connection | null): void {
  connection = stand ?? real
  allowed = limit()
}

const asRecord = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {})

/** A number as they send it, which is now and then a text. Anything a label could not say is left out. */
function amount(value: unknown, max: number, digits = 2): number | null {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN
  return Number.isFinite(number) && number >= 0 && number <= max ? Number(number.toFixed(digits)) : null
}

function words(value: unknown, max: number): string | null {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max).trim() : ''
  return text === '' ? null : text
}

export function toProduct(answer: unknown): BarcodeProduct | null {
  const product = asRecord(asRecord(answer).product)
  const values = asRecord(product.nutriments)
  const per100 = (key: string, max = 100, digits = 2) => amount(values[`${key}_100g`], max, digits)
  const kj = per100('energy-kj', 3800) ?? per100('energy', 3800)
  const found: BarcodeProduct = {
    name: words(product.product_name_pl, 120) ?? words(product.product_name, 120),
    brand: words(typeof product.brands === 'string' ? product.brands.split(',')[0] : null, 80),
    kcal: per100('energy-kcal', 900, 1) ?? (kj === null ? null : amount(kj / 4.184, 900, 0)),
    proteinG: per100('proteins'),
    fatG: per100('fat'),
    carbsG: per100('carbohydrates'),
    fiberG: per100('fiber'),
    sugarsG: per100('sugars'),
    satFatG: per100('saturated-fat'),
    saltG: per100('salt', 100, 3),
    // A millilitre is taken for a gram, as on the rest of the label of a drink.
    servingG: ['g', 'ml'].includes(String(product.serving_quantity_unit ?? 'g')) ? amount(product.serving_quantity, 5000, 1) : null
  }
  if (found.servingG !== null && found.servingG < 1) found.servingG = null
  // A page somebody opened and left empty helps nobody.
  const { servingG, brand, ...rest } = found
  return Object.values(rest).some((value) => value !== null) ? found : null
}

const LARGEST_PICTURE = 500_000

/** null where there is no small JPEG. They are plain files and, unlike the lookups, need no address to write to. */
async function pictureAt(address: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const { contact, fetch: send } = connection
  const response = await send(address, { headers: { 'User-Agent': `Baseline/${config.version}${contact ? ` (${contact})` : ''}` }, redirect: 'error', signal: AbortSignal.timeout(PATIENCE_MS) })
  if (response.status === 404 || response.status === 410) return null
  if (!response.ok) throw new Refused(new URL(address).hostname, response.status)
  const picture = new Uint8Array(await response.arrayBuffer())
  return picture[0] === 0xff && picture[1] === 0xd8 && picture.length <= LARGEST_PICTURE ? picture : null
}

/** A picture of a product, for the browser, which connects to nobody but this server. null also when they do not answer. */
export async function fetchProductPicture(address: string): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    return await pictureAt(address)
  } catch (error) {
    console.warn(`Open Food Facts sent no picture: ${error instanceof Error ? error.message : String(error)}`)
    return null
  }
}

/** @param barcode 8 or 13 digits, already checked: it becomes a part of the address. */
async function lookUp(barcode: string, fields: string): Promise<{ outcome: 'found', answer: unknown } | { outcome: 'unknown' | 'unavailable' | 'disabled' }> {
  const { contact, fetch: send } = connection
  if (!contact) return { outcome: 'disabled' }
  if (!allowed('all')) return { outcome: 'unavailable' }
  try {
    const response = await send(`${PRODUCTS}${barcode}?fields=${fields}`, {
      headers: { 'User-Agent': `Baseline/${config.version} (${contact})`, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(PATIENCE_MS)
    })
    if (response.status === 404) return { outcome: 'unknown' }
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return { outcome: 'found', answer: await response.json() }
  } catch (error) {
    console.warn(`Open Food Facts did not answer: ${error instanceof Error ? error.message : String(error)}`)
    return { outcome: 'unavailable' }
  }
}

/** @param barcode as for a lookup. */
export async function askOpenFoodFacts(barcode: string): Promise<OpenFoodFactsAnswer> {
  const found = await lookUp(barcode, FIELDS)
  if (found.outcome !== 'found') return found
  const product = toProduct(found.answer)
  return product ? { outcome: 'found', product } : { outcome: 'unknown' }
}

/** Before a lookup the server makes by itself: it takes its time, so that most lookups of a minute are left to people who have the product in their hands. */
async function unhurried(): Promise<void> {
  const { contact, pauseMs = 0 } = connection
  if (contact) await pause(pauseMs)
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** A picture that the server keeps. null where they have none there. Throws when they do not answer: another time they may. */
export async function keepProductPicture(address: string): Promise<Uint8Array<ArrayBuffer> | null> {
  await pause(connection.picturePauseMs ?? 0)
  return pictureAt(address)
}

/**
 * The address of the picture of the front of a product; null when they have none, or do not answer.
 * @param barcode as for a lookup.
 */
export async function askForPicture(barcode: string): Promise<string | null> {
  await unhurried()
  const found = await lookUp(barcode, 'image_front_url')
  const address = found.outcome === 'found' ? asRecord(asRecord(found.answer).product).image_front_url : null
  return typeof address === 'string' && pictureNamed(address, barcode) !== null ? address : null
}

/** Without an address to write to, nobody is looked up. */
export const isOpenFoodFactsAsked = (): boolean => connection.contact !== null

export type LabelAnswer = { outcome: 'found', product: BarcodeProduct | null, ingredients: string | null } | { outcome: 'unknown' | 'unavailable' | 'disabled' }

/**
 * What the label of a product says there now, for the server itself: the copy it has is some weeks
 * old, and knows only products with values. The list of ingredients only in Polish.
 * @param barcode as for a lookup.
 */
export async function askForLabel(barcode: string): Promise<LabelAnswer> {
  await unhurried()
  const found = await lookUp(barcode, `${FIELDS},ingredients_text_pl`)
  if (found.outcome !== 'found') return found
  // Not the main one, ingredients_text: it may be in any language.
  const text = asRecord(asRecord(found.answer).product).ingredients_text_pl
  return { outcome: 'found', product: toProduct(found.answer), ingredients: typeof text === 'string' ? wholeListIn(text, barcode) : null }
}
