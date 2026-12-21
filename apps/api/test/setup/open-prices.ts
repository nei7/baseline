/** A few made-up prices in place of data/prices-pl.json, for the API tests and the end-to-end server. */
import type { OpenPriceFile } from '../../src/prices/open-prices'

export const OPEN_PRICES: OpenPriceFile = {
  meta: { source: 'Open Prices', attribution: '© Open Food Facts contributors', license: 'ODbL-1.0', url: 'https://prices.openfoodfacts.org', asOf: '2026-12-15' },
  prices: [
    // The shop of the test catalogue at Projektowa 1 (node/1), and another Lidl (node/5).
    [101, 'Lidl', 'node/1', 'Mleko 3,2%', '5900000000015', 389, 1000, 'ml', 0, '2026-12-10'],
    [102, 'Lidl', 'node/5', 'Jabłka', 0, 449, 1000, 'g', 1, '2026-12-01'],
    [103, 'Biedronka', 'way/2', 'Chleb', 0, 429, 1, 'piece', 0, '2026-11-28'],
    [104, 'Kaufland', 'way/90', 'Masło', 0, 699, 200, 'g', 0, '2026-12-12']
  ]
}
