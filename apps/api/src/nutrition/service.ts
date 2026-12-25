/** Foods, the meal diary and daily targets. */
import {
  type DiaryEntry,
  type DiaryEntryInput,
  type Food,
  type FoodCategory,
  type FoodInput,
  type LocalDate,
  type Macros,
  type MealSlot,
  type NutritionDay,
  type NutritionTargets,
  type NutritionTargetsInput,
  addDays,
  dateRange,
  nutrientsOf,
  portionOf,
  sumMacros
} from '@baseline/shared'
import { and, asc, desc, eq, gte, isNotNull, isNull, lte, ne, not, or, sql } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { type Tx, db } from '../db/client'
import { diaryEntries, foodUsage, foods, nutritionTargets, recipes } from '../db/schema'
import { assertNotInFuture } from '../habits/service'
import { ApiError } from '../http/errors'
import { forgetPictures } from '../pictures/service'
import { recordActivity, revokeActivity } from '../progress/service'
import { settleDay, settleDays } from '../progress/settle'
import { SHOP_SOURCE } from './shop-foods'

type FoodRow = typeof foods.$inferSelect
type EntryRow = typeof diaryEntries.$inferSelect

const SEARCH_LIMIT = 30
/** Of what only shops sell an answer has this many at most: there are tens of thousands of such foods, and they would push out what the app itself knows more of. */
const MOST_OF_SHOPS = 20
/** How alike what was typed and a name have to be for a match that is not a plain "contains". */
const SIMILARITY = 0.4

// ---- foods ------------------------------------------------------------------------------------

export function toFood(row: FoodRow, lastGrams: number | null = null): Food {
  return {
    id: row.id,
    // An app installed earlier does not know the products of the shops. It only has to tell a recipe from the rest.
    source: row.source === SHOP_SOURCE ? 'custom' : (row.source as Food['source']),
    name: row.name,
    namePl: row.namePl,
    brand: row.brand,
    category: row.category as FoodCategory | null,
    kcal: row.kcal,
    proteinG: row.proteinG,
    fatG: row.fatG,
    carbsG: row.carbsG,
    fiberG: row.fiberG,
    sugarsG: row.sugarsG,
    satFatG: row.satFatG,
    saltG: row.saltG,
    nutrients: row.nutrients,
    servingLabel: row.servingLabel,
    servingG: row.servingG,
    barcode: row.barcode,
    custom: row.userId !== null,
    archived: row.deletedAt !== null,
    lastGrams
  }
}

/** What a person may use: the catalogue and their own products. */
const visibleTo = (userId: string) => or(isNull(foods.userId), eq(foods.userId, userId))
const usageOf = (userId: string) => and(eq(foodUsage.foodId, foods.id), eq(foodUsage.userId, userId))

/** The foods a person logged most recently, for a search box that is still empty. */
async function recentFoods(userId: string): Promise<Food[]> {
  const rows = await db
    .select({ food: foods, lastGrams: foodUsage.lastGrams })
    .from(foodUsage)
    .innerJoin(foods, eq(foods.id, foodUsage.foodId))
    .where(and(eq(foodUsage.userId, userId), visibleTo(userId), isNull(foods.deletedAt)))
    .orderBy(desc(foodUsage.lastUsedAt))
    .limit(SEARCH_LIMIT)
  return rows.map((row) => toFood(row.food, row.lastGrams))
}

/** The foods of the app and of the person, with whatever they have eaten before; or the rest of what shops sell. */
type Whose = 'ours' | 'shops'

interface NamedFood {
  food: Food
  /** The higher, the likelier it is meant. */
  rank: number
}

/**
 * The foods whose names have every word and, where `loosely`, those alike enough: Polish words change their endings
 * ("pierś", "piersi"), and people misspell. Those the person logged before, their own and those with a Polish name come first.
 * Both ways the index on the names is used, or this would read each of tens of thousands.
 */
async function foodsNamed(tx: Tx, userId: string, typed: string, whose: Whose, loosely: boolean): Promise<NamedFood[]> {
  const needle = sql`f_unaccent(${typed})`
  const hasWord = (word: string) => sql`${foods.searchText} like '%' || f_unaccent(${word}) || '%'`
  const hasEveryWord = and(...typed.split(' ').slice(0, 6).map(hasWord))
  const rank = sql<number>`(case when ${hasEveryWord} then 1 else 0 end)
    + (case when ${foodUsage.foodId} is not null then 0.4 else 0 end)
    + (case when ${foods.userId} is not null then 0.3 else 0 end)
    + (case when ${foods.namePl} is not null then 0.2 else 0 end)
    + word_similarity(${needle}, ${foods.searchText})`.mapWith(Number)
  const isOurs = or(ne(foods.source, SHOP_SOURCE), isNotNull(foodUsage.foodId))!
  const rows = await tx
    .select({ food: foods, lastGrams: foodUsage.lastGrams, rank })
    .from(foods)
    .leftJoin(foodUsage, usageOf(userId))
    .where(and(visibleTo(userId), isNull(foods.deletedAt), whose === 'ours' ? isOurs : not(isOurs), loosely ? or(hasEveryWord, sql`${foods.searchText} %> ${needle}`) : hasEveryWord))
    .orderBy(desc(rank), asc(sql`length(${foods.searchText})`), asc(foods.id))
    .limit(whose === 'ours' ? SEARCH_LIMIT : 3 * MOST_OF_SHOPS)
  return rows.map((row) => ({ food: toFood(row.food, row.lastGrams), rank: row.rank }))
}

/** What several chains sell under one name and brand is one line. */
function withoutCopies(found: readonly NamedFood[]): NamedFood[] {
  const seen = new Set<string>()
  return found.filter(({ food: { name, brand } }) => {
    const called = `${name}|${brand ?? ''}`.toLowerCase()
    return !seen.has(called) && seen.add(called)
  })
}

/**
 * Foods matching what was typed. What only shops sell is looked through loosely only when nothing of it has the words.
 * @param withShops whether that is wanted at all: the web app asks for the products of the shops themselves (products/service.ts).
 */
export async function searchFoods(userId: string, query: string, withShops = true): Promise<Food[]> {
  // The wildcards of LIKE are taken out: a search for "100%" is a search for "100".
  const typed = query.trim().toLowerCase().replace(/[%_\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
  if (typed.length < 2) return recentFoods(userId)
  const found = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('pg_trgm.word_similarity_threshold', ${String(SIMILARITY)}, true)`)
    const ours = await foodsNamed(tx, userId, typed, 'ours', true)
    if (!withShops) return ours
    const named = await foodsNamed(tx, userId, typed, 'shops', false)
    const theirs = named.length > 0 ? named : await foodsNamed(tx, userId, typed, 'shops', true)
    return [...ours, ...withoutCopies(theirs).slice(0, MOST_OF_SHOPS)]
  })
  return found.sort((a, b) => b.rank - a.rank).slice(0, SEARCH_LIMIT).map(({ food }) => food)
}

async function visibleFood(tx: Tx, userId: string, id: string): Promise<FoodRow | undefined> {
  const [row] = await tx
    .select()
    .from(foods)
    .where(and(eq(foods.id, id), visibleTo(userId)))
  return row
}

export async function getFood(userId: string, id: string): Promise<Food> {
  const [row] = await db
    .select({ food: foods, lastGrams: foodUsage.lastGrams })
    .from(foods)
    .leftJoin(foodUsage, usageOf(userId))
    .where(and(eq(foods.id, id), visibleTo(userId)))
  if (!row) throw new ApiError(404, 'not_found', 'No food with this id.')
  return toFood(row.food, row.lastGrams)
}

/** The person's own product with this barcode, the one saved last when there are more. */
export async function getFoodByBarcode(userId: string, barcode: string): Promise<Food | null> {
  const [row] = await db
    .select({ food: foods, lastGrams: foodUsage.lastGrams })
    .from(foods)
    .leftJoin(foodUsage, usageOf(userId))
    .where(and(eq(foods.userId, userId), eq(foods.barcode, barcode), isNull(foods.deletedAt)))
    .orderBy(desc(foods.updatedAt), desc(foods.id))
    .limit(1)
  return row ? toFood(row.food, row.lastGrams) : null
}

/** Creates one of the person's own products or changes it. Saving a removed one brings it back. */
export async function saveFood(userId: string, id: string, input: FoodInput): Promise<Food> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(foods).where(eq(foods.id, id)).for('update')
    // A catalogue food or somebody else's: nothing here is this person's to change.
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No food of yours with this id.')
    // The numbers of a dish follow from its ingredients; typed over, the two would disagree.
    if (existing?.source === 'recipe') throw new ApiError(409, 'conflict', 'This is a recipe; change its ingredients instead.')
    const fields = {
      name: input.name,
      brand: input.brand,
      kcal: input.kcal,
      proteinG: input.proteinG,
      fatG: input.fatG,
      carbsG: input.carbsG,
      fiberG: input.fiberG,
      sugarsG: input.sugarsG,
      satFatG: input.satFatG,
      saltG: input.saltG,
      servingLabel: input.servingLabel,
      servingG: input.servingG,
      // Left out: an update leaves the column alone, and a new row has none.
      barcode: input.barcode,
      deletedAt: null
    }
    const [row] = existing
      ? await tx.update(foods).set(fields).where(eq(foods.id, id)).returning()
      : await tx
          .insert(foods)
          .values({ id, userId, source: 'custom', sourceId: null, namePl: null, category: null, nutrients: {}, ...fields })
          .returning()
    if (!row) throw new ApiError(500, 'internal_error', 'The food was not saved.')
    return toFood(row)
  })
}

/** Takes one of the person's own products out of the search. Diary entries made from it keep their numbers. The photographs of a recipe go with it. */
export async function removeFood(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .update(foods)
      .set({ deletedAt: now })
      .where(and(eq(foods.id, id), eq(foods.userId, userId), isNull(foods.deletedAt)))
    const [recipe] = await tx
      .select({ steps: recipes.steps, pictureId: recipes.pictureId })
      .from(recipes)
      .where(and(eq(recipes.id, id), eq(recipes.userId, userId)))
    if (recipe) await forgetPictures(tx, userId, [recipe.pictureId, ...recipe.steps.map(({ pictureId }) => pictureId)])
  })
}

// ---- targets ----------------------------------------------------------------------------------

/** The targets in force on a day: the latest ones that started on or before it. */
export async function getTargets(userId: string, date: LocalDate, tx: Tx = db): Promise<NutritionTargets | null> {
  const [row] = await tx
    .select()
    .from(nutritionTargets)
    .where(and(eq(nutritionTargets.userId, userId), lte(nutritionTargets.effectiveFrom, date)))
    .orderBy(desc(nutritionTargets.effectiveFrom))
    .limit(1)
  if (!row) return null
  return { kcal: row.kcal, proteinG: row.proteinG, fatG: row.fatG, carbsG: row.carbsG, fiberG: row.fiberG, method: row.method, effectiveFrom: row.effectiveFrom }
}

/** Sets the targets from a day on. Days before it keep the targets they were lived under. */
export async function saveTargets(userId: string, input: NutritionTargetsInput): Promise<NutritionTargets> {
  assertNotInFuture(input.effectiveFrom)
  const values = { kcal: input.kcal, proteinG: input.proteinG, fatG: input.fatG, carbsG: input.carbsG, fiberG: input.fiberG, method: input.method }
  await db.transaction(async (tx) => {
    await tx
      .insert(nutritionTargets)
      .values({ userId, effectiveFrom: input.effectiveFrom, ...values })
      .onConflictDoUpdate({ target: [nutritionTargets.userId, nutritionTargets.effectiveFrom], set: values })
    // Two of the aims go by these targets, and so does a habit kept by the energy of a day. The days
    // already lived under the new ones are few: the week from their first.
    await settleDays(userId, dateRange(input.effectiveFrom, addDays(input.effectiveFrom, 6)), tx)
  })
  return { ...values, effectiveFrom: input.effectiveFrom }
}

// ---- the meal diary ---------------------------------------------------------------------------

const macrosOf = (row: EntryRow): Macros => ({
  kcal: row.kcal,
  proteinG: row.proteinG,
  fatG: row.fatG,
  carbsG: row.carbsG,
  fiberG: row.fiberG,
  sugarsG: row.sugarsG,
  satFatG: row.satFatG,
  saltG: row.saltG
})

const toEntry = (row: EntryRow): DiaryEntry => ({
  id: row.id,
  date: row.localDate,
  meal: row.meal as MealSlot,
  kind: row.kind as DiaryEntry['kind'],
  foodId: row.foodId,
  name: row.name,
  grams: row.grams,
  ...macrosOf(row),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString()
})

const ownEntry = (userId: string) => and(eq(diaryEntries.userId, userId), isNull(diaryEntries.deletedAt))

export async function getDay(userId: string, date: LocalDate, tx: Tx = db): Promise<NutritionDay> {
  const rows = await tx
    .select()
    .from(diaryEntries)
    .where(and(ownEntry(userId), eq(diaryEntries.localDate, date)))
    .orderBy(asc(diaryEntries.createdAt), asc(diaryEntries.id))
  return { date, entries: rows.map(toEntry), totals: sumMacros(rows.map(macrosOf)), targets: await getTargets(userId, date, tx) }
}

export interface DiaryDay {
  date: LocalDate
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
}

/** What each day with something in the diary adds up to. Days without entries are left out: nothing written down is not nothing eaten. */
export async function listDiaryDays(userId: string, from: LocalDate, to: LocalDate): Promise<DiaryDay[]> {
  const total = (column: AnyPgColumn) => sql<number>`round(sum(${column})::numeric, 1)::float`
  return db
    .select({ date: diaryEntries.localDate, kcal: total(diaryEntries.kcal), proteinG: total(diaryEntries.proteinG), fatG: total(diaryEntries.fatG), carbsG: total(diaryEntries.carbsG) })
    .from(diaryEntries)
    .where(and(ownEntry(userId), gte(diaryEntries.localDate, from), lte(diaryEntries.localDate, to)))
    .groupBy(diaryEntries.localDate)
    .orderBy(asc(diaryEntries.localDate))
}

/** The points of the diary for a day follow what is there: an entry earns them, an empty day gives them back. */
async function settleDiaryDay(userId: string, date: LocalDate, tx: Tx): Promise<number> {
  const [any] = await tx
    .select({ id: diaryEntries.id })
    .from(diaryEntries)
    .where(and(ownEntry(userId), eq(diaryEntries.localDate, date)))
    .limit(1)
  let gained = 0
  if (any) gained = (await recordActivity(userId, { type: 'food_logged', subject: date, localDate: date }, tx)).xp
  else await revokeActivity(userId, 'food_logged', date, tx)
  // What goes by the diary follows it too: the habits that count it, and the aims of protein, of
  // energy and of the days of a week with an entry.
  return gained + (await settleDay(userId, date, tx))
}

export interface SavedEntry {
  entry: DiaryEntry
  day: NutritionDay
  xpGained: number
}

/** Creates a diary entry or replaces it; the same request sent twice leaves one entry. */
export async function saveEntry(userId: string, id: string, input: DiaryEntryInput): Promise<SavedEntry> {
  assertNotInFuture(input.date)
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(diaryEntries).where(eq(diaryEntries.id, id)).for('update')
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No diary entry with this id.')
    if (existing?.deletedAt) throw new ApiError(409, 'conflict', 'This entry was deleted.')

    let values: { kind: string, foodId: string | null, name: string, grams: number | null, nutrients: Record<string, number> } & Macros
    if (input.kind === 'food') {
      const food = await visibleFood(tx, userId, input.foodId)
      if (!food) throw new ApiError(422, 'validation_error', 'The entry names a food that does not exist.', [{ path: 'foodId', message: 'Unknown food' }])
      // The numbers are worked out here, from the food as it is now, and then they stay.
      values = {
        kind: 'food',
        foodId: food.id,
        name: food.namePl ?? food.name,
        grams: input.grams,
        nutrients: nutrientsOf(food.nutrients, input.grams),
        ...portionOf(food, input.grams)
      }
      await tx
        .insert(foodUsage)
        .values({ userId, foodId: food.id, lastGrams: input.grams })
        .onConflictDoUpdate({
          target: [foodUsage.userId, foodUsage.foodId],
          // A repeat of the same request is not a second use.
          set: { lastGrams: input.grams, lastUsedAt: new Date(), useCount: existing ? sql`${foodUsage.useCount}` : sql`${foodUsage.useCount} + 1` }
        })
    } else {
      values = {
        kind: 'quick',
        foodId: null,
        name: input.name,
        grams: null,
        nutrients: {},
        kcal: input.kcal,
        proteinG: input.proteinG ?? 0,
        fatG: input.fatG ?? 0,
        carbsG: input.carbsG ?? 0,
        fiberG: null,
        sugarsG: null,
        satFatG: null,
        saltG: null
      }
    }

    const fields = { localDate: input.date, meal: input.meal, ...values }
    const [row] = existing
      ? await tx.update(diaryEntries).set(fields).where(eq(diaryEntries.id, id)).returning()
      : await tx
          .insert(diaryEntries)
          .values({ id, userId, ...fields })
          .returning()
    if (!row) throw new ApiError(500, 'internal_error', 'The entry was not saved.')

    let xpGained = await settleDiaryDay(userId, row.localDate, tx)
    // An entry moved to another day takes its points along.
    if (existing && existing.localDate !== row.localDate) xpGained += await settleDiaryDay(userId, existing.localDate, tx)
    return { entry: toEntry(row), day: await getDay(userId, row.localDate, tx), xpGained }
  })
}

export async function removeEntry(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    const [gone] = await tx
      .update(diaryEntries)
      .set({ deletedAt: now })
      .where(and(eq(diaryEntries.id, id), ownEntry(userId)))
      .returning({ localDate: diaryEntries.localDate })
    if (gone) await settleDiaryDay(userId, gone.localDate, tx)
  })
}
