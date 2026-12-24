/** Offers a person noted down. Which of them fit the shopping list is worked out by the app, also in a shop without a signal. */
import { type EndedOffers, type LocalDate, type NutrientsInside, type Offer, type OfferInput, type OfferProduct, type OffersInput, addDays, kindOf, normaliseText } from '@baseline/shared'
import { type SQL, and, asc, desc, eq, getTableColumns, gte, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { db } from '../db/client'
import { foods, offerPictures, offers } from '../db/schema'
import { ApiError } from '../http/errors'
import { readRecipes } from '../nutrition/alike'
import { toldTo } from '../nutrition/inside'
import { personAiming } from '../nutrition/nutrients'
import { canHave } from '../nutrition/plain-food'
import { ingredientsOf, productOf } from '../nutrition/product-catalog'
import { type FoodRow, factsOfFood, factsOfRow, heldByOffer, knownByName, workOutByName } from './products'
import { isOfSeveral } from '../products/maker-match'

type Row = typeof offers.$inferSelect

/** The person's own product or one of the catalogue first, then the copy of Open Food Facts: a product that left the copy is no longer shown. */
function productOfOffer({ name, category, productBarcode, productFoodId, productBy, unit }: Row, food: FoodRow | null): OfferProduct | null {
  if (productBy === null) return null
  const row = productBarcode === null ? undefined : productOf(productBarcode)
  const facts = productFoodId !== null && food ? factsOfFood(food, unit) : row && factsOfRow(row, null, unit)
  // A form nobody has filled in tells nothing. One that a person has seen and chosen is their word.
  if (facts && !food && productBy !== 'person' && !canHave(facts.per100, { name, category })) return null
  // An offer of several kinds is not made of what one of them is, unless a person has said that it is this one.
  const ofOne = productBy === 'person' || !isOfSeveral(name)
  return facts ? { ...facts, by: productBy, ingredients: facts.barcode && ofOne ? ingredientsOf(facts.barcode) : null } : null
}

const toOffer = (row: Row, hasPicture: boolean, food: FoodRow | null): Offer => {
  const { userId: _, deletedAt: __, updatedAt: ___, productBarcode: ____, productFoodId: _____, productBy: ______, productTriedAt: _______, createdAt, ...offer } = row
  const matched = productOfOffer(row, food)
  return { ...offer, hasPicture, matched, known: matched ? null : knownByName(row), createdAt: createdAt.toISOString() }
}

const own = (userId: string) => and(eq(offers.userId, userId), isNull(offers.deletedAt))

async function select(where: SQL | undefined): Promise<Offer[]> {
  const rows = await db
    .select({ offer: getTableColumns(offers), hasPicture: sql<boolean>`${isNotNull(offerPictures.offerId)}`, food: getTableColumns(foods) })
    .from(offers)
    .leftJoin(offerPictures, eq(offerPictures.offerId, offers.id))
    // One the catalogue has taken back, because of its values or because it is for babies, says nothing here either.
    .leftJoin(foods, and(eq(foods.id, offers.productFoodId), or(isNotNull(foods.userId), isNull(foods.deletedAt))))
    .where(where)
    .orderBy(asc(offers.chain), asc(offers.validTo), asc(offers.createdAt), asc(offers.id))
  await workOutByName(rows.flatMap(({ offer }) => (offer.productBy === null ? [offer] : [])))
  return rows.map(({ offer, hasPicture, food }) => toOffer(offer, hasPicture, food))
}

/** Those that still hold on the given day, and those that begin later. */
export const listOffers = (userId: string, date: LocalDate): Promise<Offer[]> => select(and(own(userId), gte(offers.validTo, date)))

/** How long a thing stays among the products after its last offer: as long as a product of Dino its site does not name any more. */
export const SEEN_DAYS = 90

/**
 * Food, as far as anybody can tell. Leaflets were once read with everything on their pages, and
 * what is not food got no category. Baby food from the site of Dino has none either, but it is
 * known by the page of its product; and what a person typed in or has checked has no address.
 */
const isFood = or(isNotNull(offers.category), isNotNull(offers.productUrl), isNull(offers.leafletUrl))

/**
 * Things that were on offer and are not now, as the products page tells them apart (`kindOf`):
 * the last offer of each, and the newest one with a picture when the last has none. A thing whose
 * last offer the person removed is left out: they removed the thing. One on offer now, or soon, is
 * in `listOffers`; of it comes only an earlier offer with a picture, when the current one has none.
 * What is not food goes with its offer: the page is of things to eat. Older offers of what is left
 * are only named: each stood at an address of its own while it was the last one.
 */
export async function endedOffers(userId: string, date: LocalDate): Promise<EndedOffers> {
  const rows = await db
    .select({
      id: offers.id,
      chain: offers.chain,
      name: offers.name,
      amount: offers.amount,
      unit: offers.unit,
      validTo: offers.validTo,
      removed: sql<boolean>`${isNotNull(offers.deletedAt)}`,
      hasPicture: sql<boolean>`${isNotNull(offerPictures.offerId)}`
    })
    .from(offers)
    .leftJoin(offerPictures, eq(offerPictures.offerId, offers.id))
    // A removed one counts whatever it is: it says that the person removed the thing.
    .where(and(eq(offers.userId, userId), gte(offers.validTo, addDays(date, -SEEN_DAYS)), or(gte(offers.validTo, date), isNotNull(offers.deletedAt), isFood)))
    .orderBy(desc(offers.validTo), desc(offers.createdAt), desc(offers.id))
  const kinds = new Map<string, typeof rows>()
  for (const row of rows) {
    const kind = kindOf(row)
    const known = kinds.get(kind)
    if (known) known.push(row)
    else kinds.set(kind, [row])
  }
  const chosen: string[] = []
  const earlier: EndedOffers['earlier'] = []
  for (const [last, ...before] of kinds.values()) {
    if (last!.removed) continue
    const ids = before.flatMap(({ id, removed, validTo }) => (removed || validTo >= date ? [] : [id]))
    if (ids.length > 0) earlier.push({ last: last!.id, ids })
    if (last!.validTo < date) chosen.push(last!.id)
    const pictured = last!.hasPicture ? undefined : before.find(({ removed, hasPicture }) => !removed && hasPicture)
    if (pictured && pictured.validTo < date) chosen.push(pictured.id)
  }
  return { items: chosen.length === 0 ? [] : await select(and(own(userId), inArray(offers.id, chosen))), earlier }
}

export async function offerById(userId: string, id: string): Promise<Offer> {
  const [offer] = await select(and(own(userId), eq(offers.id, id)))
  if (!offer) throw new ApiError(404, 'not_found', 'No offer with this id.')
  return offer
}

/** The vitamins and minerals in 100 g of what an offer is about, next to what is enough for this person for a day. */
export async function nutrientsOfOffer(userId: string, id: string, date: LocalDate): Promise<NutrientsInside | null> {
  const offer = await offerById(userId, id)
  await readRecipes()
  const held = await heldByOffer(userId, offer)
  return held && toldTo(await personAiming(userId, date), held, 100)
}

/** What an offer looks like in its leaflet, as a WebP. */
export async function pictureOf(userId: string, id: string): Promise<Buffer> {
  const [row] = await db
    .select({ webp: offerPictures.webp })
    .from(offerPictures)
    .innerJoin(offers, eq(offers.id, offerPictures.offerId))
    .where(and(own(userId), eq(offers.id, id)))
  if (!row) throw new ApiError(404, 'not_found', 'This offer has no picture.')
  return row.webp
}

const incoming = (column: string) => sql.raw(`excluded.${column}`)

const isAlike = (a: string, b: string) => normaliseText(a) === normaliseText(b)

/** Creates offers or replaces them, all or none; the same request sent twice leaves the same offers. */
export async function saveOffers(userId: string, { items }: OffersInput): Promise<Offer[]> {
  await db.transaction(async (tx) => {
    const ids = items.map(({ id }) => id)
    const before = await tx.select({ id: offers.id, name: offers.name, product: offers.product, productUrl: offers.productUrl }).from(offers).where(and(own(userId), inArray(offers.id, ids))).for('update')
    /** One put right stays with the product whose page it is from. With another name, and in other plain words, it is another thing. */
    const pageOf = (id: string, { name, product }: OfferInput) => before.find((known) => known.id === id && (isAlike(known.name, name) || isAlike(known.product, product)))?.productUrl ?? null
    const rows = await tx
      .insert(offers)
      // Saved by a person is checked by a person, also when the server read it first.
      .values(items.map(({ id, offer }) => ({ id, userId, ...offer, leafletUrl: null, productUrl: pageOf(id, offer) })))
      .onConflictDoUpdate({
        target: offers.id,
        set: {
          chain: incoming('chain'),
          name: incoming('name'),
          product: incoming('product'),
          category: incoming('category'),
          amount: incoming('amount'),
          unit: incoming('unit'),
          priceGr: incoming('price_gr'),
          regularPriceGr: incoming('regular_price_gr'),
          condition: incoming('condition'),
          validFrom: incoming('valid_from'),
          validTo: incoming('valid_to'),
          leafletUrl: incoming('leaflet_url'),
          productUrl: incoming('product_url')
        },
        setWhere: own(userId)
      })
      .returning()
    if (rows.length < ids.length) {
      const saved = new Set(rows.map((row) => row.id))
      const left = await tx.select({ userId: offers.userId }).from(offers).where(inArray(offers.id, ids.filter((id) => !saved.has(id))))
      if (left.some((row) => row.userId !== userId)) throw new ApiError(404, 'not_found', 'No offer with this id.')
      throw new ApiError(409, 'conflict', 'This offer was removed.')
    }
  })
  return select(and(own(userId), inArray(offers.id, items.map(({ id }) => id)))).then((saved) => {
    const byId = new Map(saved.map((offer) => [offer.id, offer]))
    return items.map(({ id }) => byId.get(id)!)
  })
}

export async function removeOffer(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db
    .update(offers)
    .set({ deletedAt: now })
    .where(and(eq(offers.id, id), own(userId)))
}
