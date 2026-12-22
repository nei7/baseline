/** What a load is worked out from: the profile of a person, and the nights that count. */
import { type LoadBasis, type LoadMissing, type LocalDate, RESTING_WINDOW_DAYS, addDays, loadBasis } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import type { Tx } from '../db/client'
import { userProfiles } from '../db/schema'
import { type NightRow, countedNights } from '../nights/counted'

export interface LoadKnown {
  timeZone: string
  /** From as far back as the resting pulse of the first day needs them, to the night that ends on the day after the last. */
  nights: NightRow[]
  on: (date: LocalDate) => { basis: LoadBasis | null, missing: LoadMissing[] }
}

/** For every day between two days: the resting pulse is that of each day, and so is the age. */
export async function knownFor(tx: Tx, userId: string, from: LocalDate, to: LocalDate): Promise<LoadKnown> {
  const [profile] = await tx
    .select({ timeZone: userProfiles.timeZone, sex: userProfiles.sex, birthDate: userProfiles.birthDate, maxHeartRate: userProfiles.maxHeartRate })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
  const person = { sex: (profile?.sex ?? null) as LoadBasis['sex'], birthDate: profile?.birthDate ?? null, maxHeartRate: profile?.maxHeartRate ?? null }
  const nights = await countedNights(tx, userId, addDays(from, 1 - RESTING_WINDOW_DAYS), addDays(to, 1))
  const resting = nights.map((night) => ({ date: night.localDate, restingHr: night.restingHr }))
  return { timeZone: profile?.timeZone ?? 'Europe/Warsaw', nights, on: (date) => loadBasis(person, resting, date) }
}
