/**
 * POLOmarket. Its site shows what is on offer and nothing else: 499 products on 25 December 2026, some 400 of them food, all
 * for the days from the 28th to the 31st. All it sells stands in another shop, behind a login, and that is not asked for.
 *
 * The page asks a service of its own for them (api.polo.appchance.shop), which answers without a key: one question for all,
 * and one for each that says for which days its price is. Beer is only in the map of the site, and so is the one
 * without alcohol. There is no barcode, no brand and not a word of what is in a thing.
 */
import type { LocalDate } from '@baseline/shared'
import { unlessGone } from '../../http/asking'
import { sizeIn, sized } from '../kinds'
import { isOfSeveral } from '../maker-match'
import { again } from '../patience'
import type { Ask, ListedShop, Tile } from '../tiles'

const SITE = 'https://polomarket.pl'
const SERVICE = 'https://api.polo.appchance.shop/api/v1/products'

/** A product as the service has it. A price it does not have is null. */
interface Offer {
  slug: string
  /** The number of the chain for it. */
  number: string
  name: string
  /** "1 kg", "80-200 g", mostly empty. */
  weight: string
  price: string | null
  /** Of everybody. The one with the card of the chain (price_loyalty) stands apart. */
  price_promotional: string | null
  /** "przy zakupie 2 szt." */
  price_logic: string
  /** "szt.", "kg" or "opak." */
  price_logic_unit: string
  /** "2+1 GRATIS", "DRUGI PRODUKT 50% TANIEJ", "33% TANIEJ" */
  promotional_text: string
  categories: { name: string }[]
  /** "beer", also of the one without alcohol. */
  alcohol: string | null
}
/** What it says when it is asked for one alone. */
interface Whole extends Offer {
  /** "28.12-31.12.2026 r. lub do wyczerpania zapasów." */
  availability_description: string
  photos: string[]
}

const EVERYTHING = 'Wszystkie produkty'
const NO_FOOD = /zwierz|przemysłowe|chemia|kwiaty|kosmetyki|odzież|garnki|ręczniki|naczynia|kuchenne|gry|ogrodnicze|turystyka|samochodowe/i
const WITHOUT_ALCOHOL = /bezalkohol|(?<![\d.,])0(?:[.,]0)?\s?%/i
const pathOf = ({ categories }: Offer): string[] => categories.flatMap(({ name }) => (name === EVERYTHING ? [] : name))
const isFood = (offer: Offer): boolean => !NO_FOOD.test(pathOf(offer).join()) && (!offer.alcohol || WITHOUT_ALCOHOL.test(offer.name))

// ---- prices -------------------------------------------------------------------------------------

function daysIn(text: string): Pick<Tile, 'offerFrom' | 'offerTo'> | null {
  const [, day = '', month = '', year, lastDay = '', lastMonth = '', lastYear] = /(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?\s*[-–]\s*(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(text) ?? []
  if (lastYear === undefined) return null
  // "28.12-03.01.2027" begins in the year before.
  const firstYear = year ?? String(Number(lastYear) - (Number(month) > Number(lastMonth) ? 1 : 0))
  const dayOf = (...parts: string[]): LocalDate => parts.map((part) => part.padStart(2, '0')).join('-')
  return { offerFrom: dayOf(firstYear, month, day), offerTo: dayOf(lastYear, lastMonth, lastDay) }
}

const inGrosze = (zloty: string | null): number | null => (zloty ? Math.round(Number(zloty) * 100) : null)
/** Then the price on offer is not what one of them costs. */
const isOfMore = ({ price_logic: condition, promotional_text: words }: Offer): boolean => Boolean(condition) || /gratis|drugi/i.test(words)

function pricesOf(offer: Whole): Pick<Tile, 'priceGr' | 'regularPriceGr' | 'offerFrom' | 'offerTo'> {
  const always = inGrosze(offer.price)
  const onOffer = isOfMore(offer) ? null : inGrosze(offer.price_promotional)
  const days = daysIn(offer.availability_description)
  return onOffer === null || days === null ? { priceGr: always } : { priceGr: onOffer, regularPriceGr: always, ...days }
}

// ---- names --------------------------------------------------------------------------------------

/**
 * How much a piece or a crate weighs, how wide an apple is, that it lies loose, that nobody takes the bottle back: "Szynka
 * cygańska, max3kg", "Cukierki 8kg", "Jabłko Gala +65 mm".
 */
const BESIDE = /[\s,]*(?:(?:max\.?\s*\d+(?:[.,]\d+)?|(?<![\d.,])(?:[3-9]|\d\d))\s*kg|\+\s*\d+\s*mm|(?:but\.?\s*)?b\.b\/zw?|(?<!\p{L})luz)(?![\p{L}\d])/giu
/** What a piece is cut from is sold by weight, also when it says "szt." */
const CUT_FROM = /max\.?\s*\d+(?:[.,]\d+)?\s*kg/i
/** "Sos Heinz sort 220ml", "Napój czekolada-banan/wanilia 400g", but not "Łosoś filet z/s". */
const SORTS = /(?<!\p{L})sort(?!\p{L})\.?/iu
const EITHER = /\p{L}{3}\.?\s?\/\s?\p{L}{3}/u
/** "670/360g" is what is in a jar and what of it is cucumbers, "75/70g" a roll before and after it was baked, "300/335g" two kinds. */
const TWO_SIZES = /(\d+)\s?g?\/(\d+)\s?g(?!\p{L})/iu

function calledIn({ name, weight }: Offer, isBaked: boolean): Pick<Tile, 'name' | 'size'> {
  const bare = name.replace(BESIDE, '').replace(/\s+/g, ' ').trim()
  const isSeveral = SORTS.test(bare) || EITHER.test(bare)
  const one = bare.replace(SORTS, '').replace(/\s+/g, ' ').trim()
  const [, first = 0, second = 0] = TWO_SIZES.exec(one)?.map(Number) ?? []
  const told = first > second && !isBaked ? one.replace(TWO_SIZES, '$1 g / $2 g') : one
  const said = sized(isSeveral && !isOfSeveral(one) ? `${told} (różne rodzaje)` : told, weight)
  // "Sajgonki 250g + sos 28g"
  return { name: said.name, size: said.size ?? (first < second ? null : sizeIn(told.split('+')[0]!)) }
}

function tileOf(offer: Whole): Tile {
  const path = pathOf(offer)
  const { name, size } = calledIn(offer, path.includes('Pieczywo'))
  const unit = offer.price_logic_unit
  // "Flaki w rosole 800g" is a jar, whatever its unit.
  const byWeight = CUT_FROM.test(offer.name) || (unit === 'kg' && !/\d\s?g$/i.test(size ?? ''))
  const isCounted = unit === 'szt.' && path.includes('Owoce i warzywa')
  // Without a size nobody knows if a price is that of a pack or of a kilogram: "Kiełbasa Sucha" is 59.99 "szt."
  const isClear = byWeight || size !== null || isCounted
  return {
    id: offer.number,
    name,
    url: `${SITE}/produkty/${offer.slug}`,
    photo: offer.photos[0] ?? null,
    path,
    size: size ?? (isCounted ? '1 szt.' : null),
    byWeight,
    ...(isClear && pricesOf(offer)),
    ...(/dla dzieci/i.test(path.join()) && { forChildren: true })
  }
}

// ---- the list -----------------------------------------------------------------------------------

async function list(ask: Ask, tell: (text: string) => void): Promise<Tile[]> {
  const all = JSON.parse(await again(ask, `${SERVICE}/?categories=0`)) as Offer[]
  const map = await again(ask, `${SITE}/sitemap.xml`)
  const named = [...map.matchAll(/\/produkty\/([^/<?]+)<\/loc>/g)].map(([, slug]) => slug!)
  if (all.length === 0 || named.length === 0) throw new Error('POLOmarket has nothing on offer')
  const isListed = new Set(all.map(({ slug }) => slug))
  const slugs = new Set([...all.filter(isFood).map(({ slug }) => slug), ...named.filter((slug) => !isListed.has(slug))])
  tell(`${all.length} products on offer, ${slugs.size} to ask for`)
  const tiles: Tile[] = []
  for (const slug of slugs) {
    const answer = await again(ask, `${SERVICE}/slug/${encodeURIComponent(slug)}/`).catch(unlessGone)
    const offer = answer === '' ? null : (JSON.parse(answer) as Whole)
    if (offer && isFood(offer)) tiles.push(tileOf(offer))
  }
  return tiles
}

export const polomarket: ListedShop = {
  chain: 'POLOmarket',
  hosts: ['api.polo.appchance.shop', 'polomarket.pl'],
  photos: ['static.polo.appchance.shop'],
  list,
  // A thing is on offer every few weeks, and in between nobody shows it.
  keptDays: 90
}
