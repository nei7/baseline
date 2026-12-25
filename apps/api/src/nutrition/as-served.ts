/**
 * What 100 g of a dish or of a cup of tea has, where the shop says it is of the packet: the makers of soups, sauces,
 * noodles, stock, puddings, tea and milk for babies print the values of what comes out of it, and the shops copy
 * them without that word. All of a dry thing is something, so what is mostly water by its values and dry by its list,
 * or by what it is called, has the values of the dish. On 2026-12-25 this found 295 of the 302 such tables that had been
 * found by hand among 5690 of Delio, and two more; of 1174 tables of Lisek it found 16, all of them such.
 */
import type { Macros, OfferUnit } from '@baseline/shared'

interface Packet {
  name: string
  /** How much is in it. */
  amount: number | null
  unit: OfferUnit | null
  ingredients: string | null
}

/** With less than this in 100 g besides water a thing is not dry: from 50 g for powders that fizz or sour, 12 to 31 g for what is cooked of them. */
const LEAST_DRY_G = 40

/** The first and so the greatest thing in it is dry. */
const DRY = /^\P{L}*(?:bio |ekologiczn\p{L}* )?(?:cukier|glukoza|laktoza|maltodekstryna|syrop glukozowy|skrobi\p{L}*|mąka|semolina|makaron|(?:smażone )?kluski|nudle|ryż|kasza|bułka tarta|sól|chlorek potasu|żelatyna|tłuszcz palmowy|(?:\p{L}+ ){1,3}w proszku)(?!\p{L})/iu
const WATER = /(?<!\p{L})wod[aąyę](?!\p{L})/iu

/** Sold dry in a sachet or a cup, though vegetables may stand first on its list, or the water of its noodles further on. */
const SACHET = /(?<!\p{L})(?:zup[ak]\p{L}*|danie|gorący kubek|puree ziemniaczan\p{L}*|budy[nń]|kisiel)(?!\p{L})/iu
const NOODLES = /^\P{L}*(?:smażone )?(?:kluski|nudle|makaron)(?!\p{L})/iu
const LARGEST_SACHET_G = 100

/** Cubes and little pots of stock have water in them now and then. A soup that is ready comes in more than this. */
const STOCK = /(?<!\p{L})(?:bulion|rosół|roso[łl]ow)/iu
const LARGEST_STOCK_G = 200
const LEAST_STOCK_G = 10

const BABY_MILK = /(?<!\p{L})(?:bebilon|bebiko|enfamil|kabrita|capricare|nan|combiotik|mleko (?:modyfikowane|następne|początkowe|w proszku))(?!\p{L})/iu
const LEAST_BABY_MILK_G = 300

const BREW = /(?<!\p{L})(?:herbat\p{L}*|herbacian\p{L}*|kaw[ay]|yerba|napar|cappuccino|latte|matcha|zielnik|rooibos|melisa|rumianek|grzaniec)(?!\p{L})/iu
/** Yoghurt with coffee, or a purée with tea. */
const WET_FIRST = /^\P{L}*(?:\p{L}+ )?(?:mleko|jogurt|śmietank?a|maślanka|przecier|puree|sok)(?! w proszku)(?!\p{L})/iu

export function isAsServed({ name, amount, unit, ingredients }: Packet, { proteinG, fatG, carbsG, fiberG, saltG }: Pick<Macros, 'proteinG' | 'fatG' | 'carbsG'> & Partial<Pick<Macros, 'fiberG' | 'saltG'>>): boolean {
  const solid = proteinG + fatG + carbsG + (fiberG ?? 0) + (saltG ?? 0)
  // What is sold by the litre is as wet as it says.
  if (unit === 'ml' || solid >= LEAST_DRY_G) return false
  const list = ingredients ?? ''
  const isSmall = amount !== null && unit === 'g' && amount <= LARGEST_SACHET_G
  if (isSmall && (SACHET.test(name) || NOODLES.test(list))) return true
  if (STOCK.test(name) && solid < LEAST_STOCK_G) return amount !== null && amount <= LARGEST_STOCK_G
  if (BABY_MILK.test(name)) return amount !== null && amount >= LEAST_BABY_MILK_G
  return !WATER.test(list) && (DRY.test(list) || (BREW.test(name) && !WET_FIRST.test(list)))
}
