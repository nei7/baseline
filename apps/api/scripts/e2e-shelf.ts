/**
 * Three hundred made-up products of twenty more chains, for the end-to-end tests: enough for a list that comes in several
 * parts, a choice of chains that does not fit into a row, and one thing that all of them sell. Their names stand at the end
 * of the alphabet and few have a price, so that but for that one thing the products of shop-products.ts stand before them.
 */
import type { ProductFacts, ShopProduct } from '../src/products/facts'
import { shopProduct } from '../test/setup/shop-products'

const CHAINS = ['Aldi', 'Auchan', 'Carrefour', 'Chata Polska', 'Dealz', 'Delikatesy Centrum', 'E.Leclerc', 'Frisco', 'Groszek', 'Intermarché', 'Kaufland', 'Lewiatan', 'Lisek', 'Netto', 'POLOmarket', 'Selgros', 'Spar', 'Stokrotka', 'Topaz', 'Żabka']

/** Chains without prices on their site: somebody who delivers from them has some. */
const DELIVERED: Record<string, ProductFacts['listedBy']> = { 'Carrefour': 'glovo', 'Żabka': 'wolt', 'Lewiatan': 'pyszne', 'Groszek': 'bolt' }
/** Each shop of it has prices of its own. */
const ONE_SHOP: Record<string, string> = { 'E.Leclerc': 'Warszawa, Bielany' }

/** Of these the first two things have a price. */
const PRICED = ['Auchan', 'Kaufland', ...Object.keys(DELIVERED), ...Object.keys(ONE_SHOP)]

const KINDS = ['Zefirki', 'Żelki', 'Zacierki', 'Zakąski', 'Zapiekanki', 'Zawijańce', 'Zrazy', 'Zupki', 'Żelatynki', 'Żołędzie', 'Żurawinki', 'Zygzaki', 'Zwijki', 'Zlepki']
const TASTES = ['malinowe', 'morelowe', 'śliwkowe', 'jagodowe', 'porzeczkowe', 'wiśniowe', 'agrestowe']
const BRANDS = ['Zagroda', 'Polana', 'Modrzew', null]

/** What all of them have, each under its own name: the barcode tells that it is one thing. */
const everywhere = (chain: string, at: number): Parameters<typeof shopProduct>[0] => ({
  id: `${at}99`,
  name: at % 3 === 0 ? 'Napój gruszkowy Sadownik 1 l' : 'Napój gruszkowy tłoczony 1 l',
  brand: 'Sadownik',
  barcode: '5900000001050',
  category: 'beverages',
  aisle: 'drinks',
  amount: 1000,
  unit: 'ml',
  priceGr: 499 + 10 * at,
  ...(chain === 'Frisco' ? { per100: { kcal: 44, proteinG: 0.2, fatG: 0, carbsG: 10.5, fiberG: 0.3, sugarsG: 9.8, satFatG: 0, saltG: 0 }, ingredients: 'sok z gruszek 100 %' } : {})
})

/** The same drink in a larger bottle has the name, but is another thing. Only one of them has it. */
const larger = (chain: string, at: number): Parameters<typeof shopProduct>[0] =>
  ({ ...everywhere(chain, at), id: `${at}98`, name: 'Napój gruszkowy tłoczony 2 l', barcode: '5900000001067', amount: 2000, priceGr: 799 })

const one = (chain: string, at: number, kind: string, index: number): Parameters<typeof shopProduct>[0] => ({
  id: `${at}${String(index).padStart(2, '0')}`,
  name: `${kind} ${TASTES[(at + index) % TASTES.length]} ${100 + 10 * at} g`,
  brand: BRANDS[(at + index) % BRANDS.length] ?? null,
  category: 'sweets',
  aisle: 'sweets',
  amount: 100 + 10 * at,
  unit: 'g',
  priceGr: PRICED.includes(chain) && index < 2 ? 699 + 40 * index + 10 * at : null,
  ...(index % 2 === 0 ? { per100: { kcal: 380 - 9 * index, proteinG: 2 + index / 2, fatG: 4, carbsG: 78 - index, fiberG: 2, sugarsG: 40 - 2 * index, satFatG: 1, saltG: 0.4 } } : {})
})

export const MANY: ShopProduct[] = CHAINS.flatMap((chain, at) =>
  [everywhere(chain, at), ...KINDS.map((kind, index) => (chain === 'Selgros' && kind === 'Zlepki' ? larger(chain, at) : one(chain, at, kind, index)))].map((product) => {
    const listedBy = DELIVERED[chain]
    const shop = ONE_SHOP[chain]
    return shopProduct({ ...product, chain, picture: null, ...(listedBy ? { listedBy } : {}), ...(shop ? { shop } : {}) })
  })
)
