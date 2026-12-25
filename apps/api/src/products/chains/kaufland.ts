/**
 * Kaufland. What its shops sell all the year is on no page of its, so that is read at Glovo, which delivers from them (glovo.ts). Its own
 * site shows what is on offer in a week, with the days, all of it on one page, which carries it as JSON for its own scripts. On 25 December 2026 these were 491 things, 220 of them food, of the
 * shop in Wrocław that whoever has chosen none is shown. In twelve other shops the same food was on offer for the same prices.
 *
 * What is in a thing the site does not say, and one photograph in fifteen is called by its barcode.
 */
import { type LocalDate, barcodeOf, normaliseText } from '@baseline/shared'
import { jsonAt } from '../../leaflets/sources'
import { ITS_USE, sized, withKind } from '../kinds'
import { isOfSeveral } from '../maker-match'
import type { Ask, ListedShop, Tile } from '../tiles'
import { kauflandAtGlovo as delivered } from './glovo'
import { together } from './together'

const OFFERS = 'https://sklep.kaufland.pl/oferta/przeglad.html'

interface Offer {
  klNr: string
  /** Its brand, or else the first words of its name once more: "Łosoś atlantycki". */
  title?: string
  subtitle?: string
  detailTitle?: string
  /** In lines: the brand, and which kind it is. */
  detailDescription?: string
  /** "450 g opakowanie", "sztuka"; "1 kg" or "100 g" alone where it is weighed. */
  unit?: string
  /** What everybody pays. A price for those with the card of the shop has a place of its own. */
  price?: number
  /** What is crossed out: "29,90". */
  formattedOldPrice?: string
  /** "B" where what is crossed out is the price before the offer, "A" where it is the lowest one of 30 days. */
  perishability: string
  dateFrom: LocalDate
  dateTo: LocalDate
  listImage?: string
}

interface Category {
  /** "PL1060_20261228000000_02", with the number of the shop in front. */
  offerCategoryId: string
  displayName: string
  /** The others show some of it a second time, as all that is cheaper with the card. */
  main: boolean
  offers: Offer[]
}

function categoriesOn(html: string): Category[] {
  for (const { index, 0: opening } of html.matchAll(/window\.SSR\['[^']+'\]\s*=\s*(?=\{)/g)) {
    const { component, props } = jsonAt(html, index + opening.length) as { component: string, props: { offerData: { cycles: { categories: Category[] }[] } } }
    if (component === 'OfferTemplate') return props.offerData.cycles.flatMap(({ categories }) => categories)
  }
  throw new Error('The page of Kaufland carries no offers')
}

const NO_FOOD_THERE = /kosmetyki|elektro|agd|tekstylia/i
/** With the food for small children are their nappies, and with the vegetables plants, sold by the size of the pot: "śr. don. 12 cm". */
const NO_FOOD = /pieluch|chusteczk|śr\. don\./i

/** Under "Piwo 4,5%, 0% alk." there are two, and one has alcohol. */
function hasAlcohol(words: string): boolean {
  if (!/\bpiwo\b|% alk/i.test(words)) return false
  const strengths = [...words.matchAll(/(\d+(?:,\d+)?) ?%/g)].map(([, strength]) => Number(strength!.replace(',', '.')))
  return strengths.length > 0 ? strengths.some((strength) => strength > 0.5) : !/bezalkohol/i.test(words)
}

const linesOf = (text = ''): string[] => text.split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean)
const isSame = (one: string, other: string): boolean => normaliseText(one) === normaliseText(other)
const firstWord = (text: string): string => text.split(' ')[0]!
const SIZE = /^(?:\d+ ?x ?)?\d+(?:,\d+)? ?(?:k?g|m?l)(?: opakowanie)?$/i

interface Read {
  brand: string | null
  /** With which kind it is, where the lines say so. Empty for an offer that says nothing but its price. */
  name: string
  size: string | null
}

function read({ title, detailTitle, detailDescription, unit }: Offer): Read {
  const [above, called, below] = [linesOf(title).join(' '), linesOf(detailTitle || title), linesOf(detailDescription)]
  const size = unit || [...called, ...below].find((line) => SIZE.test(line)) || null
  const name = called.filter((line) => line !== size).join(' ')
  const lines = below.filter((line) => line !== size && line !== 'butelka')
  // Now and then everything is in the lines: "Kruger", "Cappuccino", "Classico", "500g".
  if (name === '') return { brand: lines.length > 1 ? lines[0]! : null, name: lines.slice(lines.length > 1 ? 1 : 0).join(' '), size }

  const isBranded = above !== '' && (lines.some((line) => isSame(line, above)) || !isSame(firstWord(above), firstWord(name)))
  const words = lines.join(' ')
  const beside = isBranded && isSame(words.slice(0, above.length), above) && words[above.length] !== ',' ? words.slice(above.length) : words
  // A comma there is mostly between kinds of it: "klasyczna, z bazylią, z czosnkiem".
  const kinds = beside.split(',').map((kind) => kind.trim()).filter((kind) => !ITS_USE.test(kind))
  return { brand: isBranded ? above : null, name: kinds.length > 1 ? `${name} ${kinds.join(', ')}` : withKind(name, kinds[0]), size }
}

const barcodeIn = (photo: string): string | null => photo.match(/(?<!\d)\d{13}(?!\d)/g)?.map(barcodeOf).find((barcode) => barcode !== null) ?? null

/** What a thing costs without an offer differs between the shops: 37 prices of 235 were others in one of the twelve. */
const SHOPS: Record<string, string> = { PL1060: 'Wrocław, Legnicka' }

function tileOf(offer: Offer, { offerCategoryId, displayName }: Category): Tile | null {
  const { klNr, title, subtitle, detailTitle, detailDescription, price, formattedOldPrice, perishability, dateFrom, dateTo, listImage = '' } = offer
  const { brand, name, size } = read(offer)
  const words = [title, subtitle, detailTitle, detailDescription].join(' ')
  if (name === '' || NO_FOOD.test(words) || hasAlcohol(words)) return null
  const called = sized(name, size)
  const grosze = (zloty: number) => Math.round(zloty * (size === '100 g' ? 1000 : 100))
  return {
    id: klNr,
    ...called,
    brand,
    url: OFFERS,
    photo: listImage || null,
    path: [displayName],
    byWeight: size === '1 kg' || size === '100 g',
    priceGr: price ? grosze(price) : null,
    ...(formattedOldPrice && perishability === 'B' && { regularPriceGr: grosze(Number(formattedOldPrice.replace(',', '.'))), shop: SHOPS[offerCategoryId.split('_')[0]!] ?? null }),
    offerFrom: dateFrom,
    offerTo: dateTo,
    // The photograph is of one thing: where several are on offer, its barcode is not that of the others.
    barcode: isOfSeveral(called.name) ? null : barcodeIn(listImage),
    ...(/dla dzieci/i.test(displayName) && { forChildren: true })
  }
}

/** What its own site has. */
export async function kauflandOwn(ask: Ask, tell: (text: string) => void): Promise<Tile[]> {
  const food = categoriesOn(await ask(OFFERS)).filter(({ main, displayName }) => main && !NO_FOOD_THERE.test(displayName))
  const tiles = food.flatMap((category) => category.offers.flatMap((offer) => tileOf(offer, category) ?? []))
  if (tiles.length === 0) throw new Error('Kaufland has no food on offer')
  tell(`${tiles.length} foods on offer`)
  return tiles
}

/** Both have the numbers that the chain gives its things. What is only on offer this week is sold all the same next week, so it stays for a while (keptDays). */
export const kaufland: ListedShop = {
  ...delivered,
  hosts: ['sklep.kaufland.pl', ...delivered.hosts],
  photos: ['kaufland.media.schwarz', 'media.kaufland.com', ...delivered.photos],
  async list(ask, tell) {
    // One question before a thousand others.
    const own = await kauflandOwn(ask, tell)
    return together([...(await delivered.list(ask, tell))], own, { sameNumbers: true })
  }
}
