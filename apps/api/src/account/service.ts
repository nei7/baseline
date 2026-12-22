/** The profile of the logged-in person. */
import { type Me, type Profile, isLocalDate, localDateAt } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import type { AuthUser } from '../auth/auth'
import { db } from '../db/client'
import { userProfiles } from '../db/schema'
import { recordActivity } from '../progress/service'

type ProfileRow = typeof userProfiles.$inferSelect

function toProfile(row: ProfileRow): Profile {
  return {
    displayName: row.displayName,
    // The columns are plain text; the contract schema checks the values on the way out.
    locale: row.locale as Profile['locale'],
    timeZone: row.timeZone,
    dayStartHour: row.dayStartHour,
    sex: row.sex as Profile['sex'],
    birthDate: row.birthDate,
    heightCm: row.heightCm,
    maxHeartRate: row.maxHeartRate
  }
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const rows = await db.select().from(userProfiles).where(eq(userProfiles.userId, userId))
  return rows[0] ? toProfile(rows[0]) : null
}

export async function getMe(user: AuthUser): Promise<Me> {
  return { user: { id: user.id, email: user.email, name: user.name }, profile: await getProfile(user.id) }
}

/** Saves the whole profile. The first save is the end of onboarding and earns the first points. */
export async function saveProfile(user: AuthUser, profile: Profile, now: Date = new Date()): Promise<Me> {
  const values = {
    displayName: profile.displayName,
    locale: profile.locale,
    timeZone: profile.timeZone,
    dayStartHour: profile.dayStartHour,
    sex: profile.sex,
    birthDate: profile.birthDate,
    heightCm: profile.heightCm,
    // An app from before the highest pulse saves the profile without it, and must not wipe it out.
    ...(profile.maxHeartRate === undefined ? {} : { maxHeartRate: profile.maxHeartRate })
  }
  await db.transaction(async (tx) => {
    await tx
      .insert(userProfiles)
      .values({ userId: user.id, ...values })
      .onConflictDoUpdate({ target: userProfiles.userId, set: values })
    const today = localDateAt(now, profile.timeZone, profile.dayStartHour)
    // Recorded on every save and written once: the ledger keeps one fact per subject.
    if (isLocalDate(today)) await recordActivity(user.id, { type: 'profile_completed', subject: user.id, localDate: today }, tx)
  })
  return getMe(user)
}
