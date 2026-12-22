/** Routes of the photographs people add. No logic here. */
import { IdSchema, PictureInputSchema, PictureSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['pictures'], security: sessionSecurity, middleware: [requireUser], request: { params: z.object({ id: IdSchema }) } }

/** Photographs are larger than what every other request brings. */
export const PICTURES_PATH = '/api/v1/pictures/'

export const putPictureRoute = createRoute({
  ...guarded,
  method: 'put',
  path: `${PICTURES_PATH}{id}`,
  operationId: 'putPicture',
  summary: 'Send a photograph, to be named afterwards by an exercise or a recipe; one that nothing names is deleted after a week. Sent again, it changes nothing',
  request: { ...guarded.request, body: jsonBody(PictureInputSchema) },
  responses: {
    200: json(PictureSchema, 'The photograph is there'),
    404: problem('The id belongs to a photograph of somebody else'),
    ...sessionProblems
  }
})

export const getPictureRoute = createRoute({
  ...guarded,
  method: 'get',
  path: `${PICTURES_PATH}{id}`,
  operationId: 'getPicture',
  summary: "One of the person's own photographs",
  responses: { 200: { description: 'At most 1280 pixels on a side', content: { 'image/webp': { schema: z.string().meta({ format: 'binary' }) } } }, 404: problem('There is no such photograph'), ...sessionProblems }
})
