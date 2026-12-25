/**
 * Delio, an online supermarket of the group that Żabka belongs to. Its pages answer a program as they answer anybody:
 * every one carries the menu, and that of a shelf 120 products at a time, each with its size, its price, the days of an offer
 * and photographs. What a product is made of stands only on the page of a product, but there it stands of two dozen
 * more that the shop would sell with it: on 2026-12-25 1346 pages said it of all but 9 of 7075 foods. So a week costs
 * some 130 questions, and those pages come to that the first time and again after three months. Barcodes are nowhere
 * but in what the photographs are called, of one product in five: 316 of 318 were those of the same thing in other shops.
 */
import { barcodeOf, localDateAt } from '@baseline/shared'
import { unlessGone } from '../../http/asking'
import { jsonAt } from '../../leaflets/sources'
import { isAsServed } from '../as-served'
import type { ShopValues } from '../facts'
import { possible } from '../labels'
import { carriedIn, inPlace } from '../maker-pages'
import { type Ask, type ListedShop, type PageSays, type Tile, amountOf } from '../tiles'

const SITE = 'https://delio.com.pl'

// ---- the shelves --------------------------------------------------------------------------------

interface Part {
  key: string
  name: string
  children: Part[]
}

/** Flowers among the vegetables, jugs among the water: what stands here is no food, whatever other shelf it stands on. */
const NO_FOOD = /^(?:Warzywa i owoce > Kwiaty|Dom i prezenty > Akcesoria domowe)$/
/** What a thing is. */
const KINDS = /^(?:Warzywa i owoce|Piekarnia|Nabiał|Mięso|Dania gotowe|Spiżarnia|Kawa|Woda|Mrożonki|Przekąski|Dla dziecka > Żywność|Alkohol > Bezalkoholowe)/
/** Who has made it, what it is without, or when it is eaten: a few things stand nowhere else. */
const OTHERS = /^(?:Prosto od|Zdrowa żywność)|> (?:Prosto od|Bez laktozy|Oszczędzaj|Słodycze świąteczne)/

/** A product is put down with the first shelf it is found on, so those that say what it is come before the others. null for one that has only offers, or things for the house. */
function turnOf(shelf: string): number | null {
  if (NO_FOOD.test(shelf)) return 0
  if (OTHERS.test(shelf)) return 2
  return KINDS.test(shelf) ? 1 : null
}

const MENU = '"categories":{"categories":'

interface Shelf {
  /** By their names, the widest first. */
  path: string[]
  address: string
  turn: number
}

function shelvesOn(html: string): Shelf[] {
  const carried = carriedIn(html)
  const at = carried.indexOf(MENU)
  if (at < 0) throw new Error('Delio has no menu')
  const { results } = jsonAt(carried, at + MENU.length) as { results: Part[] }
  return results
    .flatMap((part) => (part.children.length === 0 ? [[part]] : part.children.map((child) => [part, child])))
    .flatMap((parts) => {
      const path = parts.map(({ name }) => name.trim())
      const turn = turnOf(path.join(' > '))
      return turn === null ? [] : [{ path, address: `${SITE}/categories/${parts.map(({ key }) => key).join('/')}`, turn }]
    })
    .toSorted((a, b) => a.turn - b.turn)
}

// ---- what stands on them ------------------------------------------------------------------------

/** In grosze. */
interface Money {
  centAmount: number
}

interface Listed {
  sku: string
  name: string
  slug: string
  /** "simple-bundle" is a case of one thing, "complex-bundle" several things together. */
  productType: string
  price: { value: Money, discounted: { value: Money, discount: { validFrom: string | null, validUntil: string, isActive: boolean } } | null }
  attributes: {
    net_contain: number
    /** "g", "ml", "kg", "l", "szt.", "prod." */
    contain_unit: string
    contains_alcohol: boolean | null
    /** How much more it may weigh, where it is weighed when it is sold. */
    weight_surcharge_percent: number | null
  }
  imagesUrls: string[]
}

const LIST = '"categoryProducts":'

/** All that stands on a shelf; nothing where the shelf is gone. */
async function productsOn(ask: Ask, address: string): Promise<Listed[]> {
  const products: Listed[] = []
  for (let [page, total] = [1, 1]; products.length < total; page++) {
    const html = await (page === 1 ? ask(address).catch(unlessGone) : ask(`${address}?p=${page}`))
    if (html === '') return []
    const carried = carriedIn(html)
    const at = carried.indexOf(LIST)
    const list = at < 0 ? null : (jsonAt(carried, at + LIST.length) as { total: number, categoryResults: Listed[] })
    if (list === null || (list.total > 0 && list.categoryResults.length === 0)) throw new Error(`${address} has no products on page ${page}`)
    products.push(...list.categoryResults)
    total = list.total
  }
  return products
}

/** The same thing once more, cheaper as it has to be eaten soon. */
const EATEN_SOON = /^\s*\[(?:RATUJ|KRÓTKA DATA)\]/
const NOT_EATEN = /^\s*(?:filtry?|wkład|cylinder|butelka|elektrolity)(?!\p{L})|suplement diety|naticol/iu
const isFood = ({ name, productType, attributes }: Listed): boolean => !attributes.contains_alcohol && productType !== 'complex-bundle' && !EATEN_SOON.test(name) && !NOT_EATEN.test(name)

const DAY_MS = 86_400_000
/** An offer "until 2039" is what a thing costs. */
const LONGEST_OFFER_DAYS = 90

function priceOf({ value, discounted }: Listed['price']): Pick<Tile, 'priceGr' | 'regularPriceGr' | 'offerFrom' | 'offerTo'> {
  if (!discounted?.discount.isActive) return { priceGr: value.centAmount }
  const { discount: { validFrom, validUntil }, value: { centAmount: priceGr } } = discounted
  const begins = validFrom === null ? Date.now() : Date.parse(validFrom)
  if (Date.parse(validUntil) - begins > LONGEST_OFFER_DAYS * DAY_MS) return { priceGr }
  // Most end at ten in the morning, and some at midnight: the last whole day is the one before.
  return { priceGr, regularPriceGr: value.centAmount, offerFrom: validFrom && localDateAt(new Date(validFrom), 'Europe/Warsaw'), offerTo: localDateAt(new Date(validUntil), 'Europe/Warsaw', 12) }
}

/** As in "9_5_1_c_951c…8600_3664346350549.png" and "04002971296808_High_Protein_Skyr.png". Digits between letters are a piece of the number of the file. */
const BARCODE = /(?<![0-9a-z])\d{12,14}(?![0-9a-z])/gi

/** The barcode its photographs are called by. null where they are called by two. */
function barcodeIn(photos: readonly string[]): string | null {
  const names = photos.map((photo) => photo.slice(photo.lastIndexOf('/') + 1))
  const [barcode, ...others] = new Set(names.flatMap((name) => (name.match(BARCODE) ?? []).flatMap((code) => barcodeOf(code) ?? [])))
  return barcode !== undefined && others.length === 0 ? barcode : null
}

function tileOf({ sku, name, slug, price, attributes: { net_contain: amount, contain_unit: unit, weight_surcharge_percent: surcharge }, imagesUrls }: Listed, path: string[]): Tile {
  return {
    id: sku,
    // "[LUZ]", "[Hiszpania]"
    name: name.replace(/\[[^\]]*\]/g, ' '),
    url: `${SITE}/products/${slug}`,
    // The address itself answers 404: it needs one of the sizes the shop has it in.
    photo: imagesUrls[0]?.replace(/(?=\.\w+$)/, '-medium') ?? null,
    path,
    size: `${amount} ${unit}`,
    ...(surcharge && amount === 1 && unit === 'kg' && { byWeight: true }),
    ...priceOf(price),
    barcode: barcodeIn(imagesUrls),
    ...(path[0] === 'Dla dziecka' && { forChildren: true })
  }
}

// ---- what is in them ----------------------------------------------------------------------------

/** The rest of a product, as its page has it. Of the numbers some are numbers and some texts: "2.4", "<0.5". */
interface Recorded {
  sku: string
  name: string
  attributes: Listed['attributes'] & {
    product_brand: string | null
    bi_ingredients: string | null
    energy_value_kcal: unknown
    energy_value_kj: unknown
    bi_fat_content_total: unknown
    bi_fat_content_saturated_fatty_acids: unknown
    bi_carbohydrate_content: unknown
    bi_carbohydrate_content_sugars: unknown
    bi_protein_content: unknown
    bi_salt_content: unknown
  }
}

function numberIn(value: unknown): number | null {
  const [digits] = /\d+(?:[.,]\d+)?/.exec(String(value ?? '')) ?? []
  return digits === undefined ? null : Number(digits.replace(',', '.'))
}

const KJ_IN_KCAL = 4.184

/** What the energy may be, the likeliest first: now and then kcal and kJ stand in each other's place, or only the kJ are wrong. */
function energiesOf(kcal: number | null, kJ: number | null): number[] {
  if (kcal === null) return kJ === null ? [] : [Math.round(kJ / KJ_IN_KCAL)]
  return kJ !== null && kJ > 0 && kcal > kJ ? [kJ, kcal] : [kcal]
}

function valuesOf({ energy_value_kcal, energy_value_kj, ...attributes }: Recorded['attributes']): ShopValues | null {
  const rest = {
    proteinG: numberIn(attributes.bi_protein_content),
    fatG: numberIn(attributes.bi_fat_content_total),
    satFatG: numberIn(attributes.bi_fat_content_saturated_fatty_acids),
    carbsG: numberIn(attributes.bi_carbohydrate_content),
    sugarsG: numberIn(attributes.bi_carbohydrate_content_sugars),
    saltG: numberIn(attributes.bi_salt_content)
  }
  const [values] = energiesOf(numberIn(energy_value_kcal), numberIn(energy_value_kj)).flatMap((kcal) => possible({ kcal, ...rest }) ?? [])
  // A part is not more than the whole.
  return values && (values.satFatG ?? 0) <= values.fatG && (values.sugarsG ?? 0) <= values.carbsG ? values : null
}

/** What stands before the first thing in a list. */
const BEFORE_LIST = /^[^\p{L}\p{N}]*(?:(?:lista |wykaz )?składnik(?:i|ów)(?: produktu)?\s*[:–-][^\p{L}\p{N}]*)?/iu

function saidIn({ name, attributes }: Recorded, carried: string): PageSays {
  const ingredients = inPlace(attributes.bi_ingredients, carried).replace(/<[^>]*>/g, ' ').replace(BEFORE_LIST, '').trim()
  const per100 = valuesOf(attributes)
  const isOfTheDish = per100 !== null && isAsServed({ name, ...amountOf(name, `${attributes.net_contain} ${attributes.contain_unit}`), ingredients }, per100)
  return { brand: attributes.product_brand, ingredients, per100: isOfTheDish ? null : per100 }
}

/** The page's own product, one of a bundle, and those that go with it. */
const RECORD = /\{"(?:__typename":"(?:BundleItem)?Product|sku)"/g

/** Of every product the page has a whole record of. */
function recordsOn(html: string): Map<string, PageSays> {
  const carried = carriedIn(html)
  const records = [...carried.matchAll(RECORD)].map(({ index }) => jsonAt(carried, index) as Partial<Recorded>)
  return new Map(records.flatMap((record) => (record.attributes && 'bi_ingredients' in record.attributes ? [[record.sku!, saidIn(record as Recorded, carried)]] : [])))
}

export const delio: ListedShop = {
  chain: 'Delio',
  hosts: ['delio.com.pl'],
  photos: ['images.prod.lait.app'],
  async list(ask, tell) {
    const noFood = new Set<string>()
    const tiles = new Map<string, Tile>()
    for (const { path, address, turn } of shelvesOn(await ask(`${SITE}/`))) {
      const products = await productsOn(ask, address)
      for (const product of products) {
        if (turn === 0) noFood.add(product.sku)
        else if (isFood(product) && !noFood.has(product.sku) && !tiles.has(product.sku)) tiles.set(product.sku, tileOf(product, path))
      }
      tell(`${products.length} on ${path.join(' > ')}`)
    }
    if (tiles.size === 0) throw new Error('Delio lists no food')
    return tiles.values()
  },
  page: {
    of: ({ url }) => url,
    read: (html, { id }) => recordsOn(html).get(id) ?? null,
    others: recordsOn
  }
}
