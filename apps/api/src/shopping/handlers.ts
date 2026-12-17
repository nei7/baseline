import { ShoppingItemSchema, ShoppingListSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import type { deleteShoppingItemRoute, listShoppingRoute, putShoppingItemRoute } from './contract'
import { listShopping, removeShoppingItem, saveShoppingItem } from './service'

export const listShoppingHandler: RouteHandler<typeof listShoppingRoute, AppEnv> = async (c) => ok(c, ShoppingListSchema, { items: await listShopping(c.get('user').id) })

export const putShoppingItemHandler: RouteHandler<typeof putShoppingItemRoute, AppEnv> = async (c) =>
  ok(c, ShoppingItemSchema, await saveShoppingItem(c.get('user').id, c.req.valid('param').id, c.req.valid('json')))

export const deleteShoppingItemHandler: RouteHandler<typeof deleteShoppingItemRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeShoppingItem(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}
