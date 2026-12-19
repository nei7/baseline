import { createMiddleware } from 'hono/factory'
import { requireUser } from '../auth/middleware'
import type { AppEnv } from '../context'
import { ApiError } from '../http/errors'
import { senderWith } from './trackers'

/** The token of a session never begins like this: it has only letters and digits before its signature. */
const TRACKER_KEY = /^bearer +(baseline_\S+)$/i

/** Lets in a person with a session, or one of their trackers with its key. A key opens this and nothing else. */
export const requireSender = createMiddleware<AppEnv>(async (c, next) => {
  const key = TRACKER_KEY.exec(c.req.header('authorization') ?? '')?.[1]
  if (key === undefined) {
    return requireUser(c, async () => {
      c.set('sender', { userId: c.get('user').id, trackerId: null })
      await next()
    })
  }
  const sender = await senderWith(key)
  if (!sender) throw new ApiError(401, 'unauthorized', 'This key does not work: it was replaced, or its tracker was removed.')
  c.set('sender', sender)
  await next()
})
