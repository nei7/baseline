/** The shopping list. */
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

export const ShoppingItemInputSchema = z.object({ name: z.string().trim().min(1).max(120), ...itemFields }).meta({ id: 'ShoppingItemInput' })
export type ShoppingItemInput = z.infer<typeof ShoppingItemInputSchema>

export const ShoppingItemSchema = z.object({ id: IdSchema, name: z.string(), ...itemFields, createdAt: InstantSchema, updatedAt: InstantSchema }).meta({ id: 'ShoppingItem' })
export type ShoppingItem = z.infer<typeof ShoppingItemSchema>

export const ShoppingListSchema = z.object({ items: z.array(ShoppingItemSchema) }).meta({ id: 'ShoppingList' })
