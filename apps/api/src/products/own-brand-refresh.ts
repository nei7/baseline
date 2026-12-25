/**
 * Puts the products of the own brands of a chain that only Open Food Facts knows of (own-brand-products.ts) next to
 * what the chain lists, and takes away those it lists by now. For the chains whose lists are read that is done
 * after every reading (lists.ts), and once a week for those without one, as Carrefour and Makro (weekly.ts). Nobody is
 * asked for anything here: a photograph comes when somebody first looks (photos.ts). Biedronka, Lidl and Dino have
 * all of it in refresh.ts.
 */
import type { LocalDate } from '@baseline/shared'
import { LISTED_SHOPS } from './chains'
import { SHOP_SITES, keyOf, pricesWith, sitePrices } from './facts'
import { forgetPictures } from './folder'
import { ownBrandChains, ownBrandProducts } from './own-brand-products'
import { beginLooks, chainsWithBrands, endLooks, everyOne, leaveProducts, namesIn, putProducts } from './store'

/** What the chain has is everything that stands in the database, from any of its shops. Gives how many of its products come from Open Food Facts now. */
export async function putOwnBrandsOf(chain: string, today: LocalDate): Promise<number> {
  const there = await namesIn(chain)
  const own = ownBrandProducts(chain, there.filter(({ listedBy }) => listedBy !== 'brand'))
  const keys = new Set(own.map(({ id }) => keyOf({ chain, id })))
  // One may have been listed for a while: then it is known what it has cost.
  const known = await everyOne(chain, [...keys])
  await putProducts(
    own.map((facts) => {
      const before = known.get(keyOf({ chain, id: facts.id }))?.product
      return { chain, ...facts, ...pricesWith(before ? sitePrices(before) : [], facts, today), readOn: today, picture: before?.picture ?? null }
    })
  )
  const left = there.flatMap(({ id, listedBy }) => (listedBy === 'brand' && !keys.has(keyOf({ chain, id })) ? [keyOf({ chain, id })] : []))
  await leaveProducts(left, today)
  forgetPictures(left)
  return own.length
}

const isListed = (chain: string): boolean => (SHOP_SITES as readonly string[]).includes(chain) || LISTED_SHOPS.some((shop) => shop.chain === chain)
/** Of these there is no list a program can read, so all that is here of them comes from Open Food Facts. */
export const chainsWithoutList = (): string[] => ownBrandChains().filter((chain) => !isListed(chain))

/** The day all of them were looked after stands among those of the shops (shop_looks), under this name. */
export const OWN_BRANDS = 'own brands'

/** Those of every chain without a list. null when another server is at it. */
export async function refreshOwnBrands(today: LocalDate): Promise<number | null> {
  if (!(await beginLooks([OWN_BRANDS]))) return null
  let seenThrough = false
  try {
    let products = 0
    // With those of which the file has nothing any more.
    for (const chain of new Set([...chainsWithoutList(), ...(await chainsWithBrands()).filter((chain) => !isListed(chain))])) products += await putOwnBrandsOf(chain, today)
    seenThrough = true
    return products
  } finally {
    await endLooks([OWN_BRANDS], seenThrough ? today : null)
  }
}
