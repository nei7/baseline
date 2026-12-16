/** Vitest global setup: a database for the run, with the migrations applied. Deleted when the run ends. */
import { type Cluster, startCluster } from './cluster'

let cluster: Cluster | undefined

export async function setup() {
  // Set by vitest.config.ts, which also hands the same address to the tests as DATABASE_URL.
  const url = process.env.BASELINE_TEST_DATABASE_URL
  if (!url) throw new Error('BASELINE_TEST_DATABASE_URL is not set; run the tests through vitest.config.ts')
  cluster = await startCluster(url)

  // Imported only now: the connection pool reads DATABASE_URL when the module loads.
  process.env.DATABASE_URL = url
  const { runMigrations } = await import('../../src/db/migrate')
  const { closeDb } = await import('../../src/db/client')
  await runMigrations()
  await closeDb()
}

export async function teardown() {
  cluster?.stop()
}
