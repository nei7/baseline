import { CodingLinkSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import type { getCodingLinkRoute, putCodingLinkRoute, refreshCodingRoute, removeCodingLinkRoute } from './contract'
import { getCodingLink, linkCoding, refreshCoding, unlinkCoding } from './service'

export const getCodingLinkHandler: RouteHandler<typeof getCodingLinkRoute, AppEnv> = async (c) => ok(c, CodingLinkSchema, await getCodingLink(c.get('user').id))

export const putCodingLinkHandler: RouteHandler<typeof putCodingLinkRoute, AppEnv> = async (c) => ok(c, CodingLinkSchema, await linkCoding(c.get('user').id, c.req.valid('json').token))

export const removeCodingLinkHandler: RouteHandler<typeof removeCodingLinkRoute, AppEnv> = async (c) =>
  ok(c, CodingLinkSchema, await unlinkCoding(c.get('user').id, c.req.valid('query').days === 'true'))

export const refreshCodingHandler: RouteHandler<typeof refreshCodingRoute, AppEnv> = async (c) => ok(c, CodingLinkSchema, await refreshCoding(c.get('user').id))
