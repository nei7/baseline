/**
 * Products of the shops about which it is known what 100 g of them has: they stand in `foods` next
 * to the catalogue, so that everybody on this server can find them, eat them and cook with them.
 * They are made of `shop_products` (products/store.ts); what is known of a product, and from where, says
 * products/known.ts. An estimate from products alike is no food: a diary counted with it would look surer than it is.
 *
 * One thing that several chains sell is one food: it goes by its barcode (products/things.ts). Biedronka, Lidl and Dino were here
 * first, and people have eaten what they sell under the numbers of those chains, so those stay.
 */
import { sql } from 'drizzle-orm'
import { catalogId } from '../db/catalog-id'
import { type Tx, db } from '../db/client'
import { SHOP_SITES, type ShopProduct, plainChain } from '../products/facts'
import type { KnownProduct } from '../products/known'

/** In `foods`: which product of which chain it is, says shop_products.food_id. */
export const SHOP_SOURCE = 'shop'

/** The food of a product by its number in the chain. */
export const shopFoodId = ({ chain, id }: Pick<ShopProduct, 'chain' | 'id'>): string => catalogId(`${plainChain(chain)}:${id}`)

/**
 * @param thing which thing it is, in any chain. By a name alone a food would become another one as soon as a word of it changed.
 * @param same the food that the same thing is in one of the first three chains.
 */
export function foodOf(product: Pick<ShopProduct, 'chain' | 'id'>, thing: string | null, same: string | null): string {
  if ((SHOP_SITES as readonly string[]).includes(product.chain) || thing === null) return shopFoodId(product)
  return same ?? (/^\d+$/.test(thing) ? catalogId(`ean:${thing.padStart(13, '0')}`) : shopFoodId(product))
}

/** Not food for small children either, which the catalogue leaves out as well. */
export const isShopFood = ({ forChildren, per100From }: Pick<KnownProduct, 'forChildren' | 'per100From'>): boolean => !forChildren && per100From !== null && per100From !== 'alike'

const VALUES = ['kcal', 'proteinG', 'fatG', 'carbsG', 'fiberG', 'sugarsG', 'satFatG', 'saltG'] as const
const column = (name: string) => name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)
const COLUMNS = ['name', 'brand', 'category', ...VALUES.map(column), 'deleted_at']
const listed = (from: string) => sql.raw(COLUMNS.map((name) => `${from}.${name}`).join(', '))

/**
 * Writes them to `foods`, of several products that are one food the one whose values are the surest. Nothing is ever
 * deleted: somebody may have eaten it. But what no product is any more, for its values cannot be, or it is
 * food for small children, or a shop lists it now under a number of its own, is found no more, unless somebody has eaten
 * it: then it is still among what they had last. What a shop has only stopped listing stays.
 */
export async function seedShopFoods(tx: Tx = db): Promise<void> {
  await tx.execute(sql`
    with best as (
      select distinct on (food_id) food_id as id, name, brand, category, known -> 'per100' as has
      from shop_products
      where food_id is not null and gone_on is null
      order by food_id, array_position(array['label', 'maker', 'elsewhere', 'barcode', 'same', 'table'], known ->> 'per100From'), shop_products.id
    )
    insert into foods (id, source, name, brand, category, ${sql.raw(VALUES.map(column).join(', '))})
    select id, ${SHOP_SOURCE}, name, brand, category, ${sql.raw(VALUES.map((key) => `(has ->> '${key}')::float8`).join(', '))} from best
    on conflict (id) do update set ${sql.raw(COLUMNS.map((name) => `${name} = excluded.${name}`).join(', '))}
    where (${listed('foods')}) is distinct from (${listed('excluded')})`)
  await tx.execute(sql`
    update foods set deleted_at = now()
    where source = ${SHOP_SOURCE} and deleted_at is null
      and not exists (select 1 from shop_products where shop_products.food_id = foods.id)
      and not exists (select 1 from food_usage where food_usage.food_id = foods.id)`)
}
