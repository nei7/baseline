/**
 * What the chains ask for the things somebody wants to buy, by their names: those on a shopping list, or in a recipe.
 *
 * A name alone finds too much. Tomatoes in a tin are "Pomidory całe", a chocolate egg is a "Jajko niespodzianka", and
 * bear's garlic is a spice. So the shelf has a say as well: the one the name speaks of ("z puszki"), or the one where most
 * chains have what goes by just that name. Tried on 2026-12-25 on forty things that people buy, in twelve chains.
 */
import { type Aisle, type LocalDate, PRICED_AS_ON_THE_SHELF, type SitePrice, addDays, byStanding, calledBy, chainOfShop, kitchenName, listName, nameFinder, nameHead, nameKey, nameStems, normaliseText } from '@baseline/shared'
import { and, arrayContained, arrayContains, asc, eq, inArray, or } from 'drizzle-orm'
import { db } from '../db/client'
import { shopProducts } from '../db/schema'
import { holdsOn, isShown, priceOf } from './service'
import { isListed } from './store'

/** Who delivers asks mostly more than the shop does, so a list is not counted by their prices, but for the chains where they are the same. */
const isPriceOfShop = or(eq(shopProducts.listedBy, 'site'), inArray(shopProducts.chain, [...PRICED_AS_ON_THE_SHELF]))

/** What a name says of the shelf. A shop may leave it out: all that stands there is in tins. */
const SAYS_SHELF: [RegExp, Aisle][] = [
  [/ (?:z puszki|w puszce|ze słoika|w słoiku)(?=,|$)/iu, 'canned'],
  [/ mrożon[aey](?=,|$)/iu, 'frozen'],
  [/, such[aey]$/iu, 'dry']
]
/** Or not: "Kukurydza konserwowa". */
const SAID_ON: Partial<Record<Aisle, string>> = { canned: ' z puszki', frozen: ' mrożone' }

interface Wanted {
  /** As it was asked for. */
  asked: string
  /** Without what it says of the shelf. */
  name: string
  /** null where nobody knows. */
  aisle: Aisle | null
}

const sameSet = (words: readonly string[], others: readonly string[]): boolean => words.length === others.length && words.every((word) => others.includes(word))

/** The shelf that most of them stand on, where there is one. */
function mostOf(shelves: readonly Aisle[], isMost: (times: number) => boolean): Aisle | null {
  const times = (shelf: Aisle) => shelves.filter((one) => one === shelf).length
  return shelves.find((shelf) => isMost(times(shelf))) ?? null
}

/**
 * Where more than half of the chains have what goes by just this name: first what is sold without a brand, as what grows is.
 * Fresh tomatoes are called so in ten chains and tinned ones in six, but nobody sells corn that way, and with a brand it is tinned.
 */
async function usualShelves(names: readonly string[]): Promise<Map<string, Aisle>> {
  const { stems, nameKey: key, aisle, chain } = shopProducts
  const wanted = names.map((name) => ({ name, key: nameKey(name), words: [...calledBy(name).words] })).filter(({ words }) => words.length > 0)
  if (wanted.length === 0) return new Map()
  const rows = await db.selectDistinct({ stems, key, aisle, chain }).from(shopProducts).where(and(isShown, or(...wanted.map(({ words }) => and(arrayContains(stems, words), arrayContained(stems, words))))))
  return new Map(wanted.flatMap(({ name, key, words }) => {
    const named = rows.filter((row) => sameSet(row.stems, words))
    const usual = [named.filter((row) => row.key === key), named].map((some) => {
      const seen = [...new Map(some.map((row) => [`${row.chain} ${row.aisle}`, row.aisle])).values()]
      return mostOf(seen, (times) => times > 1 && 2 * times > seen.length)
    }).find((shelf) => shelf !== null)
    return usual ? [[name, usual]] : []
  }))
}

async function readNames(asked: readonly string[]): Promise<Wanted[]> {
  const read = asked.map((text) => {
    const said = SAYS_SHELF.find(([words]) => words.test(text))
    return { asked: text, name: kitchenName(said ? text.replace(said[0], '') : text), aisle: said?.[1] ?? null }
  })
  const usual = await usualShelves(read.flatMap(({ name, aisle }) => (aisle === null ? [name] : [])))
  return read.map((wanted) => ({ ...wanted, aisle: wanted.aisle ?? usual.get(wanted.name) ?? null }))
}

interface Offered {
  aisle: Aisle
  price: SitePrice
}

/** Where nothing goes by just the name that was asked for, it is what the chain has most of: "Oliwia" is a roll, but thirty things are olive oil. */
function onShelf(found: readonly Offered[], aisle: Aisle | null): Offered[] {
  const shelf = aisle ?? mostOf(found.map((one) => one.aisle), (times) => 3 * times > 2 * found.length)
  return found.filter((one) => shelf === null || one.aisle === shelf)
}

/** How a thing is cut, packed or kept. */
const FORMS = nameStems('plastry kostka kawałki całość torebki saszetki tacka chów ściółkowy klatkowy')
/** Garlic with chili and salmon in cream are not what somebody means who writes "czosnek" and "łosoś". */
function hasBesides(name: string, wanted: string): boolean {
  const [{ words, itself }, asked] = [calledBy(name), calledBy(wanted).words]
  return [...words].some((word) => !itself.has(word) && !asked.has(word) && !FORMS.has(word) && !word.endsWith('%'))
}

/** A shop is looked at once a week, and who delivers shows now these things and now those: what was seen within that many days of the newest is as good as new. */
const AS_NEW_DAYS = 14

/**
 * Prices read on the day or later: of each chain and each name the one that counts, by the rule the app has (byStanding).
 * They go by the name a product has on the shopping list, and are of the shop that was asked about. One whose last day is
 * over is none any more.
 */
export async function sitePricesOf(shops: readonly string[], names: readonly string[], since: LocalDate, today: LocalDate): Promise<SitePrice[]> {
  const all = await readNames(names)
  const heads = [...new Set(all.flatMap(({ name }) => nameHead(name) ?? []))]
  if (shops.length === 0 || heads.length === 0) return []
  const { id, chain, name, brand, aisle, priceGr, amount, unit, loose, glovo, listedBy, readOn, head } = shopProducts
  const rows = await db
    .select({ id, chain, name, brand, aisle, priceGr, amount, unit, loose, glovo, listedBy, readOn })
    .from(shopProducts)
    .where(and(isListed, isPriceOfShop, inArray(chain, [...new Set(shops.map(chainOfShop))]), inArray(head, heads), holdsOn(today)))
    .orderBy(asc(id))
  return [...new Set(shops)].flatMap((shop) => {
    const its = rows.flatMap((row): Offered[] => {
      const { pricedBy, pricedOn } = priceOf(row)
      if (row.chain !== chainOfShop(shop) || row.priceGr === null || pricedBy === null || pricedOn === null || pricedOn < since) return []
      return [{ aisle: row.aisle, price: { id: `site:${row.id}`, chain: shop, name: listName(row), product: null, foodId: null, priceGr: row.priceGr, amount: row.amount, unit: row.unit, loose: row.loose, source: pricedBy, seenOn: pricedOn, shopId: null, askedAs: '' } }]
    })
    const asNew = addDays(its.reduce((newest, { price }) => (price.seenOn > newest ? price.seenOn : newest), since), -AS_NEW_DAYS)
    const find = nameFinder(its, ({ price }) => price.name)
    return all.flatMap(({ asked, name, aisle }) => {
      const standing = byStanding(name)
      const ofAge = (price: SitePrice) => (price.seenOn < asNew ? price : { ...price, seenOn: today })
      const by = (a: SitePrice, b: SitePrice) => standing(ofAge(a), ofAge(b))
      const saying = aisle && SAID_ON[aisle]
      const found = [...onShelf(find(name), aisle), ...(saying ? find(name + saying) : [])]
      const [first] = found.map(({ price }) => ({ price, besides: Number(hasBesides(price.name, name)) })).sort((a, b) => a.besides - b.besides || by(a.price, b.price))
      return first ? [{ ...first.price, id: [first.price.id, shop, asked].map(normaliseText).join(':'), askedAs: asked }] : []
    })
  })
}
