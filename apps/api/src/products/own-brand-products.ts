/**
 * Products of the own brands of the chains that Open Food Facts knows of and the sites of the chains do
 * not list: Lidl shows only a part of what it sells, Biedronka not all, and Carrefour nothing a program could read. They come from
 * data/own-brand-products.json, which scripts/build-product-catalog.ts makes of the export, so nobody is
 * asked for them. What 100 g of them has, their ingredients and their photographs are found by the barcode, as
 * for any other product (known.ts, pictures.ts). Nobody says whether they are still sold, or for how much:
 * the page says of what day the last photograph is.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { type Aisle, type FoodCategory, type LocalDate, nameKey, namesakeFinder, sameSize } from '@baseline/shared'
import { type ProductFile, amountOf, pictureAddress, productOf } from '../nutrition/product-catalog'
import type { ProductFacts } from './facts'
import { textOf } from './labels'
import { ownBrand, without } from './own-brands'
import { apart } from './sites'

/** barcode, chain, the day of the last photograph, the brand as it is shown, the category, and the aisle, or 'children' of food for small ones. The rest stands in the row of the product (product-catalog.ts). */
export type OwnBrandRow = [barcode: string, chain: string, photographedOn: LocalDate, brand: string | null, category: FoodCategory | null, shelf: Aisle | 'children']

export interface OwnBrandFile {
  meta: ProductFile['meta']
  products: OwnBrandRow[]
}

let loaded: OwnBrandFile | null = null
const file = (): OwnBrandFile => (loaded ??= JSON.parse(readFileSync(resolve(import.meta.dirname, '../../data/own-brand-products.json'), 'utf8')) as OwnBrandFile)

/** Tests look in a small file of their own. null: back to the real one. */
export function replaceOwnBrands(own: OwnBrandFile | null): void {
  loaded = own
}

/** The chains it has something of. */
export const ownBrandChains = (): string[] => [...new Set(file().products.map(([, chain]) => chain))]

const PAGES = 'https://pl.openfoodfacts.org/product/'

/** "SER GOUDA" is not shouted. */
const calm = (name: string) => (/\p{Ll}{2}/u.test(name) ? name : name.toLowerCase())
/** "Orzechy pekan / Pekanové orechy": a pack for two countries. */
export const inPolish = (name: string): string => name.split(' / ').find((part, _, { length }) => length === 1 || /[ąćęłńśźż]/i.test(part)) ?? name.split(' / ')[0]!
/** The brand stands next to the name, and the chain next to both, so they are left out of it wherever they are. */
const bare = (name: string, others: readonly (string | null)[]) => others.reduce((rest: string, other) => (other && without(rest, other)) || rest, name)

/** What is weighed in the shop: 2970722005561 is a chicken fillet of 556 g, and the next one has another number. */
const IS_WEIGHED = /^2[789]\d{11}$/

function toFacts([barcode, chain, photographedOn, brand, category, shelf]: OwnBrandRow): ProductFacts[] {
  const row = productOf(barcode)
  if (!row) return []
  const [, name, , quantity] = row
  const picture = row[12]
  const isForChildren = shelf === 'children'
  return [
    {
      id: barcode,
      listedBy: 'brand',
      photographedOn,
      ...apart(bare(calm(inPolish(textOf(name))), [brand, chain]), brand),
      url: `${PAGES}${barcode}`,
      photo: picture && pictureAddress(barcode, picture, 400),
      category,
      aisle: isForChildren ? 'other' : shelf,
      ...(amountOf(quantity) ?? { amount: null, unit: null }),
      loose: IS_WEIGHED.test(barcode),
      barcode,
      priceGr: null,
      per100: null,
      ingredients: null,
      ...(isForChildren && { forChildren: true })
    }
  ]
}

type Named = Pick<ProductFacts, 'id' | 'name' | 'brand' | 'barcode' | 'amount' | 'unit' | 'loose'>

/** "goVege" of one page is "Go Vege" of another. */
const nameOf = ({ brand, name }: Named) => `${(brand && ownBrand(brand)?.brand) ?? brand ?? ''} ${name}`

/** What nameKey tells names apart by, each word on its own. */
const wordsOf = (product: Named): Set<string> => new Set(nameKey(nameOf(product))?.split(' '))

/**
 * Whether a product may be the one the chain has already. The same words are not enough to ask for:
 * people write "Kefir" where the shop has "Kefir w butelce", and nobody can tell what else that would be. So one of
 * the two names has only to say all the other does; where it is the one from Open Food Facts that says more, both have to be of one
 * size. A thing that is there twice is worse than one that is missing.
 *
 * Tried on 2026-12-23 on the products of the sites and 840 more of Glovo. Of 1409 things
 * 99 are listed under the same barcode, and 154 in the same words and size. Another 157 this leaves out, of
 * which five were surely something else ("Ser gouda tarty" for "Gouda plastry"). Of those that stay about one
 * in twenty-five is still listed in other words.
 */
const isSame = (own: Named, listed: Named, isAllInListed: boolean, isAllInOwn: boolean): boolean =>
  (own.loose || sameSize(own, listed)) && (isAllInListed || (own.amount !== null && own.amount === listed.amount && isAllInOwn))

/** Those of its own products that the chain has already. What it has goes by one at a time and nothing of it is kept, for a chain may have tens of thousands of things. */
function listedAmong(own: ReadonlyMap<ProductFacts, Set<string>>, there: Iterable<Named>): Set<ProductFacts> {
  const byNumber = new Map([...own.keys()].map((product) => [product.id, product]))
  const holders = new Map<string, ProductFacts[]>()
  for (const [product, words] of own) for (const word of words) holders.set(word, [...(holders.get(word) ?? []), product])
  const found = new Set<ProductFacts>()
  for (const listed of there) {
    // Numbers of Lidl have eight digits, as some barcodes do.
    for (const number of [listed.id, listed.barcode]) {
      const same = number === null ? undefined : byNumber.get(number)
      if (same) found.add(same)
    }
    const words = wordsOf(listed)
    const inBoth = new Map<ProductFacts, number>()
    for (const word of words) for (const product of holders.get(word) ?? []) inBoth.set(product, (inBoth.get(product) ?? 0) + 1)
    for (const [product, count] of inBoth) if (isSame(product, listed, count === own.get(product)!.size, count === words.size)) found.add(product)
  }
  return found
}

/**
 * Those of a chain that are not there yet.
 * @param there what the chain has from elsewhere: its own site, any of its shops, and Glovo.
 */
export function ownBrandProducts(chain: string, there: Iterable<Named>): ProductFacts[] {
  const own = new Map(
    file()
      .products.filter(([, its]) => its === chain)
      .toSorted(([, , a], [, , b]) => (a < b ? 1 : a > b ? -1 : 0))
      .flatMap(toFacts)
      .map((product) => [product, wordsOf(product)] as const)
      .filter(([, words]) => words.size > 0)
  )
  if (own.size === 0) return []
  const listed = listedAmong(own, there)
  // One thing is often there under several barcodes, of older packs or of two makers: the one photographed last
  // is taken, and none where the shop lists another one of that very size.
  const namesakes = namesakeFinder([...own.keys()], nameOf)
  return [...own.keys()].filter((product) => {
    const same = namesakes(nameOf(product)).filter((other) => sameSize(product, other))
    return same[0] === product && !listed.has(product) && !same.some((other) => other.amount === product.amount && listed.has(other))
  })
}
