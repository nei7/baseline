import { AimsSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import type { listAimsRoute, putAimRoute } from './contract'
import { listAims, saveAim } from './service'

export const listAimsHandler: RouteHandler<typeof listAimsRoute, AppEnv> = async (c) => ok(c, AimsSchema, await listAims(c.get('user').id, c.req.valid('query').date))

export const putAimHandler: RouteHandler<typeof putAimRoute, AppEnv> = async (c) => ok(c, AimsSchema, await saveAim(c.get('user').id, c.req.valid('param').kind, c.req.valid('json')))
