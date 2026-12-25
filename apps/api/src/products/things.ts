/**
 * Which products of several chains are one thing: the same milk stands on the shelves of eleven. The list has it once
 * then, and what one shop says of it holds in all of them.
 *
 * The barcode tells. Half of the products have none, as those of Auchan and Spar: there just the same words, with a brand
 * among them, and the same size do, where they are the name of one product only. Every word counts (wordsKey). Without a
 * brand two chains may have a pie each under one name, made by two makers; only fruit and vegetables are the same whoever
 * sells them. Tried on 2026-12-25 on 162,000 products of 24 chains: 21,000 without a barcode were found that way, and
 * all 45 looked at were right.
 */
import { sql } from 'drizzle-orm'
import { db } from '../db/client'
import { shopProducts } from '../db/schema'

/** Before the words of a thing nobody has a barcode of: of a brand, and of what grows. */
const [NAMED, GROWN] = ['=', '~'] as const

/** What a shop says of its carrots is about those: what is in every carrot the table knows (known.ts). */
export const saysTheSameElsewhere = (thing: string): boolean => !thing.startsWith(GROWN)

/** Works out anew what each product is, in all the chains at once: a second or two. */
export async function findThings(): Promise<void> {
  await db.execute(sql`
    with told as (
      select id, words_key, amount, unit, loose, brand, aisle, twin_of, concat(chain, ' ', shop) as place,
        case when barcode !~ '^2([0-9]{7}|[0-9]{12})$' then barcode end as barcode
      from ${shopProducts} where gone_on is null
    ), named as (
      select words_key, amount, unit, loose, min(barcode) as barcode, bool_or(brand is not null) as branded
      from told where twin_of is null and amount is not null
      group by words_key, amount, unit, loose
      having count(*) > 1 and count(*) = count(distinct place) and count(distinct barcode) <= 1
        and (bool_or(brand is not null) or (count(barcode) = 0 and bool_and(aisle = 'produce')))
    ), things as (
      select id, coalesce(told.barcode, named.barcode, case when branded then ${NAMED} when not branded then ${GROWN} end || concat_ws(' ', words_key, '|', amount, unit, case when loose then 'loose' end)) as thing
      from told left join named using (words_key, amount, unit, loose)
    )
    update ${shopProducts} set thing = things.thing from things where shop_products.id = things.id and shop_products.thing is distinct from things.thing`)
}
