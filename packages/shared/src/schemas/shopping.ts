/** The shopping lists: the main one, which everybody has, and those with a name. */
import { z } from 'zod'
import { FOOD_CATEGORIES } from '../domain/nutrition'
import { IdSchema, InstantSchema, orNull } from './common'
import { KitchenMeasureSchema } from './nutrition'

const itemFields = {
  /** The food it stands for, so that amounts of one food add up; null for something typed in by hand. */
  foodId: IdSchema.nullable(),
  category: z.enum(FOOD_CATEGORIES).nullable(),
  grams: z.number().min(0.1).max(1_000_000).nullable(),
  measure: orNull(KitchenMeasureSchema),
  /** In the basket. */
  done: z.boolean()
}

export const ShoppingItemInputSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    ...itemFields,
    /** The list it is on, null for the main one. Left out, it stays where it is: an app from before there were many must not move it. */
    listId: IdSchema.nullable().optional()
  })
  .meta({ id: 'ShoppingItemInput' })
export type ShoppingItemInput = z.infer<typeof ShoppingItemInputSchema>

export const ShoppingItemSchema = z.object({ id: IdSchema, listId: IdSchema.nullable(), name: z.string(), ...itemFields, createdAt: InstantSchema, updatedAt: InstantSchema }).meta({ id: 'ShoppingItem' })
export type ShoppingItem = z.infer<typeof ShoppingItemSchema>

/** The main list by itself, as an app from before there were many knows it. */
export const ShoppingListSchema = z.object({ items: z.array(ShoppingItemSchema) }).meta({ id: 'ShoppingList' })

export const NamedListInputSchema = z.object({ name: z.string().trim().min(1).max(60) }).meta({ id: 'NamedListInput' })
export type NamedListInput = z.infer<typeof NamedListInputSchema>

/** A list the person named. The main one has no row: it is there always, without a name of its own. */
export const NamedListSchema = z.object({ id: IdSchema, name: z.string(), createdAt: InstantSchema, updatedAt: InstantSchema }).meta({ id: 'NamedList' })
export type NamedList = z.infer<typeof NamedListSchema>

export const ShoppingSchema = z.object({ lists: z.array(NamedListSchema), items: z.array(ShoppingItemSchema) }).meta({ id: 'Shopping' })
export type Shopping = z.infer<typeof ShoppingSchema>
