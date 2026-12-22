import { PictureSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import type { getPictureRoute, putPictureRoute } from './contract'
import { readPicture, savePicture } from './service'

export const putPictureHandler: RouteHandler<typeof putPictureRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await savePicture(c.get('user').id, id, c.req.valid('json').image)
  return ok(c, PictureSchema, { id })
}

/** It never changes, so the browser may keep it for a week: a kitchen and a gym are where the connection is worst. */
export const getPictureHandler: RouteHandler<typeof getPictureRoute, AppEnv> = async (c) =>
  c.body(new Uint8Array(await readPicture(c.get('user').id, c.req.valid('param').id)), 200, { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=604800, immutable' })
