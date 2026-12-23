/** Made-up products of the shops, for the API tests and the end-to-end server. */
import type { ShopProduct } from '../../src/products/file'

/** One of Lidl, with a photograph and nothing else, changed as a test needs it. */
export const shopProduct = (changes: Partial<ShopProduct> & Pick<ShopProduct, 'id' | 'name'>): ShopProduct => {
  const chain = changes.chain ?? 'Lidl'
  const url = { Lidl: `https://www.lidl.pl/p/x/p${changes.id}`, Biedronka: `https://zakupy.biedronka.pl/x-${changes.id}.html`, Dino: `https://marketdino.pl/produkt/x-${changes.id}` }[chain]
  return { chain, brand: null, url, photo: `${url}.jpg`, picture: `${url}.jpg`, category: null, aisle: 'other', amount: null, unit: null, loose: false, barcode: null, priceGr: null, per100: null, ingredients: null, readOn: '2026-12-20', ...changes }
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
