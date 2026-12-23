/**
 * The whole app on one port, for the end-to-end tests: a throwaway database, the migrations, one
 * account, and the API serving the built web app (apps/web/.output/public), exactly as the
 * production image does. Playwright starts this and stops it when the tests are done.
 *
 *   pnpm --filter @baseline/web build && pnpm --filter @baseline/api e2e:server
 *
 * The mobile app's scenarios need only the API: with E2E_API_ONLY=1 the web app is left out.
 */
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { startCluster } from '../test/setup/cluster'
import { DINO, dinoList, dinoPage, dinoPageOf, dinoPhoto, dinoProductPage, leafletSites } from '../test/setup/leaflets'
import { KEFIR, KEFIR_CODE, openFoodFacts } from '../test/setup/open-food-facts'
import { PRODUCTS } from '../test/setup/products'
import { SHELF } from '../test/setup/shop-products'
import { SHOPS } from '../test/setup/shops'
import { OPEN_PRICES } from '../test/setup/open-prices'
import { WAKA_ACCOUNT, WAKA_TOKEN, wakaTime } from '../test/setup/wakatime'
import { startClaude } from './e2e-claude'

const port = process.env.E2E_PORT ?? '8799'
// The address the browser uses. It differs from the API's own port only when something else (the
// Nuxt dev server) stands in front and passes /api on.
const origin = process.env.E2E_PUBLIC_URL ?? `http://localhost:${port}`
const webDist = process.env.E2E_API_ONLY ? '' : resolve(import.meta.dirname, '../../web/.output/public')

if (webDist && !existsSync(resolve(webDist, 'index.html'))) {
  console.error('The web app is not built. Run: pnpm --filter @baseline/web build')
  process.exit(1)
}

const cluster = await startCluster(`postgres://baseline@127.0.0.1:${process.env.E2E_DB_PORT ?? '54330'}/baseline_e2e`)

/** For what the server keeps in files, instead of the products of the shops this computer may have. */
const data = mkdtempSync(join(tmpdir(), 'baseline-e2e-'))

let stopped = false
function stop() {
  if (stopped) return
  stopped = true
  cluster.stop()
  rmSync(data, { recursive: true, force: true })
}
process.on('exit', stop)
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit(0))

// The app reads its configuration when its modules load, so the environment comes first.
Object.assign(process.env, {
  PORT: port,
  PUBLIC_URL: origin,
  DATABASE_URL: cluster.url,
  DATA_DIR: data,
  BETTER_AUTH_SECRET: 'e2e-secret-e2e-secret-e2e-secret-0000',
  WEB_DIST: webDist,
  TRUSTED_PROXY_HOPS: '0',
  // The assistant answers from a script on this machine, whatever key the shell has.
  ANTHROPIC_API_KEY: 'stand-in',
  ANTHROPIC_BASE_URL: startClaude(Number(process.env.E2E_CLAUDE_PORT ?? 8798)),
  AI_MODEL_CHAT: '',
  AI_MODEL_SUMMARY: '',
  AI_MODEL_LEAFLET: '',
  AI_MODEL_LEAFLETS_AUTO: '',
  AI_MODEL_LEAFLETS_MATCH: '',
  AI_MODEL_RECIPES: '',
  AI_MONTHLY_BUDGET_USD: '',
  AI_MONTHLY_BUDGET_LEAFLETS_USD: '',
  OPENFOODFACTS_CONTACT: '',
  PUSH_PUBLIC_KEY: '',
  PUSH_PRIVATE_KEY: '',
  SMTP_HOST: ''
})

// Notifications end here instead of at a push service.
const { replaceSender } = await import('../src/reminders/push')
replaceSender(async () => 'sent')

const { replaceMailer } = await import('../src/reminders/mail')
replaceMailer(async () => undefined)

const drawn = (width: number, height: number, shapes: string) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fff"/>${shapes}</svg>`))

// One product has a barcode, and all have the same picture; the real Open Food Facts is never asked.
const { replaceOpenFoodFacts } = await import('../src/nutrition/open-food-facts')
const { fetch: lookUp } = openFoodFacts({ [KEFIR_CODE]: KEFIR })
const photo = new Uint8Array(await drawn(200, 200, '<rect x="50" y="20" width="100" height="160" rx="12" fill="#3b82c4"/><rect x="62" y="70" width="76" height="50" fill="#fff"/>').jpeg().toBuffer())
replaceOpenFoodFacts({ contact: 'stand-in', fetch: async (url, init) => (String(url).startsWith('https://images.openfoodfacts.org/') ? new Response(photo) : lookUp(url, init)) })

// A few made-up products instead of all that are sold in Poland.
const { replaceProductCatalog } = await import('../src/nutrition/product-catalog')
replaceProductCatalog(PRODUCTS)

// A few made-up shops at one corner instead of those of the whole country.
const { replaceShopCatalog } = await import('../src/shops/catalog')
replaceShopCatalog(SHOPS)

// A few made-up prices of Open Prices instead of the copy; the real one is never asked.
const { replaceOpenPrices } = await import('../src/prices/open-prices')
replaceOpenPrices(OPEN_PRICES)

// A few made-up products of the shops, looked through today: the weekly look does not begin.
const { writePicture, writeShopProducts } = await import('../src/products/file')
const lookedOn = new Date().toISOString().slice(0, 10)
const pack = await drawn(300, 300, '<rect x="90" y="40" width="120" height="220" rx="16" fill="#d08a3c"/><rect x="106" y="110" width="88" height="70" fill="#fff"/>').webp().toBuffer()
writeShopProducts({ asOf: lookedOn, glovoAsOf: lookedOn, busyUntil: null, products: SHELF })
for (const product of SHELF) if (product.picture) writePicture(product, pack)

// One chain has a leaflet of three pages, of which the last names its product; no site of a shop is ever asked.
const { replaceLeafletSites } = await import('../src/leaflets/sources')
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
// A tub of cheese with its price, at the place the stand-in for the model names (BOX in e2e-claude.ts), and another offer next to it.
const page = await drawn(900, 1200, '<rect width="900" height="110" fill="#f2c230"/><rect x="150" y="190" width="260" height="200" rx="24" fill="#dbe9f7" stroke="#3b82c4" stroke-width="10"/><rect x="190" y="250" width="180" height="70" fill="#3b82c4"/><rect x="110" y="420" width="200" height="110" fill="#c62f2f"/><circle cx="680" cy="300" r="110" fill="#e08a2e"/><rect x="560" y="440" width="200" height="90" fill="#c62f2f"/>').png().toBuffer()
const CURD = { id: 31, name: 'Twaróg chudy 250g mix' }
replaceLeafletSites(
  leafletSites({
    [DINO]: dinoList({ id: 1, name: 'Gazetka testowa', from: inDays(-2), to: inDays(5), pages: ['p1', 'p2', 'named'], spots: { named: [CURD] } }),
    [dinoPage('p1')]: page,
    [dinoPage('p2')]: page,
    [dinoPageOf(CURD.id)]: dinoProductPage(CURD.id, CURD.name, { shelf: ['Nabiał', 'Sery białe'], codes: ['5900000000053'], price: '2.99', oldPrice: '3.99' }),
    [dinoPhoto(CURD.id)]: pack
  })
)

// WakaTime takes one token and has two days of coding for it, whatever day it is; the real one is never asked.
const { replaceWakaTime } = await import('../src/coding/wakatime')
replaceWakaTime(wakaTime({ [WAKA_TOKEN]: WAKA_ACCOUNT }))

const { runMigrations } = await import('../src/db/migrate')
await runMigrations()
// As the server does a moment after its start: those with values are food everybody finds.
await (await import('../src/products/service')).listShopProducts()

// The first person, who then invites the others from inside the app.
const { auth } = await import('../src/auth/auth')
const { signUpWithoutInvite } = await import('../src/auth/invites')
await signUpWithoutInvite(() =>
  auth.api.signUpEmail({
    body: {
      name: process.env.E2E_USER_NAME ?? 'Ala',
      email: process.env.E2E_USER_EMAIL ?? 'ala@example.test',
      password: process.env.E2E_USER_PASSWORD ?? 'correct horse battery staple'
    }
  })
)

await import('../src/server')
