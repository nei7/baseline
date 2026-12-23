/** What the person let the assistant read, and what has to hold before anything goes to the model. */
import { type AssistantAllow, DEFAULT_ALLOW } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { db } from '../db/client'
import { assistantSettings } from '../db/schema'
import { ApiError } from '../http/errors'
import { claude } from './claude'
import { assertBudget } from './usage'

const NOTHING: AssistantAllow = { plan: false, habits: false, training: false, nutrition: false, shopping: false, mood: false, journal: false, body: false, screen: false, coding: false }

export type SettingsRow = typeof assistantSettings.$inferSelect

/** The row of a person, with what it allows. No row: never asked, or said no. */
export async function getSettings(userId: string): Promise<{ enabled: boolean, allow: AssistantAllow, row: SettingsRow | null }> {
  const [row] = await db.select().from(assistantSettings).where(eq(assistantSettings.userId, userId))
  // A part added to the app later is not covered by an older consent.
  return row ? { enabled: row.enabled, allow: { ...NOTHING, ...row.allow }, row } : { enabled: false, allow: DEFAULT_ALLOW, row: null }
}

/** What has to hold before anything is sent to the model. Answers with what it may read. */
export async function assertReady(userId: string, now: Date): Promise<AssistantAllow> {
  claude()
  const { enabled, allow } = await getSettings(userId)
  if (!enabled) throw new ApiError(403, 'forbidden', 'The person has not switched the assistant on.')
  await assertBudget(userId, now)
  return allow
}
