/** Made-up products of the own brands of the chains, in place of data/own-brand-products.json, with what the catalogue of products says of them. */
import type { ProductFile, ProductRow } from '../../src/nutrition/product-catalog'
import type { OwnBrandFile } from '../../src/products/own-brand-products'
import { PRODUCTS } from './products'

const DAIRY = [60, 3.4, 2, 4.7, null, 4.7, 1.2, 0.1] as const
const row = (barcode: string, name: string, brand: string, quantity: string | null, values: readonly (number | null)[] = DAIRY): ProductRow => [barcode, name, brand, quantity, ...values, 'front_pl.5'] as ProductRow

/** As people typed them in. */
export const KEFIR = '5900000000701'
export const NEWER_KEFIR = '5900000000718'
export const SKYR = '5900000000725'
export const BABY_FOOD = '5900000000732'
export const CHICKEN = '2970722005561'
export const PICKLES = '5900000000749'
/** Of a chain whose lists are read one after another (lists.ts), and of one without a list. */
export const GOUDA = '5900000000756'
export const BUTTER = '5900000000763'
export const GROATS = '5900000000770'

const ROWS: ProductRow[] = [
  row(KEFIR, 'KEFIR PILOS', 'Pilos,Lidl', '400 g'),
  row(NEWER_KEFIR, 'Kefir', 'pilos', '400 g'),
  row(SKYR, 'Lidl skyr naturalny / Skyr přírodní', 'Pilos', '150 g'),
  row(BABY_FOOD, 'Mus jabłkowy dla dzieci', 'Lupilu', '100 g', [50, 0.3, 0.1, 11.5, 1.5, 10, 0, 0]),
  row(CHICKEN, 'Filet wędzony z kurczaka', 'Kraina Wędlin', '556 g', [110, 22, 2, 1, null, 1, 0.6, 2]),
  row(PICKLES, 'Ogórki kiszone', 'Nasza Spiżarnia', '900 g', [12, 0.6, 0.1, 1.5, 1, 1, 0, 2]),
  row(GOUDA, 'Ser gouda w plastrach', 'Testowa Dolina', '150 g', [340, 25, 27, 0, null, 0, 18, 1.5]),
  row(BUTTER, 'MASŁO EKSTRA', 'Testowa Dolina', '200 g', [748, 0.7, 82, 0.7, null, 0.7, 54, 0.1]),
  row(GROATS, 'Kasza gryczana', 'Zwykła Półka', '400 g', [343, 12.6, 3.1, 69, 5.9, 0, 0.6, 0])
]

export const WITH_OWN_BRANDS: ProductFile & Pick<typeof PRODUCTS, 'lists'> = { ...PRODUCTS, products: [...PRODUCTS.products, ...ROWS] }

export const OWN_BRANDS: OwnBrandFile = {
  meta: PRODUCTS.meta,
  products: [
    [KEFIR, 'Lidl', '2024-02-03', 'Pilos', 'dairy_eggs', 'dairy'],
    [NEWER_KEFIR, 'Lidl', '2026-05-06', 'Pilos', 'dairy_eggs', 'dairy'],
    [SKYR, 'Lidl', '2025-03-10', 'Pilos', 'dairy_eggs', 'dairy'],
    [BABY_FOOD, 'Lidl', '2025-08-09', 'Lupilu', null, 'children'],
    [CHICKEN, 'Biedronka', '2025-11-12', 'Kraina Wędlin', 'sausages', 'meat'],
    [PICKLES, 'Biedronka', '2024-09-01', 'Nasza Spiżarnia', 'vegetables', 'canned'],
    [GOUDA, 'Testowy', '2026-02-03', 'Testowa Dolina', 'dairy_eggs', 'dairy'],
    [BUTTER, 'Testowy', '2025-10-11', 'Testowa Dolina', 'dairy_eggs', 'dairy'],
    [GROATS, 'Bez Listy', '2025-04-05', 'Zwykła Półka', 'grains', 'dry']
  ]
}
