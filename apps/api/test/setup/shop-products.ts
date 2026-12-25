/** Made-up products of the shops, for the API tests and the end-to-end server. */
import type { LocalDate } from '@baseline/shared'
import { SHOP_SITES, type SeenPrice, type ShopProduct, keyOf } from '../../src/products/facts'
import type { PageWithout } from '../../src/products/store'

const PAGES: Record<string, (id: string) => string> = {
  Lidl: (id) => `https://www.lidl.pl/p/x/p${id}`,
  Biedronka: (id) => `https://zakupy.biedronka.pl/x-${id}.html`,
  Dino: (id) => `https://marketdino.pl/produkt/x-${id}`
}

/** One of Lidl, with a photograph and nothing else, changed as a test needs it. */
export const shopProduct = (changes: Partial<ShopProduct> & Pick<ShopProduct, 'id' | 'name'>): ShopProduct => {
  const chain = changes.chain ?? 'Lidl'
  const url = PAGES[chain]?.(changes.id) ?? `https://sklep.test/${changes.id}`
  return { chain, brand: null, url, photo: `${url}.jpg`, picture: `${url}.jpg`, category: null, aisle: 'other', amount: null, unit: null, loose: false, barcode: null, priceGr: null, per100: null, ingredients: null, readOn: '2026-12-20', ...changes }
}

/** A person without shops, offers or anything else. */
export const NOBODY = '00000000-0000-7000-8000-000000000000'

/** What is kept of the first three chains, as a look at them leaves it. */
export interface Kept {
  asOf: LocalDate | null
  glovoAsOf: LocalDate | null
  products: ShopProduct[]
  byKey: Map<string, ShopProduct>
  notFood: PageWithout[]
  /** What those that are gone have cost. */
  past: Record<string, SeenPrice[]>
}

// The modules of the app are loaded below, not above: the end-to-end server has to say first which database it is.

export async function shelfNow(): Promise<Kept> {
  const { looks, shelfOf } = await import('../../src/products/store')
  const [{ products, past, notFood }, looked] = await Promise.all([shelfOf(SHOP_SITES), looks()])
  // Of several that were looked at together, the one looked at the longest ago.
  const days = SHOP_SITES.map((chain) => looked.get(chain)?.asOf ?? null)
  return {
    asOf: days.includes(null) ? null : days.sort()[0]!,
    glovoAsOf: looked.get('Glovo')?.asOf ?? null,
    products,
    byKey: new Map(products.map((product) => [keyOf(product), product])),
    notFood,
    past: Object.fromEntries(past)
  }
}

/** Nothing of any shop, and none of their food: there is one database for all the tests. */
export async function emptyShelf(): Promise<void> {
  const { inArray } = await import('drizzle-orm')
  const { db } = await import('../../src/db/client')
  const { foods, shopLooks, shopPagesWithout, shopProducts } = await import('../../src/db/schema')
  const { SHOP_SOURCE } = await import('../../src/nutrition/shop-foods')
  const { forgetWordCounts } = await import('../../src/products/service')
  await db.delete(shopProducts)
  await db.delete(shopLooks)
  await db.delete(shopPagesWithout)
  await db.delete(foods).where(inArray(foods.source, [SHOP_SOURCE]))
  forgetWordCounts()
}

/** These products and no others, as if the shops had been looked through on the day. What is known of them is worked out later. */
export async function stock(products: readonly ShopProduct[], asOf: LocalDate | null = null): Promise<void> {
  const { db } = await import('../../src/db/client')
  const { shopLooks, shopProducts } = await import('../../src/db/schema')
  const { beginLooks, endLooks, putProducts } = await import('../../src/products/store')
  await db.delete(shopProducts)
  await db.delete(shopLooks)
  await putProducts(products)
  if (asOf === null) return
  const looked = [...new Set([...SHOP_SITES, 'Glovo', ...products.map(({ chain }) => chain)])]
  await beginLooks(looked)
  await endLooks(looked, asOf)
}

/** The same, with all that is known of them. */
export async function putShelf(products: readonly ShopProduct[], asOf: LocalDate | null = null): Promise<void> {
  const { forgetWordCounts } = await import('../../src/products/service')
  const { workOut } = await import('../../src/products/worked')
  await stock(products, asOf)
  await workOut()
  forgetWordCounts()
}

/**
 * What the end-to-end server has: pasta whose price nobody knows, bananas sold by weight, and of
 * Lidl bread, eggs and the peppers that a leaflet of offers.spec.ts has on offer. The pasta says
 * all there is to say of it, the bread only what it is made of, and the rest needs no words. Two
 * are not of the sites: biscuits from the shop at Glovo, and flakes only their brand is known by.
 */
export const SHELF: ShopProduct[] = [
  shopProduct({
    chain: 'Biedronka',
    id: '0000000001',
    name: 'Makaron pełnoziarnisty świderki 500 g',
    brand: 'Kłosek',
    category: 'grains',
    aisle: 'dry',
    amount: 500,
    unit: 'g',
    per100: { kcal: 340, proteinG: 13, fatG: 2.5, carbsG: 62, fiberG: 9, sugarsG: 3, satFatG: 0.5, saltG: 0.01 },
    ingredients: 'mąka pełnoziarnista z pszenicy durum 100 %'
  }),
  shopProduct({ chain: 'Biedronka', id: '0000000002', name: 'Banan', category: 'fruits', aisle: 'produce', amount: 1300, unit: 'g', loose: true, picture: null }),
  shopProduct({ id: '11000001', name: 'Papryka czerwona', category: 'vegetables', aisle: 'produce', amount: 1000, unit: 'g', loose: true, priceGr: 1199 }),
  shopProduct({ id: '11000002', name: 'Chleb żytni', brand: 'Piekarnia', category: 'baked', aisle: 'bakery', amount: 500, unit: 'g', priceGr: 499, ingredients: 'mąka żytnia 60 %, woda, syrop glukozowo-fruktozowy, sól, drożdże' }),
  shopProduct({ id: '11000003', name: 'Jaja z wolnego wybiegu', category: 'dairy_eggs', aisle: 'dairy', amount: 10, unit: 'piece', priceGr: 999 }),
  shopProduct({ chain: 'Biedronka', id: '9000000000000000001', name: 'Herbatniki maślane 200 g', url: 'https://glovoapp.com/pl/pl/warszawa/stores/biedronka-waw', category: 'sweets', aisle: 'sweets', amount: 200, unit: 'g', priceGr: 529, listedBy: 'glovo', glovo: { id: '9000000000000000001', pricedOn: '2026-12-20' } }),
  shopProduct({ chain: 'Biedronka', id: '5900000000107', name: 'Płatki jaglane 400 g', brand: 'Kłosek', url: 'https://pl.openfoodfacts.org/product/5900000000107', category: 'grains', aisle: 'dry', amount: 400, unit: 'g', barcode: '5900000000107', picture: null, listedBy: 'brand', photographedOn: '2025-03-14' })
]
