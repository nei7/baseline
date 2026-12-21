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
  removed: boolean
  hasPicture: boolean
}

type Compared = Pick<OfferDraft, 'name' | 'priceGr'> & { validFrom: LocalDate, validTo: LocalDate }

const within = (inner: Set<string>, outer: Set<string>) => [...inner].every((word) => outer.has(word))
const samePrice = (a: Compared, b: Compared) => a.priceGr !== null && a.priceGr === b.priceGr && a.validFrom <= b.validTo && b.validFrom <= a.validTo

/** The same price on a common day, and one name has all the words of the other: a single word is enough only when it is the whole of both. */
export function sameOffer(a: Compared, b: Compared): boolean {
  if (!samePrice(a, b)) return false
  const [fewer, more] = [nameStems(a.name), nameStems(b.name)].sort((x, y) => x.size - y.size) as [Set<string>, Set<string>]
  return fewer.size > 0 && (fewer.size > 1 || more.size === 1) && within(fewer, more)
}

/** An offer printed twice, as on the cover and inside. Stricter than with the site: two kinds of a thing often stand side by side at one price. */
export const sameInPrint = (a: Compared, b: Compared): boolean => samePrice(a, b) && nameKey(a.name) !== null && nameKey(a.name) === nameKey(b.name)
