/**
 * What the readers of those who deliver from the shops of a chain have in common (pyszne.ts, wolt.ts, glovo.ts, bolt.ts).
 * They show one shop at a time, and no shop has all that the others have. So several are read, and what more than one
 * of them has counts once, as the first of them says it. A shop often gives its things numbers of its own: such a thing
 * goes by its barcode, or by its words and its size.
 */
import { normaliseText } from '@baseline/shared'
import { unlessGone } from '../../http/asking'
import { brandAsWritten, productOf, squeezed } from '../../nutrition/product-catalog'
import { beginning, numberOf } from '../glovo'
import { isFoodByName } from '../no-food'
import { type Tile, calledIn, makersBarcode } from '../tiles'

/** The same in every shop, for a thing that each of them numbers in its own way. */
export const numberFor = (tile: Pick<Tile, 'name' | 'size' | 'barcode' | 'byWeight'>): string =>
  makersBarcode(tile.barcode) ?? numberOf(calledIn(tile))

/** What the first says counts, and another fills in what it leaves out. The price, and the shop it is from, stay together. */
const filledIn = (first: Tile, other: Tile): Tile => ({
  ...first,
  photo: first.photo ?? other.photo ?? null,
  path: first.path.length > 0 ? first.path : other.path,
  barcode: first.barcode ?? other.barcode ?? null,
  ingredients: first.ingredients ?? other.ingredients ?? null
})

/** Every thing once. Forty shops with eight thousand things each are too many to compare by their words, as together.ts does. */
function putInto(found: Map<string, Tile>, tiles: readonly Tile[]): void {
  for (const tile of tiles) {
    const first = found.get(tile.id)
    found.set(tile.id, first ? filledIn(first, tile) : tile)
  }
}

/** Words that somebody has put down in Open Food Facts as a brand, and that say here what a thing is. */
const NO_BRAND = /^(?:100arabica|air|almond|bio|black|buraczki|cappuccino|chleb|classic|cocoa|cola|crispy|cykoria|czekolada|food|free|fresh|icecream|kabanos|kimchi|klasyczne|krowki|laska|losos|maka|mango|mega|milk|musli|natura|ogorki|original|orzech|pl|przysmak|ryz|ser|skyr|sledz|snack|steki?|strawberry|tortilla|twarog|zelki|zero|zielona)$/
const isBrand = (words: string): boolean => !NO_BRAND.test(words) && brandAsWritten(words) !== null

const SIZES_LAST = /(?:[\s,(–-]*(?:\d+\s?[x×*]\s?)?\d+(?:[.,]\d+)?\s?(?:kg|g|ml|l|szt\.?|tb|%)\)?\.?)+$/i
const MOST_WORDS = 4
/** "Kanapka z pastą jajeczną Vincent 320g", and never the whole name. */
function brandLast(name: string): string | null {
  const words = name.replace(SIZES_LAST, '').split(' ')
  const ends = Array.from({ length: Math.min(MOST_WORDS, words.length - 1) }, (_, at) => words.slice(-at - 1).join(' ')).reverse()
  return ends.find((end) => /^[\p{Lu}\d]/u.test(end) && isBrand(squeezed(end))) ?? null
}

const wordsIn = (text: string): string => ` ${normaliseText(text)} `

/**
 * Mostly nobody says the brand apart. It is the one Open Food Facts has under the barcode, where the name says it too,
 * or else a brand that the name begins or ends with.
 */
function brandOf({ name, barcode }: Pick<Tile, 'name' | 'barcode'>): string | null {
  const code = makersBarcode(barcode)
  const known = code === null ? null : productOf(code)?.[2]
  return known && wordsIn(name).includes(wordsIn(known)) ? known : (beginning(name, isBrand) ?? brandLast(name))
}

/** A supplement stays out by that word alone, as with the readers of other chains, though by law many a syrup and tea is called that too. */
const isFood = (name: string): boolean => isFoodByName(name) && !/suplement/i.test(name)

/**
 * All that the shops of a chain have. One that has closed for good is passed over, but where most of them show nothing
 * it is only the wrong moment to ask: then this throws, and the chain is asked again another day.
 */
export async function inShops<Shop>(
  shops: readonly Shop[],
  read: (shop: Shop) => Promise<readonly Tile[]>,
  tell: (text: string) => void
): Promise<Tile[]> {
  const found = new Map<string, Tile>()
  let open = 0
  for (const [at, shop] of shops.entries()) {
    const before = found.size
    const tiles = await read(shop).catch((error: unknown) => (unlessGone(error), []))
    const food = tiles.filter(({ name }) => isFood(name))
    if (food.length > 0) open++
    putInto(found, food)
    tell(`${food.length} in shop ${at + 1} of ${shops.length}, ${found.size - before} of them in none before`)
  }
  if (open === 0 || open * 2 < shops.length) throw new Error(`${open} of ${shops.length} shops show what they have`)
  return [...found.values()].map((tile) => ({ ...tile, brand: tile.brand ?? brandOf(tile) }))
}
