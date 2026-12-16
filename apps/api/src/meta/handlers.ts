import { HealthSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import { sql } from 'drizzle-orm'
import { config } from '../config'
import type { AppEnv } from '../context'
import { db } from '../db/client'
import { ok } from '../http/respond'
import type { healthRoute } from './contract'

export const healthHandler: RouteHandler<typeof healthRoute, AppEnv> = async (c) => {
  // Always 200 while the process is alive: the container health check should not restart the API
  // because the database is briefly away.
  const database = await db.execute(sql`select 1`).then(
    () => 'ok' as const,
    () => 'down' as const
  )
  return ok(c, HealthSchema, { status: database === 'ok' ? 'ok' : 'degraded', version: config.version, database })
}
