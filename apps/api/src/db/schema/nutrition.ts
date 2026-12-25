/** Foods (the shared catalogue and each person's own), the meal diary and daily targets. */
import { boolean, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import type { FoodCategory, MealPlanDayInput, MealSlot, Measure, RecipeStep, TargetMethod } from '@baseline/shared'
import { users } from './auth'
import { pictures } from './pictures'

const owner = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()

/**
 * Foods, with what 100 g of each contains.
 *
 * Like `exercises`, a row without `user_id` belongs to the shared catalogue: everybody reads it,
 * and it is written only from data/food-catalog.json when the server starts. A row with it is
 * that person's own product.
 */
export const foods = pgTable(
  'foods',
  {
    /** Catalogue: derived from the source and its key. Own: chosen by the client. */
    id: uuid().primaryKey(),
    userId: uuid().references(() => users.id, { onDelete: 'cascade' }),
    /** usda_foundation, usda_sr, shop (nutrition/shop-foods.ts), custom or recipe. */
    source: text().notNull(),
    sourceId: text(),
    /** English for catalogue rows, the person's own words for theirs. */
    name: text().notNull(),
    namePl: text(),
    brand: text(),
    category: text(),
    kcal: doublePrecision().notNull(),
    proteinG: doublePrecision().notNull(),
    fatG: doublePrecision().notNull(),
    carbsG: doublePrecision().notNull(),
    fiberG: doublePrecision(),
    sugarsG: doublePrecision(),
    satFatG: doublePrecision(),
    saltG: doublePrecision(),
    /** Vitamins and minerals per 100 g, by nutrient key. */
    nutrients: jsonb().$type<Record<string, number>>().notNull().default({}),
    servingLabel: text(),
    servingG: doublePrecision(),
    /** Of a person's own product: 8 or 13 digits. Two products may share one, the newer is offered. */
    barcode: text(),
    /**
     * What the search looks at: the names and the brand, lower case and without diacritics, kept
     * by the database itself so it can never disagree with the names.
     */
    searchText: text()
      .notNull()
      .generatedAlwaysAs(sql`f_unaccent(lower(coalesce(name_pl, '') || ' ' || name || ' ' || coalesce(brand, '')))`),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    unique('foods_source_source_id_unique').on(table.source, table.sourceId),
    index().on(table.userId),
    index().on(table.userId, table.barcode),
    index('foods_search_text_index').using('gin', sql`${table.searchText} gin_trgm_ops`)
  ]
)

/**
 * How a dish is made. Its values are kept in `foods` under the same id, so it is searched and
 * logged like any food. A row without `user_id` is a ready-made recipe, written only from
 * data/recipe-catalog.json when the server starts.
 */
export const recipes = pgTable(
  'recipes',
  {
    id: uuid()
      .primaryKey()
      .references(() => foods.id, { onDelete: 'cascade' }),
    userId: uuid().references(() => users.id, { onDelete: 'cascade' }),
    /** With the names as they were: an ingredient may be gone later. Rows from before measures have none. */
    ingredients: jsonb().$type<{ foodId: string, name: string, grams: number, measure?: Measure | null }[]>().notNull(),
    /** Each may name a photograph of the person, by its id. */
    steps: jsonb().$type<RecipeStep[]>().notNull().default([]),
    /** The person's photograph of the finished dish. */
    pictureId: uuid().references(() => pictures.id, { onDelete: 'set null' }),
    minutes: integer(),
    /** What a ready-made recipe is chosen by; unused for a person's own. */
    meals: jsonb().$type<MealSlot[]>().notNull().default([]),
    meatless: boolean().notNull().default(false),
    cookedG: doublePrecision(),
    servings: integer().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId)]
)

/** Days of eating under a name, without dates. One document, sent whole by a device; its values and its score are worked out when it is read. */
export const mealPlans = pgTable(
  'meal_plans',
  {
    id: uuid().primaryKey(),
    userId: owner(),
    name: text().notNull(),
    days: jsonb().$type<MealPlanDayInput[]>().notNull(),
    /** The highest revision received from a device; older ones are ignored. */
    rev: integer().notNull(),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId)]
)

/** The shopping lists a person named. The main one has no row: things on it have no `list_id`. */
export const shoppingLists = pgTable(
  'shopping_lists',
  {
    id: uuid().primaryKey(),
    userId: owner(),
    name: text().notNull(),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId)]
)

/** What to buy. Amounts are whole, never differences, so a change that arrives twice changes nothing more. */
export const shoppingItems = pgTable(
  'shopping_items',
  {
    id: uuid().primaryKey(),
    userId: owner(),
    /** Empty for the main list. */
    listId: uuid().references(() => shoppingLists.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    foodId: uuid().references(() => foods.id, { onDelete: 'set null' }),
    category: text().$type<FoodCategory>(),
    grams: doublePrecision(),
    measure: jsonb().$type<Measure>(),
    done: boolean().notNull().default(false),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId)]
)

/** What a person took of a food last time, and how often: the amount to offer, and what to list first. */
export const foodUsage = pgTable(
  'food_usage',
  {
    userId: owner(),
    foodId: uuid()
      .notNull()
      .references(() => foods.id, { onDelete: 'cascade' }),
    lastGrams: doublePrecision().notNull(),
    lastUsedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    useCount: integer().notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [primaryKey({ columns: [table.userId, table.foodId] })]
)

/**
 * One row per thing eaten. The numbers are for the amount eaten and are fixed when the entry is
 * made, so changing or removing a food never rewrites the days already logged.
 */
export const diaryEntries = pgTable(
  'diary_entries',
  {
    id: uuid().primaryKey(),
    userId: owner(),
    localDate: date({ mode: 'string' }).notNull(),
    /** breakfast, lunch, dinner or snack. */
    meal: text().notNull(),
    /** food or quick. */
    kind: text().notNull(),
    foodId: uuid().references(() => foods.id, { onDelete: 'set null' }),
    name: text().notNull(),
    grams: doublePrecision(),
    kcal: doublePrecision().notNull(),
    proteinG: doublePrecision().notNull(),
    fatG: doublePrecision().notNull(),
    carbsG: doublePrecision().notNull(),
    fiberG: doublePrecision(),
    sugarsG: doublePrecision(),
    satFatG: doublePrecision(),
    saltG: doublePrecision(),
    nutrients: jsonb().$type<Record<string, number>>().notNull().default({}),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId, table.localDate)]
)

/** Daily targets, each with the day it came into force, so a past day is read against its own. */
export const nutritionTargets = pgTable(
  'nutrition_targets',
  {
    userId: owner(),
    effectiveFrom: date({ mode: 'string' }).notNull(),
    kcal: integer().notNull(),
    proteinG: integer().notNull(),
    fatG: integer().notNull(),
    carbsG: integer().notNull(),
    fiberG: integer().notNull(),
    method: jsonb().$type<TargetMethod>(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [primaryKey({ columns: [table.userId, table.effectiveFrom] })]
)

