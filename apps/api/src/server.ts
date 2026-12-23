import { serve } from '@hono/node-server'
import { createApp } from './app'
import { config } from './config'
import { closeDb } from './db/client'
import { runMigrations } from './db/migrate'
import { startWeekly } from './assistant/weekly'
import { startCoding } from './coding/sync'
import { endpoints } from './endpoints'
import { countDaysBeforeCounts } from './habits/backfill'
import { startLeaflets } from './leaflets/service'
import { startShopProducts } from './products/refresh'
import { startReminders } from './reminders/service'

if (config.authSecret === '') {
  console.error('BETTER_AUTH_SECRET is not set. Generate one (openssl rand -base64 32) and set it before starting the API in production.')
  process.exit(1)
}

try {
  await runMigrations()
} catch (error) {
  console.error(`Could not reach or migrate the database at ${redact(config.databaseUrl)}.`)
  console.error(config.production ? error : 'Is the development database running? Start it with: pnpm db:up')
  if (!config.production) console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}

// Once, for habits that kept themselves before the days of habits were counted.
await countDaysBeforeCounts()

const app = createApp()

const server = serve({ fetch: app.fetch, port: config.port, hostname: '0.0.0.0' }, (info) => {
  console.log(`baseline api ${config.version} on http://localhost:${info.port}  (reference: /api/docs, contract: /api/openapi.json)`)
  console.log(`endpoints: ${endpoints.length}; public address of the app: ${config.publicUrl}`)
})

server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code !== 'EADDRINUSE') throw error
  console.error(
    `Port ${config.port} is already in use, most likely by another copy of this API.\n` + `Stop that one, or start this one on another port: PORT=${config.port + 1} pnpm dev:api`
  )
  process.exit(1)
})

const stopReminders = startReminders()
const stopLeaflets = startLeaflets()
const stopWeekly = startWeekly()
const stopShopProducts = startShopProducts()
const stopCoding = startCoding()

// Let requests in flight finish and give the connections back before the container stops.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    stopReminders()
    stopLeaflets()
    stopWeekly()
    stopShopProducts()
    stopCoding()
    server.close(() => {
      void closeDb().finally(() => process.exit(0))
    })
    // A connection kept open by a client must not hold the shutdown forever.
    setTimeout(() => process.exit(0), 5000).unref()
  })
}

/** The address without the password, for logs. */
function redact(url: string): string {
  return url.replace(/\/\/([^:/@]+):[^@]*@/, '//$1:***@')
}
