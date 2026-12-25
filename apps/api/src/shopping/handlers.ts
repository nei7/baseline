import { NamedListSchema, ShoppingItemSchema, ShoppingListSchema, ShoppingSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import type { deleteShoppingItemRoute, deleteShoppingListRoute, getShoppingRoute, listShoppingRoute, putShoppingItemRoute, putShoppingListRoute } from './contract'
import { getShopping, listShopping, removeShoppingItem, removeShoppingList, saveShoppingItem, saveShoppingList } from './service'

export const getShoppingHandler: RouteHandler<typeof getShoppingRoute, AppEnv> = async (c) => ok(c, ShoppingSchema, await getShopping(c.get('user').id))

export const putShoppingListHandler: RouteHandler<typeof putShoppingListRoute, AppEnv> = async (c) =>
  ok(c, NamedListSchema, await saveShoppingList(c.get('user').id, c.req.valid('param').id, c.req.valid('json')))

export const deleteShoppingListHandler: RouteHandler<typeof deleteShoppingListRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeShoppingList(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}

export const listShoppingHandler: RouteHandler<typeof listShoppingRoute, AppEnv> = async (c) => ok(c, ShoppingListSchema, { items: await listShopping(c.get('user').id) })

export const putShoppingItemHandler: RouteHandler<typeof putShoppingItemRoute, AppEnv> = async (c) =>
  ok(c, ShoppingItemSchema, await saveShoppingItem(c.get('user').id, c.req.valid('param').id, c.req.valid('json')))

export const deleteShoppingItemHandler: RouteHandler<typeof deleteShoppingItemRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeShoppingItem(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}
