/** What a request handler can rely on. */
import type { AuthSession, AuthUser } from './auth/auth'

/** Who sends measurements: a person with a session, or one of their trackers with its own key. */
export interface Sender {
  userId: string
  /** The tracker the key belongs to. null for a person. */
  trackerId: string | null
}

/**
 * `user` and `session` are set by `requireUser`, `sender` by `requireSender`. A handler of a route
 * without that middleware must not read them.
 */
export type AppEnv = {
  Variables: {
    user: AuthUser
    session: AuthSession
    sender: Sender
  }
}
