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

const ROWS: ProductRow[] = [
  row(KEFIR, 'KEFIR PILOS', 'Pilos,Lidl', '400 g'),
  row(NEWER_KEFIR, 'Kefir', 'pilos', '400 g'),
  row(SKYR, 'Lidl skyr naturalny / Skyr přírodní', 'Pilos', '150 g'),
  row(BABY_FOOD, 'Mus jabłkowy dla dzieci', 'Lupilu', '100 g', [50, 0.3, 0.1, 11.5, 1.5, 10, 0, 0]),
  row(CHICKEN, 'Filet wędzony z kurczaka', 'Kraina Wędlin', '556 g', [110, 22, 2, 1, null, 1, 0.6, 2]),
  row(PICKLES, 'Ogórki kiszone', 'Nasza Spiżarnia', '900 g', [12, 0.6, 0.1, 1.5, 1, 1, 0, 2])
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
    [PICKLES, 'Biedronka', '2024-09-01', 'Nasza Spiżarnia', 'vegetables', 'canned']
  ]
}
