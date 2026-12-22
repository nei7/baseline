/**
 * Fills the data folder of this server (.data, not in the repository) with what the makers of food say of their
 * products on their own pages: what they are made of, and what 100 g has. The list is in src/products/makers.ts.
 *
 *   pnpm --filter @baseline/api catalog:maker-products
 *
 * Run it after catalog:shop-products. It asks each site for one thing a second, six sites side by side, so the first
 * time it takes about an hour. Stopped in between, it goes on from there. Then it asks for the barcodes that still have
 * something open: the shop Lisek, and Open Food Facts, that one only with OPENFOODFACTS_CONTACT. Afterwards the
 * server looks for what is new once a week by itself (src/products/refresh.ts).
 */
import { localDateAt } from '@baseline/shared'
import { refreshMakerProducts } from '../src/products/maker-refresh'

const { products, read, asked, missed } = await refreshMakerProducts(localDateAt(new Date(), 'Europe/Warsaw'), (text) => console.log(text))
console.log(`${products} products, ${read} pages read, ${asked} barcodes asked for`)
if (missed.length > 0) console.error(`Not to the end: ${missed.join(', ')}. Run it again later.`)
process.exit(missed.length > 0 ? 1 : 0)
