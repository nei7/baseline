/** Made-up products of the shops, for the API tests and the end-to-end server. */
import type { ShopProduct } from '../../src/products/file'

/** One of Lidl, with a photograph and nothing else, changed as a test needs it. */
export const shopProduct = (changes: Partial<ShopProduct> & Pick<ShopProduct, 'id' | 'name'>): ShopProduct => {
  const chain = changes.chain ?? 'Lidl'
  const url = chain === 'Lidl' ? `https://www.lidl.pl/p/x/p${changes.id}` : `https://zakupy.biedronka.pl/x-${changes.id}.html`
  return { chain, brand: null, url, photo: `${url}.jpg`, picture: `${url}.jpg`, category: null, aisle: 'other', amount: null, unit: null, loose: false, barcode: null, priceGr: null, per100: null, readOn: '2026-12-20', ...changes }
}
