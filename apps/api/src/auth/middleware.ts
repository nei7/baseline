import { createMiddleware } from 'hono/factory'
import type { AppEnv } from '../context'
import { ApiError } from '../http/errors'
import { auth } from './auth'

/** Lets the request through only with a valid session, and puts the person on the context. */
export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const found = await auth.api.getSession({ headers: c.req.raw.headers })
  if (!found) throw new ApiError(401, 'unauthorized', 'Log in to use this endpoint.')
  c.set('user', found.user)
  c.set('session', found.session)
  await next()
})
