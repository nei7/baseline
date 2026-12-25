/**
 * Frisco, an online supermarket. Its pages send a program away ("unsupported browser"), so they are never asked for. But
 * it has one file with everything it sells, which answers without a key and which its robots.txt offers for personal
 * use: 52 MB and 15 278 products on 2026-12-25, about two thirds of them food. A product has its barcode, size, price
 * and photograph there, the last day of an offer, and all of its shelves, but not a word of what is in it. So one
 * question a week is all there is to ask.
 */
import { localDateAt } from '@baseline/shared'
import { eachInLists } from '../json-lists'
import type { ListedShop, Tile } from '../tiles'

const FEED = 'https://commerce.frisco.pl/api/v1/integration/feeds/public?language=pl'

/** What is taken of a product. There is much more. */
interface Listed {
  productId: string
  ean: string
  brand: string
  /** "Nastro Azzurro" of Peroni: a part of the name that stands apart. */
  subbrand?: string
  name: { pl: string }
  description?: string
  /** How much there is in all, also of a case of several. */
  grammage: number
  unitOfMeasure: string
  /** The numbers of its shelves, the narrowest first. */
  primaryCategory?: { parentPath: string }
  /** Every shelf it stands on, with its name. */
  categories?: { categoryId: string, name: { pl: string } }[]
  isAlcohol?: boolean
  alcoholByVolume?: number
  price?: { price?: number, priceBeforeDiscount?: number, validTo?: string }
  productUrl: string
  imageUrl?: string
}

const UNITS: Record<string, string> = { Kilogram: 'kg', Litre: 'l', Piece: 'szt.' }

/** Shelves with nothing but food and drinks. */
const FOOD = /^(?:dania gotowe|kawa|mięso|mrożone|nabiał|napoje|ryby|słodycze|spiżarnia|warzywa|z piekarni)/i
/** Food for small children stands among nappies and toys. */
const FOR_CHILDREN = /^Dla malucha i rodziców > (?:Deserki|Kaszki|Mleka modyfikowane|Przekąski|Soki|Zupki)/
/** So do bars, sauces without sugar and drinks for sport, among things for health. */
const FOR_SPORT = /^(?:Zdrowie i suplementy > (?:Batony|Shoty|Elektrolity)|Suplementy ALLNUTRITION > Żywność dietetyczna)/
const PILLS = /(?<!\p{L})(?:tabl?|kaps)(?:\.|let|uł)|saszetki elektrolit/iu
/** Among the bars and the drinks for sport. On a shelf of food it is a syrup or a tea, which by law is called that too (shelves.ts). */
const SUPPLEMENT = /(?<!\p{L})suplement diety(?!\p{L})/iu
/** What comes with coffee and breakfast stands among them. */
const NOT_EATEN = /^(?:filiżank\p{L}*|kubek firmowy|zestaw kubków|shaker|torba)(?!\p{L})/iu
/** On the shelf of alcohol what has none says so. There is a bucket for bottles, too. */
const SOBER = /bezalkohol|(?<!\d)0 ?%/i
/** By law a drink with up to that much, in percent, has none. */
const MOST_ALCOHOL = 0.5

function isFood({ name, description = '', isAlcohol, alcoholByVolume = 0 }: Listed, shelves: string): boolean {
  if (isAlcohol || alcoholByVolume > MOST_ALCOHOL || NOT_EATEN.test(name.pl)) return false
  if (shelves.startsWith('Alkohole')) return SOBER.test(`${shelves} ${name.pl}`)
  return FOOD.test(shelves) || (!SUPPLEMENT.test(`${name.pl} ${description}`) && (FOR_CHILDREN.test(shelves) || (FOR_SPORT.test(shelves) && !PILLS.test(name.pl))))
}

/** Its own shelves, the widest first; none when it has not been put on one yet. The others it stands on are of an occasion. */
function pathOf({ primaryCategory, categories = [] }: Listed): string[] {
  const names = new Map(categories.map(({ categoryId, name }) => [categoryId, name.pl.trim()]))
  return primaryCategory?.parentPath.split(',').reverse().flatMap((id) => names.get(id) ?? []) ?? []
}

const inGrosze = (zloty: number): number => Math.round(zloty * 100)

/** "(cena zawiera 1 zł kaucji za butelkę)": what one gets back for the bottle is no part of the price. */
const depositIn = (name: string): number => Number(/cena zawiera (\d+(?:,\d+)?) zł kaucji/i.exec(name)?.[1]?.replace(',', '.') ?? 0)

/** One "to 2026-12-31T00:00" ends with the day before, and so does one that ends five minutes later. */
const lastDay = (validTo: string): string => localDateAt(new Date(validTo), 'Europe/Warsaw', 1)

function tileOf(product: Listed): Tile | null {
  const path = pathOf(product)
  const shelves = path.join(' > ')
  if (!isFood(product, shelves)) return null
  const { price: { price, priceBeforeDiscount = 0, validTo } = {} } = product
  const deposit = depositIn(product.name.pl)
  return {
    id: product.productId,
    name: [product.subbrand, product.name.pl].filter(Boolean).join(' '),
    brand: product.brand,
    url: product.productUrl,
    photo: product.imageUrl ?? null,
    path,
    size: `${product.grammage} ${UNITS[product.unitOfMeasure] ?? ''}`,
    priceGr: price === undefined ? null : inGrosze(price - deposit),
    ...(price !== undefined && priceBeforeDiscount > price && { regularPriceGr: inGrosze(priceBeforeDiscount - deposit), offerTo: validTo ? lastDay(validTo) : null }),
    barcode: product.ean,
    ...(FOR_CHILDREN.test(shelves) && { forChildren: true })
  }
}

export const frisco: ListedShop = {
  chain: 'Frisco',
  hosts: ['commerce.frisco.pl'],
  photos: ['res.cloudinary.com'],
  async list(ask, tell) {
    const tiles: Tile[] = []
    let all = 0
    await eachInLists(ask, FEED, (list, one) => {
      if (list !== 'products') return
      all++
      const tile = tileOf(one as Listed)
      if (tile) tiles.push(tile)
    })
    if (tiles.length === 0) throw new Error('Frisco has no food in its feed')
    tell(`${tiles.length} of the ${all} products in the feed are food`)
    return tiles
  }
}
