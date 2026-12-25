/**
 * What the lists of the shops say, each in its own way, made into one kind of product. A file for each
 * chain (chains/) reads its site into tiles, in the words of the shop; from here on all are treated
 * alike: the brand goes from the name, the size becomes a number, the shelf one of ours, and what cannot be
 * true, or is not whole, is left out.
 */
import { type Deliverer, type FoodCategory, type LocalDate, type OfferUnit, barcodeOf } from '@baseline/shared'
import type { Get } from '../http/asking'
import { packed } from '../leaflets/sources'
import { isWholeList } from '../nutrition/printed-list'
import { brandAsWritten, squeezed } from '../nutrition/product-catalog'
import { type ProductFacts, type SeenPrice, type ShopValues, isOwnNumber } from './facts'
import { possible } from './labels'
import { type Place, placeOn } from './shelves'
import { apart, spoken } from './sites'

/** A product as the list of a shop has it. What the shop does not say is null, or missing. */
export interface Tile {
  /** Its number in the shop, the same every week: letters without accents, digits, "-" and "_", 80 at most. */
  id: string
  /** With the brand in front of it, behind it, or without, and with the size at the end or without. */
  name: string
  brand?: string | null
  /** Its page, or where there is none the list it stands in: for a person to look at. */
  url: string
  photo?: string | null
  /** The shelves it stands on, as the shop calls them, the widest first. */
  path: readonly string[]
  /** As written: "6 x 330 ml", "1,5 kg". Where the name ends with one, that one counts; but a weight here goes before a count there. */
  size?: string | null
  /** The price is for a kilogram of it, whatever a piece weighs. */
  byWeight?: boolean
  /** What it costs today, in grosze. */
  priceGr?: number | null
  /** What it costs without the offer it is on today. */
  regularPriceGr?: number | null
  /** The days of the offer, where the shop names them. */
  offerFrom?: LocalDate | null
  offerTo?: LocalDate | null
  barcode?: string | null
  /** As written, all of it. */
  ingredients?: string | null
  /** In 100 g, or in 100 ml, of what is in the pack. */
  per100?: { [Row in keyof ShopValues]?: number | null } | null
  /** Sold as food for small children. */
  forChildren?: boolean
  /** Which of its shops it is from, where each has a range and prices of its own: "Warszawa, Bielany". */
  shop?: string | null
  /** Who delivers from the shop and shows this, where it is not the shop itself. The price is theirs then. */
  listedBy?: Deliverer | null
}

/** What only the page of a product says. */
export type PageSays = Pick<Tile, 'brand' | 'barcode' | 'ingredients' | 'per100' | 'photo' | 'forChildren'>

/** Asks a shop for a page, as text; or for a file that holds all of it, in pieces. */
export interface Ask extends Get {
  inPieces: (url: string, take: (piece: Buffer) => void) => Promise<void>
}

/** A shop whose lists say almost all of its products (chains/). */
export interface ListedShop {
  /** As in the list of shops (chainOfShop). */
  chain: string
  /** The only hosts asked for lists and pages. */
  hosts: readonly string[]
  /** The hosts its photographs are on. */
  photos: readonly string[]
  /** How many times longer than usual to wait before each question, where the site asks for that. */
  pace?: number
  /**
   * The certificate its site should send along with its own and does not, as text. It only shows the way to one that is trusted
   * anyway: nothing is trusted because of it, unless it is signed by itself, and one of those does not belong here.
   */
  certificate?: string
  /**
   * All the food it has. What is no food is left out here, where the shelves alone say so.
   * Throws where a list cannot be read to its end: half of them would look as if the rest were gone.
   * @param tell how far it is, for whoever has started it by hand.
   */
  list(ask: Ask, tell: (text: string) => void): Promise<Iterable<Tile>>
  /** What a list does not say: mostly what is in it, now and then the barcode. */
  page?: {
    /** The address to ask for, on one of the hosts; null for one whose page would say nothing more. */
    of(product: ProductFacts): string | null
    /** What to say besides the address: which of its shops is meant, or that the answer may come packed. */
    headers?(product: ProductFacts): Record<string, string>
    /** null where it is the page of no product any more. */
    read(html: string, product: ProductFacts): PageSays | null
    /** Where the page says as much of others too, that by their numbers: theirs are not asked for then. */
    others?(html: string): ReadonlyMap<string, PageSays>
  }
  /** The numbers its site still has, of things that stood on a list once and are on none any more: these are not gone. */
  still?(ask: Ask): Promise<ReadonlySet<string>>
  /** After so many days without it on a list a product is gone: longer than usual where the lists have only what is on offer. */
  keptDays?: number
}

/** A product made of a tile, and the price it has for some days only, next to the one it has always. */
export interface Taken {
  facts: ProductFacts
  offer: SeenPrice | null
}

const NUMBER = /^[A-Za-z0-9](?:[\w-]{0,79})$/

/** "MLEKO UHT 3,2% 1L" is not to be shouted. Units keep the way they are written. */
const calm = (name: string): string => {
  const letters = name.replace(/[^\p{L}]/gu, '')
  return letters.length > 5 && letters.replace(/[^\p{Lu}]/gu, '').length > 0.8 * letters.length ? name.toLowerCase() : name
}

/** What one gets back for the bottle: "1,5l + kaucja 50 gr", "do ceny doliczana jest kaucja 1 zł", "0.5L PET KAUCJA", "(cena zawiera 1 zł kaucji za butelkę)". */
const DEPOSIT = /\s*(?:\(?cena zawiera|do ceny|\+)?[^\p{L}\d]*(?:(?:dolicz\p{L}*|jest|\d+(?:[.,]\d+)?\s*(?:zł|gr))[^\p{L}\d]*)*kaucj.*$/iu
export const withoutDeposit = (name: string): string => name.replace(DEPOSIT, '')
/** Without that, and without "*" and "#", as in "*ANDECHSER Jogurt": the shop means something by them, but does not say what. */
const unmarked = (name: string): string => withoutDeposit(name).replace(/\s+/g, ' ').replace(/^[\s*#]+|[\s*#]+$/g, '')

const UNITS: [RegExp, (count: number) => string][] = [
  [/(\d+(?:[.,]\d+)?)\s*(?:dag|dkg)(?!\p{L})/giu, (count) => `${count * 10} g`],
  [/(\d+(?:[.,]\d+)?)\s*cl(?!\p{L})/giu, (count) => `${count * 10} ml`],
  [/(\d+(?:[.,]\d+)?)\s*(?:litr(?:y|ów|a)?|ltr)(?!\p{L})/giu, (count) => `${count} l`],
  [/(\d+(?:[.,]\d+)?)\s*(?:gram(?:ów|y)?|gr)(?!\p{L})/giu, (count) => `${count} g`],
  [/(\d+(?:[.,]\d+)?)\s*sztuk[ai]?(?!\p{L})/giu, (count) => `${count} szt`]
]
/** "100 torebek x 2 g", "25tx2g", "88szt.*2g" */
const COUNTED = /(\d+)\s*(?:szt|sasz|toreb|kopert|kaps|tabl|porcj|opak|kost[ek]|tb|t)\p{L}*\.?\s*[x×*]\s*(?=\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l)(?!\p{L}))/giu
/** "(20 tb.) 3.5 g" is what one bag holds, as nobody makes bags of 0.2 g. "(20 torebek) 30 g" is all of them. */
const BAGS = /\((\d+)\s*(?:tb|toreb|sasz)\p{L}*\.?\)\s*(\d+(?:[.,]\d+)?)\s*g(?!\p{L})/giu
const LEAST_IN_A_BAG = 0.3
const inBags = (whole: string, count: string, grams: string): string => (Number(grams.replace(',', '.')) < LEAST_IN_A_BAG * Number(count) ? `${count} x ${grams} g` : whole)
/** Every size in the units the app knows: "25 dag" is 250 g, and "20*2g" is 20 x 2g. */
const inUnits = (text: string): string =>
  UNITS.reduce(
    (all, [unit, say]) => all.replace(unit, (_, count: string) => say(Math.round(Number(count.replace(',', '.')) * 1000) / 1000)),
    text.replace(COUNTED, '$1 x ').replace(/(?<=\d)\s?[*×]\s?(?=\d)/g, ' x ').replace(BAGS, inBags)
  )

/** "880 g / 430 g" is what is in the tin, and what is left without the juice. */
const WITH_JUICE = /(\d+(?:[.,]\d+)?\s*(?:g|kg|ml|l))\s*\/\s*\d+(?:[.,]\d+)?\s*(?:g|kg|ml|l)\s*$/i
/** Where "Tuszka z kurczaka 1400-2100 g" ends is no size. */
const AT_END = /(?:(?:\d+\s*x\s*)?(?<![\d.,]|\d[-–])\d+(?:[.,]\d+)?)\s*(?:kg|g|ml|l|szt\.?)\s*$/i
const atEnd = (text: string): string | undefined => WITH_JUICE.exec(text)?.[1] ?? AT_END.exec(text)?.[0]
/** "370 g + 30 g gratis", "250 g + sos 25 ml", "2 x 84 g + 2 x 78 g" */
const TOGETHER = /(?<![\d.,])(?:\d+\s*x\s*)?\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l)(?:\s*\+\s*(?:\p{L}+\s+)?(?:\d+\s*x\s*)?\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l))+(?=\s*(?:gratis)?\s*$)/iu

type Amount = ReturnType<typeof packed>
/** All of what a pack has in several parts, but for the sauce that goes with it. */
function whole(text: string): Amount {
  const [first, ...others] = (TOGETHER.exec(text)?.[0].split('+') ?? []).map(packed)
  if (!first || first.amount === null) return packed(atEnd(text))
  return { amount: others.reduce((sum, { amount, unit }) => sum + (unit === first.unit ? amount : 0), first.amount), unit: first.unit }
}
const isWeighed = ({ unit }: Amount): boolean => unit !== null && unit !== 'piece'
const PIECES = /(?<![\d.,])(\d+)\s*szt(?!\p{L})/iu
/** "Jaja 10 szt. BIO" is one pack to the shop, and the name says what is in it. */
function unpacked(pack: Amount, called: string): Amount {
  const inside = Number(PIECES.exec(called)?.[1] ?? 1)
  return pack.unit === 'piece' && pack.amount === 1 && inside > 1 ? { ...pack, amount: inside } : pack
}

/** How much is in a pack, by the end of its name or, where that says nothing, by the size next to it. */
export function amountOf(name: string, size: string | null | undefined): Amount {
  const [called, written] = [inUnits(name), inUnits(size ?? '')]
  const inName = whole(called)
  const beside = [whole(written), packed(written)].find(({ amount }) => amount !== null) ?? packed()
  if (inName.amount === null) return unpacked(beside, called)
  // "Cebula 6-8 szt." is the kilogram next to it. Of "Baton 30 g 24 szt." nobody knows if that is one of them, or all.
  return inName.unit === 'piece' && isWeighed(beside) && !isWeighed(packed(called)) ? beside : unpacked(inName, called)
}

const TEN_GRAMS = 10
/** A size nobody sells, which is a slip of the pen: a gram, or a ton. */
const isSold = ({ amount, unit }: { amount: number | null, unit: OfferUnit | null }): boolean => amount !== null && (unit === 'piece' ? amount <= 1000 : amount >= TEN_GRAMS / 10 && amount <= 50_000)

const LONGEST_LIST = 3000
/** What it is made of, without the word that says so. null for what is not a whole list: people with allergies go by it. */
export function listOf(text: string | null | undefined): string | null {
  const list = text?.replace(/\s+/g, ' ').replace(/^\W*(?:lista )?(?:składniki|skład)(?: produktu)?\s*[:-]\s*/iu, '').trim() ?? ''
  return list.length > 2 && list.length <= LONGEST_LIST && isWholeList(list) ? list : null
}

/** null when it is no number of a maker: shops number what they weigh themselves. */
export function makersBarcode(text: string | null | undefined): string | null {
  const barcode = text ? barcodeOf(text) : null
  return barcode === null || isOwnNumber(barcode) ? null : barcode
}

/** null for values that cannot be, or of which one of the four that matter is missing. */
export const valuesOf = (per100: Tile['per100']): ShopValues | null => (per100 ? possible(per100) : null)

/** A brand that is shouted, or whispered, is written as people write it. */
function writtenBrand(brand: string | null | undefined): string | null {
  const given = brand?.replace(/\s+/g, ' ').trim() || null
  if (given === null || (given !== given.toUpperCase() && given !== given.toLowerCase())) return given
  return brandAsWritten(given) ?? spoken(given)?.replace(/(?<=[-.&/])\p{Ll}/gu, (letter) => letter.toUpperCase()) ?? null
}

const SIZE_LAST = /[\s,(–-]*(?:\d+\s?[x*×]\s?)?\d+(?:[.,]\d+)?\s?(?:kg|g|ml|l|cl|dag|szt\.?)\)?$/i
/** "Lody z Oreo": without the brand such a name would be cut in two. */
const NEEDS_IT = /(?:^|\s)(?:z|ze|w|we|i|a|o|u|na|do|od|po|za|bez|dla|nad|pod|oraz|lub|smaku|smakiem|typu|marki|firmy|and|by|of|di|de|&|\+)$/iu

/** "Papryka" of Pringles, "Mleko" of Toblerone: a taste, and only the brand says of what. Spices are what they are called, whoever packs them. */
function isOnlyTaste(name: string, brand: string | null, category: FoodCategory | null): boolean {
  if (brand === null || category === null || category === 'spices') return false
  const alone = placeOn([], name)?.category ?? null
  return alone !== null && alone !== category && placeOn([], `${brand} ${name}`)?.category === category
}

/**
 * The brand as people write it, and the name without it, as the app shows them next to each other. Many shops have it
 * behind the name: "Ser topiony Hochland 90 g".
 * @param category where it stands. What would be called by its taste alone keeps the brand in its name, or it would be the first answer to who looks for milk.
 */
export function nameAndBrand(name: string, said: string | null | undefined, category: FoodCategory | null = null): Pick<ProductFacts, 'name' | 'brand'> {
  const brand = writtenBrand(said)
  const size = SIZE_LAST.exec(name)?.[0] ?? ''
  const words = name.slice(0, name.length - size.length).split(' ')
  const from = brand === null ? -1 : words.findIndex((_, at) => at > 0 && squeezed(words.slice(at).join(' ')) === squeezed(brand))
  const before = words.slice(0, Math.max(0, from)).join(' ').replace(/[\s,;–-]+$/, '')
  const kept = apart(/\p{L}{3}/u.test(before) && !NEEDS_IT.test(before) ? `${before}${size}` : name, brand)
  // "Hortex - Kopytka"
  const bare = kept.name.replace(/^[\s,;:–-]+(?=\p{L})/u, '')
  const shown = bare.charAt(0).toUpperCase() + bare.slice(1)
  return isOnlyTaste(shown, kept.brand, category) ? { name: `${kept.brand} ${shown}`, brand: null } : { name: shown, brand: kept.brand }
}

/** For what a shop does not want to sell now it may ask 999 zł, or 9999. */
const NOT_ASKED = /^999\d{2,}$/
function grosze(price: number | null | undefined): number | null {
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return null
  const whole = Math.round(price)
  return NOT_ASKED.test(String(whole)) ? null : whole
}

/** What the tile says of the price: outside an offer, and in one. An offer without a last day is no price anybody could go by. */
function pricesOf({ priceGr, regularPriceGr, offerFrom, offerTo }: Tile, today: LocalDate): Pick<ProductFacts, 'priceGr' | 'priceFrom' | 'priceTo'> & { offerGr: number | null } {
  const [now, always] = [grosze(priceGr), grosze(regularPriceGr)]
  const ends = offerTo && offerTo >= today ? offerTo : null
  // On offer, and what it costs else nobody says: a price for those days.
  if (always === null) return ends === null ? { priceGr: offerTo ? null : now, offerGr: null } : { priceGr: now, priceFrom: offerFrom ?? today, priceTo: ends, offerGr: null }
  return { priceGr: always, offerGr: ends !== null && now !== null && now < always ? now : null }
}

/**
 * In grosze for a gram. What is dearer has the size of one of its sachets, and what is cheaper than any sugar a slip of the pen ("2.7kg" for 2.7 g), or
 * the price of one out of a box of them. Seen on 2026-12-25 on 166,000 prices: above it stood 46 teas and sweets and the four things
 * named here, below it 8 slips.
 */
const DEAREST = 450
const DEARER_THAN_THAT = /szafran|wanili|trufl|matcha/i
const CHEAPEST = 0.125
const MAY_BE_CHEAPER: ReadonlySet<string | null> = new Set(['beverages', 'vegetables', 'fruits'])

function isSizeOfAll({ name, amount, unit, loose, category }: Pick<ProductFacts, 'name' | 'amount' | 'unit' | 'loose' | 'category'>, priceGr: number | null): boolean {
  if (priceGr === null || amount === null || unit === 'piece' || loose) return true
  const each = priceGr / amount
  return (each <= DEAREST || DEARER_THAN_THAT.test(name)) && (each >= CHEAPEST || MAY_BE_CHEAPER.has(category))
}

/** "Jabłka (kg)", "KIEŁBASA LISIECKA KG WOLAREK", "Krówka mleczna, luz": what the price is for, and no part of the name. */
const FOR_A_KILOGRAM = /[\s(,]*(?<![\d\p{L}/]|\d )(?:kg|luz(?:em)?)(?!\p{L})[).\s]*/giu

/**
 * What a product is called, and how much of it there is.
 * @param category as for nameAndBrand. Numbers that are made of names go without it, or they would change with every word in shelves.ts.
 */
export function calledIn(tile: Pick<Tile, 'name' | 'brand' | 'size' | 'byWeight'>, category?: FoodCategory | null): Pick<ProductFacts, 'name' | 'brand' | 'amount' | 'unit' | 'loose'> {
  const name = unmarked(tile.byWeight ? tile.name.replace(FOR_A_KILOGRAM, ' ') : tile.name)
  const called = nameAndBrand(calm(name), tile.brand, category)
  const said = amountOf(called.name, tile.size)
  return { ...called, ...(tile.byWeight ? ({ amount: 1000, unit: 'g' } as const) : isSold(said) ? said : { amount: null, unit: null }), loose: tile.byWeight === true }
}

/** Where no shelf says what it is, a brand may: "Śliwka Nałęczowska" of Solidarność is a chocolate. Not every shop has the brand in the name. */
const placeOf = ({ path, name, brand }: Tile): Place | null =>
  placeOn(path, path.length === 0 && brand && !squeezed(name).includes(squeezed(brand)) ? `${brand} ${name}` : name)

/** null for what is no food, and for what has no number or no name. */
export function takenFrom(tile: Tile, today: LocalDate): Taken | null {
  if (!NUMBER.test(tile.id) || !/\p{L}{2}/u.test(withoutDeposit(tile.name))) return null
  const place = placeOf(tile)
  if (place === null) return null
  const { offerGr, ...price } = pricesOf(tile, today)
  const said = calledIn(tile, place.category)
  const called = isSizeOfAll({ ...said, category: place.category }, price.priceGr) ? said : { ...said, amount: null, unit: null }
  const { amount, unit } = called
  const facts: ProductFacts = {
    id: tile.id,
    ...(tile.listedBy && { listedBy: tile.listedBy }),
    ...(tile.shop && { shop: tile.shop }),
    ...called,
    url: tile.url,
    photo: tile.photo ?? null,
    category: place.category,
    aisle: place.aisle,
    barcode: makersBarcode(tile.barcode),
    ...price,
    per100: valuesOf(tile.per100),
    ingredients: listOf(tile.ingredients),
    ...((tile.forChildren || place.forChildren) && { forChildren: true as const })
  }
  const offer: SeenPrice | null = offerGr === null ? null : { priceGr: offerGr, amount, unit, from: tile.offerFrom ?? today, to: tile.offerTo!, onOffer: true }
  return { facts, offer }
}
