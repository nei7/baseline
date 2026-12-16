/**
 * Invitations. The app is closed: an account can be created only with a link somebody who already
 * has one made. A link works once, for a limited time, and optionally for one address only.
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash, randomBytes } from 'node:crypto'
import type { CreatedInvite, Invite, InviteCheck } from '@baseline/shared'
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm'
import { config } from '../config'
import { db } from '../db/client'
import { invites } from '../db/schema'
import { ApiError } from '../http/errors'

type InviteRow = typeof invites.$inferSelect

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex')

/** A token is 32 random bytes; anything else cannot be one, and is not worth a query. */
const looksLikeToken = (token: string): boolean => /^[A-Za-z0-9_-]{43}$/.test(token)

function stateOf(row: InviteRow, now: Date): Invite['state'] {
  if (row.usedAt) return 'used'
  return row.expiresAt.getTime() <= now.getTime() ? 'expired' : 'open'
}

function view(row: InviteRow, now: Date): Invite {
  return {
    id: row.id,
    email: row.email,
    note: row.note,
    state: stateOf(row, now),
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    usedAt: row.usedAt ? row.usedAt.toISOString() : null
  }
}

export async function createInvite(
  userId: string,
  input: { id: string; email: string | null; note: string | null; validDays: number },
  now: Date = new Date()
): Promise<CreatedInvite> {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(now.getTime() + input.validDays * 86_400_000)
  const inserted = await db
    .insert(invites)
    .values({ id: input.id, userId, tokenHash: hashToken(token), email: input.email?.trim().toLowerCase() ?? null, note: input.note, expiresAt })
    .onConflictDoNothing({ target: invites.id })
    .returning()
  const row = inserted[0]
  // The link is shown only now, so a repeated request cannot be answered with the same body as the first.
  if (!row) throw new ApiError(409, 'conflict', 'An invitation with this id already exists.')
  return { ...view(row, now), token, url: `${config.publicUrl}/register?invite=${token}` }
}

export async function listInvites(userId: string, now: Date = new Date()): Promise<Invite[]> {
  const rows = await db.select().from(invites).where(eq(invites.userId, userId)).orderBy(desc(invites.createdAt))
  return rows.map((row) => view(row, now))
}

/** Removes an invitation that was not used yet. One that was used stays, as a record of who invited whom. */
export async function revokeInvite(userId: string, id: string): Promise<void> {
  const removed = await db
    .delete(invites)
    .where(and(eq(invites.id, id), eq(invites.userId, userId), isNull(invites.usedAt)))
    .returning({ id: invites.id })
  if (removed.length > 0) return
  const existing = await db
    .select({ id: invites.id })
    .from(invites)
    .where(and(eq(invites.id, id), eq(invites.userId, userId)))
  if (existing.length > 0) throw new ApiError(409, 'conflict', 'This invitation was already used and cannot be removed.')
  throw new ApiError(404, 'not_found', 'No invitation with this id.')
}

/** What the registration page may know about a link. It never says why a link is not valid. */
export async function checkInvite(token: string, now: Date = new Date()): Promise<InviteCheck> {
  if (!looksLikeToken(token)) return { valid: false, email: null }
  const rows = await db
    .select()
    .from(invites)
    .where(eq(invites.tokenHash, hashToken(token)))
  const row = rows[0]
  if (!row || stateOf(row, now) !== 'open') return { valid: false, email: null }
  return { valid: true, email: row.email }
}

/**
 * Takes the invitation for a sign-up that is about to happen. One statement, so that of two
 * simultaneous sign-ups with the same link exactly one succeeds.
 */
export async function claimInvite(token: string, email: string, now: Date = new Date()): Promise<boolean> {
  if (!looksLikeToken(token)) return false
  const claimed = await db
    .update(invites)
    .set({ usedAt: now })
    .where(
      and(
        eq(invites.tokenHash, hashToken(token)),
        isNull(invites.usedAt),
        gt(invites.expiresAt, now),
        // An invitation for one address works for that address only.
        sql`(${invites.email} is null or ${invites.email} = ${email.trim().toLowerCase()})`
      )
    )
    .returning({ id: invites.id })
  return claimed.length > 0
}

/** Records who registered with the invitation. */
export async function bindInvite(token: string, userId: string): Promise<void> {
  if (!looksLikeToken(token)) return
  await db
    .update(invites)
    .set({ usedBy: userId })
    .where(eq(invites.tokenHash, hashToken(token)))
}

/** Gives back an invitation whose sign-up did not go through. */
export async function releaseInvite(token: string): Promise<void> {
  if (!looksLikeToken(token)) return
  await db
    .update(invites)
    .set({ usedAt: null })
    .where(and(eq(invites.tokenHash, hashToken(token)), isNull(invites.usedBy)))
}

/**
 * The first account has nobody to invite it, so the script that creates it (`pnpm user:create`)
 * runs the sign-up inside this scope. Nothing in the server ever enters it.
 */
const withoutInviteScope = new AsyncLocalStorage<true>()

export const signUpWithoutInvite = <T>(run: () => Promise<T>): Promise<T> => withoutInviteScope.run(true, run)

export const inviteNotRequired = (): boolean => withoutInviteScope.getStore() === true
