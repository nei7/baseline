/** Which products of the site of a chain are the ones its leaflet is about. Decided by names, and strictly: a wrong picture is worse than none. */
import { type LocalDate, type OfferDraft, nameStems } from '@baseline/shared'
import type { CatalogProduct } from './sources'

export interface SavedOffer {
  id: string
  name: string
  priceGr: number | null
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

/** How it is sold or cut, which changes nothing about how it looks. */
const PACKING = nameStems('waga wagę plastry pakowany próżniowo paczkowane opak szt deserowa mega paka')
const wordsOf = (name: string) => new Set([...nameStems(name)].filter((word) => !PACKING.has(word)))

/** The photograph of the product with just the words of the offer. */
export function photoFor(name: string, products: CatalogProduct[]): string | null {
  const words = wordsOf(name)
  if (words.size === 0) return null
  const same = products.find((product) => {
    const own = wordsOf(product.name)
    return own.size === words.size && within(own, words)
  })
  return same?.photo ?? null
}
