/**
 * Some chains are read in two places. Whoever delivers from their shops has most of what they sell, with a price, and
 * their own site has what the other leaves out, or what is on offer this week. A thing that both have is one product.
 */
import { makersBarcode, calledIn, type Tile } from '../tiles'
import { sameWords } from '../words'

export interface Ways {
  /** Whether both have the numbers of the chain itself. */
  sameNumbers?: boolean
  /** What the names of one thing have in common, where the two call it in ways of their own. null: nothing to go by. */
  inCommon?: (tile: Tile) => string | null
}

/** By its barcode, or else by just the same words and the same size. */
function keysOf(tile: Tile, { sameNumbers = false, inCommon }: Ways): string[] {
  const called = calledIn(tile)
  const { amount, unit, loose } = called
  const barcode = makersBarcode(tile.barcode)
  const common = inCommon?.(tile) ?? null
  return [
    ...(sameNumbers ? [`number ${tile.id}`] : []),
    ...(barcode ? [`barcode ${barcode}`] : []),
    ...(amount === null ? [] : [`${sameWords(called)} | ${amount} ${unit} ${loose}`]),
    ...(common === null ? [] : [`common ${common}`])
  ]
}

const isOneBarcode = (one: Tile, other: Tile): boolean => {
  const [first, second] = [makersBarcode(one.barcode), makersBarcode(other.barcode)]
  return first === null || second === null || first === second
}

/** What the first says counts, and the other fills in what it leaves out. An offer of the other stands next to the price of the first, where both are for as much of it. */
function filledIn(first: Tile, other: Tile): Tile {
  const [here, there] = [calledIn(first), calledIn(other)]
  const isAsMuch = there.amount === null || (here.amount === there.amount && here.unit === there.unit && here.loose === there.loose)
  const always = first.regularPriceGr ?? first.priceGr ?? null
  const isOnOffer = isAsMuch && always !== null && typeof other.priceGr === 'number' && other.priceGr < always && Boolean(other.offerTo)
  return {
    ...first,
    brand: first.brand ?? other.brand ?? null,
    size: here.amount === null ? (other.size ?? null) : (first.size ?? null),
    photo: first.photo ?? other.photo ?? null,
    path: first.path.length > 0 ? first.path : other.path,
    barcode: first.barcode ?? other.barcode ?? null,
    ingredients: first.ingredients ?? other.ingredients ?? null,
    per100: first.per100 ?? other.per100 ?? null,
    ...((first.forChildren || other.forChildren) && { forChildren: true }),
    ...(isOnOffer && { priceGr: other.priceGr, regularPriceGr: always, offerFrom: other.offerFrom ?? null, offerTo: other.offerTo })
  }
}

/**
 * @param most what whoever has the most of the chain says.
 * @param rest what the other one has. What may be any of several things there is not put in once more.
 */
export function together(most: readonly Tile[], rest: readonly Tile[], ways: Ways = {}): Tile[] {
  const known = new Map<string, Tile[]>()
  for (const tile of most) for (const key of keysOf(tile, ways)) known.set(key, [...(known.get(key) ?? []), tile])
  const says = new Map<Tile, Tile>()
  const alone = rest.filter((tile) => {
    const same = keysOf(tile, ways).map((key) => (known.get(key) ?? []).filter((one) => isOneBarcode(one, tile))).find((found) => found.length > 0)
    if (!same) return true
    if (same.length === 1 && !says.has(same[0]!)) says.set(same[0]!, tile)
    return false
  })
  return [...most.map((tile) => (says.has(tile) ? filledIn(tile, says.get(tile)!) : tile)), ...alone]
}
