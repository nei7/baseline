/** The report of vitamins and minerals. */
import { LOW_SHARE, type LocalDate, type NutrientReport, REFERENCE_KEYS, type ReferenceKey, type ReferencePerson, addDays, ageOn, referenceFor } from '@baseline/shared'
import { and, desc, eq, gte, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm'
import { getProfile } from '../account/service'
import { db } from '../db/client'
import { diaryEntries, foods } from '../db/schema'
import { USUAL_KCAL } from './inside'
import { getTargets } from './service'

const FOODS_SHOWN = 3
const IDEAS_SHOWN = 4

/**
 * What people eat as food, with how much of it makes a helping. Spices, sweets and drinks are
 * not here: they hold a lot per 100 g, which nobody eats of them. The weights are round figures
 * for comparing foods with each other, not advice on how much to eat.
 */
const HELPINGS: Record<string, number> = { vegetables: 150, fruits: 150, legumes: 150, grains: 150, poultry: 120, beef: 120, pork: 120, lamb_game: 120, fish: 120, dairy_eggs: 60, nuts_seeds: 30 }
/** Ingredients, herbs and dry goods: not eaten the way the catalogue lists them, or not by the plate. Frozen ones are there fresh too. */
const NOT_A_DISH = '^(mąka|masło (nie)?solone|semolina|koncentrat|skrobia|otręby|natka|szczypiorek|kolendra|imbir|papryczka|mleko kokosowe)|such[aeyi]|susz|prosz|topiony|mrożon[aey]$'
/** Eaten by the spoon or the handful, whatever shelf the catalogue puts them on. */
const SMALL = 'nasion|chia|orzech|orzesz|migdał|siemię|pest(ki|ek)|tahini|rodzynk|anchois|bekon|boczek|parmezan|oliwki'
const SMALL_GRAMS = 30

/** Common foods with the most of a nutrient in a helping: the ones with a Polish name, which is what makes them common here. */
export async function richFoods(key: ReferenceKey): Promise<{ name: string, grams: number, amount: number }[]> {
  const grams = sql<number>`case when ${foods.namePl} ~* ${SMALL} then ${SMALL_GRAMS}::float else (${JSON.stringify(HELPINGS)}::jsonb->>${foods.category})::float end`
  const amount = sql<number>`(${foods.nutrients}->>${key}::text)::float * ${grams} / 100`
  const rows = await db
    .select({ name: foods.namePl, grams, amount })
    .from(foods)
    .where(and(isNull(foods.userId), isNotNull(foods.namePl), inArray(foods.category, Object.keys(HELPINGS)), sql`${foods.nutrients}->${key}::text is not null`, sql`${foods.namePl} !~* ${NOT_A_DISH}`))
    .orderBy(desc(amount))
    .limit(IDEAS_SHOWN)
  return rows.flatMap((row) => (row.name ? [{ name: row.name, grams: row.grams, amount: round(row.amount) }] : []))
}

const round = (value: number) => (value >= 100 ? Math.round(value) : Math.round(value * 100) / 100)

/** The person as the reference values know them, on a day of theirs with this much energy. */
export async function personOn(userId: string, date: LocalDate, kcal: number): Promise<ReferencePerson> {
  const profile = await getProfile(userId)
  return { sex: profile?.sex ?? null, ageYears: profile?.birthDate ? ageOn(profile.birthDate, date) : null, kcal }
}

/** The same with as much energy as they aim for, or as an average adult has a day: for what nobody has eaten yet. */
export const personAiming = async (userId: string, date: LocalDate): Promise<ReferencePerson> => personOn(userId, date, (await getTargets(userId, date))?.kcal ?? USUAL_KCAL)

/**
 * What a day brought on average over the last `days` days up to `to`, counted over the days with
 * a diary. Numbers typed in by hand and products from a label carry no vitamins; how much of the
 * energy that leaves unknown is said next to the result.
 */
export async function getNutrientReport(userId: string, to: LocalDate, days: number): Promise<NutrientReport> {
  const from = addDays(to, 1 - days)
  const entries = await db
    .select({ date: diaryEntries.localDate, name: diaryEntries.name, kcal: diaryEntries.kcal, nutrients: diaryEntries.nutrients })
    .from(diaryEntries)
    .where(and(eq(diaryEntries.userId, userId), isNull(diaryEntries.deletedAt), gte(diaryEntries.localDate, from), lte(diaryEntries.localDate, to)))
  const logged = new Set(entries.map((entry) => entry.date)).size
  if (logged === 0) return { from, to, days: 0, coverage: 0, nutrients: [] }

  const energy = entries.reduce((sum, entry) => sum + entry.kcal, 0)
  const known = entries.filter((entry) => Object.keys(entry.nutrients).length > 0)
  const person = await personOn(userId, to, energy / logged)

  const nutrients = await Promise.all(
    REFERENCE_KEYS.map(async (key) => {
      const perFood = new Map<string, number>()
      for (const entry of known) perFood.set(entry.name, (perFood.get(entry.name) ?? 0) + (entry.nutrients[key] ?? 0))
      const average = [...perFood.values()].reduce((sum, value) => sum + value, 0) / logged
      const reference = referenceFor(key, person)
      return {
        key,
        average: round(average),
        reference,
        from: [...perFood].filter(([, total]) => total > 0).sort(([, a], [, b]) => b - a).slice(0, FOODS_SHOWN).map(([name, total]) => ({ name, amount: round(total / logged) })),
        richIn: average < LOW_SHARE * reference ? await richFoods(key) : []
      }
    })
  )
  return { from, to, days: logged, coverage: energy > 0 ? Math.round((known.reduce((sum, entry) => sum + entry.kcal, 0) / energy) * 100) / 100 : 0, nutrients }
}
