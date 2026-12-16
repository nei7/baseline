import { ProgressSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import type { getProgressRoute } from './contract'
import { getProgress } from './service'

export const getProgressHandler: RouteHandler<typeof getProgressRoute, AppEnv> = async (c) => ok(c, ProgressSchema, await getProgress(c.get('user').id))
