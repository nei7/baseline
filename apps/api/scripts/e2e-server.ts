/**
 * The whole app on one port, for the end-to-end tests: a throwaway database, the migrations, one
 * account, and the API serving the built web app (apps/web/.output/public), exactly as the
 * production image does. Playwright starts this and stops it when the tests are done.
 *
 *   pnpm --filter @baseline/web build && pnpm --filter @baseline/api e2e:server
 *
 * The mobile app's scenarios need only the API: with E2E_API_ONLY=1 the web app is left out.
 */
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { startCluster } from '../test/setup/cluster'
import { DINO, PICTURE, dinoList, dinoPage, leafletSites } from '../test/setup/leaflets'
import { KEFIR, KEFIR_CODE, openFoodFacts } from '../test/setup/open-food-facts'
import { SHOPS } from '../test/setup/shops'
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

let stopped = false
function stop() {
  if (stopped) return
  stopped = true
  cluster.stop()
}
process.on('exit', stop)
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit(0))

// The app reads its configuration when its modules load, so the environment comes first.
Object.assign(process.env, {
  PORT: port,
  PUBLIC_URL: origin,
  DATABASE_URL: cluster.url,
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

// One product has a barcode; the real Open Food Facts is never asked.
const { replaceOpenFoodFacts } = await import('../src/nutrition/open-food-facts')
replaceOpenFoodFacts({ contact: 'stand-in', fetch: openFoodFacts({ [KEFIR_CODE]: KEFIR }).fetch })

// A few made-up shops at one corner instead of those of the whole country.
const { replaceShopCatalog } = await import('../src/shops/catalog')
replaceShopCatalog(SHOPS)

// One chain has a leaflet of two pages; no site of a shop is ever asked.
const { replaceLeafletSites } = await import('../src/leaflets/sources')
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
replaceLeafletSites(leafletSites({ [DINO]: dinoList({ id: 1, name: 'Gazetka testowa', from: inDays(-2), to: inDays(5), pages: ['p1', 'p2'] }), [dinoPage('p1')]: PICTURE, [dinoPage('p2')]: PICTURE }))

const { runMigrations } = await import('../src/db/migrate')
await runMigrations()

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
