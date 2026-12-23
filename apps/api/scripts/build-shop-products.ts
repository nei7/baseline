/**
 * Fills the data folder of this server (.data, not in the repository) with the products of the
 * shop of Biedronka, of that shop at Glovo, and of the sites of Lidl and Dino, and a small photograph of each.
 *
 *   pnpm --filter @baseline/api catalog:shop-products
 *
 * It asks each shop for one thing a second, so the first time it takes over an hour. Stopped in
 * between, it goes on from there. What a shop has no photograph of gets that of Open Food Facts,
 * where there is one: as on the server, barcodes are looked up only with OPENFOODFACTS_CONTACT.
 * Afterwards the server looks for what is new once a week by itself (src/products/refresh.ts). The
 * food whose values are known gets to the search of food when the server starts, or at that weekly
 * look.
 */
import { localDateAt } from '@baseline/shared'
import { refreshShopProducts } from '../src/products/refresh'

const { products, read, pictures, missed } = await refreshShopProducts(localDateAt(new Date(), 'Europe/Warsaw'), (text) => console.log(text))
console.log(`${products} products, ${read} pages read, ${pictures} new photographs`)
if (missed.length > 0) console.error(`Not to the end: ${missed.join(', ')}. Run it again later.`)
process.exit(missed.length > 0 ? 1 : 0)
