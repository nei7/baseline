import { defineConfig } from 'vitest/config'

const port = Number(process.env.BASELINE_TEST_DB_PORT ?? 54329)
const databaseUrl = `postgres://baseline@127.0.0.1:${port}/baseline_test`

/** Without the products of the shops this computer may have. */
const NO_DATA = 'node_modules/.no-data'

// test/setup/postgres.ts runs in this process, before the workers: it starts the cluster at this
// address and loads the catalogues into it, those of the data folder too.
process.env.BASELINE_TEST_DATABASE_URL = databaseUrl
process.env.DATA_DIR = NO_DATA

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Starts a throwaway PostgreSQL cluster for the run and applies the migrations to it.
    globalSetup: ['test/setup/postgres.ts'],
    // The first test that asks what is known of a product reads all the ingredient lists of the copy:
    // over 3 seconds on a computer that does nothing else, and more on a busy one.
    testTimeout: 20_000,
    env: {
      DATABASE_URL: databaseUrl,
      DATA_DIR: NO_DATA,
      PUBLIC_URL: 'http://localhost:3000',
      BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret-0000',
      // No proxy in front of the tests: rate limits use the address of the connection.
      TRUSTED_PROXY_HOPS: '0',
      // Never the real model, whatever the shell has: the tests that need one bring a stand-in.
      ANTHROPIC_API_KEY: '',
      AI_MODEL_CHAT: '',
      AI_MODEL_SUMMARY: '',
      AI_MODEL_LEAFLET: '',
      AI_MODEL_LEAFLETS_AUTO: '',
      AI_MODEL_LEAFLETS_MATCH: '',
      AI_MODEL_RECIPES: '',
      AI_MONTHLY_BUDGET_USD: '',
      AI_MONTHLY_BUDGET_LEAFLETS_USD: '',
      // Nor the real Open Food Facts.
      OPENFOODFACTS_CONTACT: '',
      PUSH_PUBLIC_KEY: '',
      PUSH_PRIVATE_KEY: '',
      // Nor a real mailbox.
      SMTP_HOST: ''
    },
    // One database for the whole run. Tests keep apart by creating their own users.
    fileParallelism: false
  }
})
