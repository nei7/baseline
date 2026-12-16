/** What a request handler can rely on. */
import type { AuthSession, AuthUser } from './auth/auth'

/**
 * `user` and `session` are set by `requireUser`. A handler of a route without that middleware
 * must not read them.
 */
export type AppEnv = {
  Variables: {
    user: AuthUser
    session: AuthSession
  }
}
