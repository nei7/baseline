/**
 * Which products of several chains are one thing: the same milk stands on the shelves of eleven. The list has it once
 * then, what one shop says of it holds in all of them, and what many of them have goes before what only one has.
 *
 * The barcode tells. Half of the products have none, as those of Auchan and Spar: there just the same words, with a brand
 * among them, and the same size do, where they are the name of one product only. Every word counts (wordsKey). Without a
 * brand two chains may have a pie each under one name, made by two makers; only fruit and vegetables are the same whoever
 * sells them. Tried on 2026-12-25 on 162,000 products of 24 chains: 21,000 without a barcode were found that way, and
 * all 45 looked at were right. What a chain lists twice goes by both names: only one of the two is shown, but another
 * chain may have it under the other.
 */
import { sql } from 'drizzle-orm'
import { db } from '../db/client'
import { shopProducts } from '../db/schema'

/** Before the words of a thing nobody has a barcode of: of a brand, and of what grows. */
const [NAMED, GROWN] = ['=', '~'] as const

/** What a shop says of its carrots is about those: what is in every carrot the table knows (known.ts). */
export const saysTheSameElsewhere = (thing: string): boolean => !thing.startsWith(GROWN)

/** Works out anew what each product is, and how many chains have it, in all of them at once: a second or two. */
export async function findThings(): Promise<void> {
  await db.execute(sql`
    with told as (
      select id, chain, words_key, amount, unit, loose, brand, aisle, twin_of, coalesce(twin_of, id) as product, concat(chain, ' ', shop) as place,
        case when barcode !~ '^2([0-9]{7}|[0-9]{12})$' then barcode end as barcode
      from ${shopProducts} where gone_on is null
    ), named as (
      select words_key, amount, unit, loose, min(barcode) as barcode, bool_or(brand is not null) as branded
      from told where amount is not null
      group by words_key, amount, unit, loose
      having count(distinct product) > 1 and count(distinct (place, product)) = count(distinct place) and count(distinct barcode) <= 1
        and (bool_or(brand is not null) or (count(barcode) = 0 and bool_and(aisle = 'produce')))
    ), things as (
      select id, chain, twin_of, coalesce(told.barcode, named.barcode, case when branded then ${NAMED} when not branded then ${GROWN} end || concat_ws(' ', words_key, '|', amount, unit, case when loose then 'loose' end)) as thing
      from told left join named using (words_key, amount, unit, loose)
    ), counted as (
      select thing, count(distinct chain) as chains from things where thing is not null and twin_of is null group by thing
    )
    update ${shopProducts} set thing = things.thing, chains = coalesce(counted.chains, 1)
    from things left join counted using (thing)
    where shop_products.id = things.id and (shop_products.thing, shop_products.chains) is distinct from (things.thing, coalesce(counted.chains, 1))`)
}
