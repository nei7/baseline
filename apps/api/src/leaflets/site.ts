/** Whether two offers of a chain are one: on its site and in its leaflet, or on two pages of its leaflets. */
import { type LocalDate, type OfferDraft, type OfferUnit, nameKey, nameStems } from '@baseline/shared'

export interface SavedOffer {
  id: string
  name: string
  priceGr: number | null
  amount: number | null
  unit: OfferUnit | null
  validFrom: LocalDate
  validTo: LocalDate
  /** Where it was read: a leaflet, the page of a product, or nowhere when a person has checked it. */
  leafletUrl: string | null
  productUrl: string | null
  removed: boolean
  hasPicture: boolean
}

export type Compared = Pick<OfferDraft, 'name' | 'priceGr'> & { validFrom: LocalDate, validTo: LocalDate }

const within = (inner: Set<string>, outer: Set<string>) => [...inner].every((word) => outer.has(word))
const samePrice = (a: Compared, b: Compared) => a.priceGr !== null && a.priceGr === b.priceGr && a.validFrom <= b.validTo && b.validFrom <= a.validTo

/** The same price on a common day, and one name has all the words of the other: a single word is enough only when it is the whole of both. */
export function sameOffer(a: Compared, b: Compared): boolean {
  if (!samePrice(a, b)) return false
  const [fewer, more] = [nameStems(a.name), nameStems(b.name)].sort((x, y) => x.size - y.size) as [Set<string>, Set<string>]
  return fewer.size > 0 && (fewer.size > 1 || more.size === 1) && within(fewer, more)
}

const numbersIn = (name: string) => new Set((name.match(/\d+(?:[.,]\d+)?/g) ?? []).map((number) => String(Number(number.replace(',', '.')))))

/**
 * An offer printed twice, as on the cover and inside: the same words at the same price. Stricter
 * than with the site, for two kinds of a thing often stand side by side at one price. Numbers may
 * be left out on one of the pages, but not differ: a small bottle is not the large one.
 */
export function sameInPrint(a: Compared, b: Compared): boolean {
  if (!samePrice(a, b) || nameKey(a.name) === null || nameKey(a.name) !== nameKey(b.name)) return false
  const [x, y] = [numbersIn(a.name), numbersIn(b.name)]
  return within(x, y) || within(y, x)
}
