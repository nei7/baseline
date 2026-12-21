/** A small list of made-up products in place of data/products-pl.json, for the API tests and the end-to-end server. */
import type { IngredientListFile, ProductFile } from '../../src/nutrition/product-catalog'

export const PRODUCTS: ProductFile & Pick<IngredientListFile, 'lists'> = {
  meta: { source: 'Open Food Facts', attribution: '© Open Food Facts contributors', license: 'ODbL-1.0', url: 'https://world.openfoodfacts.org/terms-of-use', asOf: '2026-12-20' },
  products: [
    ['5900000000015', 'Masło ekstra', 'Łąka', '200 g', 748, 0.7, 82, 0.8, null, 0.8, 54, 0.02, 'front_pl.4'],
    ['5900000000022', 'Masło ekstra', 'Łąka', '300 g', 748, 0.7, 82, 0.8, null, 0.8, 54, 0.02, 'front_pl.4'],
    ['5900000000039', 'Masło orzechowe', 'Orzeszek', '350 g', 620, 25, 50, 14, 8, 6, 9, 0.9, 'front_pl.7'],
    ['5900000000046', 'Twaróg półtłusty', 'Mleczarnia Testowa', '250 g', 115, 18, 4, 3.7, null, 3.7, 2.6, 0.1, 'front_pl.12'],
    ['5900000000053', 'Twaróg chudy', 'Mleczarnia Testowa', '250 g', 85, 19, 0.5, 3.5, null, 3.5, 0.3, 0.1, 'front_pl.9'],
    ['5900000000060', 'Sok jabłkowy', 'Sad', '1 l', 44, 0.1, 0, 10.5, null, 10, 0, 0, 'front_pl.3'],
    ['20198084', 'Ser gouda', 'Sad', null, 350, 25, 27, 0, null, 0, 18, 1.6, 'front_en.62']
  ],
  lists: [
    ['5900000000039', 'orzeszki ziemne 90 %, cukier, olej palmowy, sól'],
    ['5900000000046', 'mleko pasteryzowane, kultury bakterii mlekowych'],
    ['20198084', 'mleko pasteryzowane, sól, kultury bakterii mlekowych, podpuszczka, barwnik: annato']
  ]
}

/** A JPEG as far as its first bytes tell. */
export const PHOTO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
