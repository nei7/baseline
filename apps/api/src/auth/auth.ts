/**
 * Logging in. Better Auth owns the users, sessions and password hashes; this file configures it
 * and adds the one rule of this app: an account can only be created with an invitation.
 */
import { PASSWORD_MIN_LENGTH } from '@baseline/shared'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { bearer } from 'better-auth/plugins/bearer'
import { config } from '../config'
import { db } from '../db/client'
import * as schema from '../db/schema'
import { allowedOrigins } from '../http/origins'
import { bindInvite, claimInvite, inviteNotRequired, releaseInvite } from './invites'

/** The registration form sends the invitation in this header, next to the usual sign-up body. */
export const INVITE_HEADER = 'x-invite-token'

/** Carries the address of the caller as this app reads it; src/app.ts sets it on every request. */
export const CLIENT_IP_HEADER = 'x-baseline-client-ip'

/** Carries a new session to the mobile app, which has no cookies. src/app.ts keeps it from browsers. */
export const SESSION_TOKEN_HEADER = 'set-auth-token'

const SIGN_UP = '/sign-up/email'

export const auth = betterAuth({
  appName: 'Baseline',
  baseURL: config.publicUrl,
  basePath: '/api/auth',
  secret: config.authSecret,
  trustedOrigins: () => allowedOrigins(),
  database: drizzleAdapter(db, { provider: 'pg', schema, usePlural: true }),
  advanced: {
    database: { generateId: 'uuid' },
    // Better Auth would read X-Forwarded-For by its own rules, and count everybody as one caller
    // when there is no proxy to write it.
    ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] }
  },
  // In production Better Auth allows three requests in ten seconds per address and route that
  // takes a password. Logging in is left out: it would also refuse the right password, and
  // guessing.ts already counts the wrong ones.
  rateLimit: { customRules: { '/sign-in/email': false } },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    autoSignIn: true
  },
  // The mobile app sends its session as `Authorization: Bearer`. Only the signed form is taken: the
  // bare token, which is in the database and in the body of a login, opens nothing by itself.
  plugins: [bearer({ requireSignature: true })],
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== SIGN_UP || inviteNotRequired()) return
      const email = typeof ctx.body?.email === 'string' ? ctx.body.email : ''
      // Claimed here, atomically, so two people cannot register with one link at the same moment.
      const claimed = await claimInvite(ctx.headers?.get(INVITE_HEADER) ?? '', email)
      if (!claimed) {
        throw new APIError('FORBIDDEN', { code: 'INVITE_REQUIRED', message: 'A valid invitation is required to create an account.' })
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== SIGN_UP || inviteNotRequired()) return
      const token = ctx.headers?.get(INVITE_HEADER) ?? ''
      const userId = ctx.context.newSession?.user.id
      // No session means the sign-up failed after the claim (address taken, password too short):
      // give the invitation back so the person can try again.
      if (userId) await bindInvite(token, userId)
      else await releaseInvite(token)
    })
  }
})

export type AuthUser = typeof auth.$Infer.Session.user
export type AuthSession = typeof auth.$Infer.Session.session
