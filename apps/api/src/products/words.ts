/** What a product is looked for by: made of its name when it is written, by the same rules the app compares names with. */
import { calledBy, listName, nameHead, nameKey, normaliseText, sortNameOf, wordsKey } from '@baseline/shared'
import { packed } from '../leaflets/sources'
import type { ShopProduct } from './facts'

type Named = Pick<ShopProduct, 'chain' | 'name' | 'brand' | 'amount' | 'unit'>

/** With the brand, as a leaflet has it. */
export const wholeName = ({ brand, name }: Pick<ShopProduct, 'name' | 'brand'>): string => `${brand ?? ''} ${name}`

const SIZE = /[\s,(–-]*(?:\d+\s*[x×*]\s*)?\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l|szt\.?)(?!\p{L})\)?/giu
/** The name without how much is in the pack, which one shop writes into it, another next to it, and a third in both places. Any other number stays. */
const withoutSize = ({ name, amount, unit }: Pick<Named, 'name' | 'amount' | 'unit'>): string =>
  name.replace(SIZE, (said) => {
    const read = packed(said.replace(/[×*]/, 'x'))
    return read.amount === amount && read.unit === unit ? ' ' : said
  })

/** The same for one thing, whoever names it: every word counts, in any order, but the size. */
export const sameWords = (product: Omit<Named, 'chain'>): string => wordsKey({ brand: product.brand, name: withoutSize(product) })

export function wordsOf(product: Named) {
  const { chain, name, brand } = product
  const onList = listName(product)
  const { words, itself } = calledBy(name)
  return {
    searchText: normaliseText([name, brand, chain].filter(Boolean).join(' ')),
    sortName: sortNameOf(name),
    nameKey: nameKey(wholeName(product)),
    wordsKey: sameWords(product),
    head: nameHead(onList),
    stems: [...words],
    first: [...itself][0] ?? null,
    listName: normaliseText(onList)
  }
}
