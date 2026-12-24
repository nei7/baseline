/** Runtime configuration, read once from the environment (see .env.example at the repo root). */
import { resolve } from 'node:path'

const env = process.env
const REPO_ROOT = resolve(import.meta.dirname, '../../..')
const port = Number(env.PORT ?? 8787)
const production = env.NODE_ENV === 'production'

/** Good enough for a laptop. A deployment must set BETTER_AUTH_SECRET; the server refuses to start without it. */
const DEV_AUTH_SECRET = 'dev-only-secret-never-use-this-on-a-server-0000'

/** The model of every call that has none of its own set. Its price has to be in src/assistant/prices.ts. */
const DEFAULT_MODEL = 'claude-sonnet-5-6'

export const config = {
  port,
  /** Contract version; keep in step with package.json. */
  version: '0.7.0',
  production,
  /** The development cluster started by `pnpm db:up` listens here. */
  databaseUrl: env.DATABASE_URL || 'postgres://baseline@127.0.0.1:5433/baseline',
  /**
   * The one public address of the app. The browser only ever talks to this origin: in development
   * it is the Nuxt dev server, which passes /api on to this API; in production the proxy does.
   */
  publicUrl: (env.PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, ''),
  /** Signs session cookies. */
  authSecret: env.BETTER_AUTH_SECRET || (production ? '' : DEV_AUTH_SECRET),
  /** Files the app writes while it runs (uploads). */
  dataDir: resolve(REPO_ROOT, env.DATA_DIR || '.data'),
  /** The built web app, served next to the API by the production image. Empty: only /api is served. */
  webDist: env.WEB_DIST ? resolve(REPO_ROOT, env.WEB_DIST) : null,
  /**
   * Proxies in front of the API that append the address they saw to X-Forwarded-For (Coolify's
   * proxy: 1). The client is the entry this many places from the end. 0 = ignore the header.
   */
  trustedProxyHops: Math.max(0, Number(env.TRUSTED_PROXY_HOPS || 1) || 0),
  /** The assistant. Without a key it is switched off and the rest of the app works as before. */
  assistant: {
    apiKey: env.ANTHROPIC_API_KEY || null,
    /** Empty: the address of the Claude API. The end-to-end tests point it at a stand-in. */
    baseUrl: env.ANTHROPIC_BASE_URL || null,
    chatModel: env.AI_MODEL_CHAT || DEFAULT_MODEL,
    summaryModel: env.AI_MODEL_SUMMARY || env.AI_MODEL_CHAT || DEFAULT_MODEL,
    /** Reads the pages of leaflets, which are pictures: the largest part of what a person may spend. */
    leafletModel: env.AI_MODEL_LEAFLET || env.AI_MODEL_CHAT || DEFAULT_MODEL,
    /** Reads the leaflets the server loads by itself: hundreds of pages a week, so a cheaper model may be wanted here. */
    leafletsModel: env.AI_MODEL_LEAFLETS_AUTO || env.AI_MODEL_LEAFLET || env.AI_MODEL_CHAT || DEFAULT_MODEL,
    /** Chooses which product an offer of those leaflets is about, among a few found by the name: text only, a short answer. */
    matchModel: env.AI_MODEL_LEAFLETS_MATCH || env.AI_MODEL_LEAFLETS_AUTO || env.AI_MODEL_LEAFLET || env.AI_MODEL_CHAT || DEFAULT_MODEL,
    /** Composes recipes out of the products somebody picked. */
    recipesModel: env.AI_MODEL_RECIPES || env.AI_MODEL_CHAT || DEFAULT_MODEL,
    /** The most one person's use may cost in a calendar month, in US dollars. */
    monthlyBudgetUsd: Math.max(0, Number(env.AI_MONTHLY_BUDGET_USD || 10) || 0),
    /** How much of it may go on leaflets loaded by themselves, so that something is left for the rest. */
    leafletsBudgetUsd: Math.max(0, Number(env.AI_MONTHLY_BUDGET_LEAFLETS_USD || Number(env.AI_MONTHLY_BUDGET_USD || 10) / 2) || 0)
  },
  /**
   * Barcodes are looked up in Open Food Facts, which asks every app to say who runs it. Without an
   * address to write to nothing is asked, and a scan finds only the person's own products.
   */
  openFoodFacts: { contact: env.OPENFOODFACTS_CONTACT?.trim() || null },
  /**
   * Reminders by e-mail, sent from a mailbox of whoever runs this server. Without the host, the
   * user and the password the app offers none.
   */
  mail: {
    host: env.SMTP_HOST || null,
    port: Number(env.SMTP_PORT || 587),
    user: env.SMTP_USER || null,
    password: env.SMTP_PASSWORD || null,
    /** Usually the mailbox itself; most providers refuse any other. */
    from: env.SMTP_FROM || env.SMTP_USER || null
  },
  /** Notifications. Without both keys (`pnpm push:keys`) the app offers none. */
  push: {
    publicKey: env.PUSH_PUBLIC_KEY || null,
    privateKey: env.PUSH_PRIVATE_KEY || null,
    /** Who is sending, for the push services: an address of a page, never a person's e-mail. */
    subject: env.PUBLIC_URL?.startsWith('https://') ? env.PUBLIC_URL : 'https://baseline.invalid'
  }
} as const
