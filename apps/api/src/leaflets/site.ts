/** Whether an offer on the site of a chain is the one that was read from its leaflet. */
import { type LocalDate, type OfferDraft, type OfferUnit, nameStems } from '@baseline/shared'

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

/** The same price on a common day, and one name has all the words of the other: a single word is enough only when it is the whole of both. */
export function sameOffer(a: Compared, b: Compared): boolean {
  if (a.priceGr === null || a.priceGr !== b.priceGr || a.validFrom > b.validTo || b.validFrom > a.validTo) return false
  const [fewer, more] = [nameStems(a.name), nameStems(b.name)].sort((x, y) => x.size - y.size) as [Set<string>, Set<string>]
  return fewer.size > 0 && (fewer.size > 1 || more.size === 1) && within(fewer, more)
}
