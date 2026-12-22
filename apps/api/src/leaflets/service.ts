/**
 * Leaflets loaded by themselves: every few days the server looks for new leaflets of the chains a
 * person chose, has the model read their pages, and saves the offers for that person. They are
 * marked as not checked by anybody. Off until it is switched on, because it costs. What the site
 * of a chain itself has on offer is saved the same way, without the model.
 */
import { type LeafletSettings, type Leaflets, type LeafletChain, type LeafletProblem, type LocalDate, addDays, kindOf, localDateAt, namesakeFinder, sameSize } from '@baseline/shared'
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import { hasClaude } from '../assistant/claude'
import { spentThisMonth } from '../assistant/usage'
import { config } from '../config'
import { derivedId } from '../db/catalog-id'
import { db } from '../db/client'
import { foods, leafletSettings, leaflets, offerPictures, offers, userProfiles } from '../db/schema'
import { ApiError } from '../http/errors'
import { picturedAt, productOf } from '../nutrition/product-catalog'
import { SHOP_SOURCE } from '../nutrition/shop-foods'
import { type PageImage, type ReadOffer, readPage } from '../offers/leaflet'
import { type ToMatch, matchOffers, waitingOffers } from '../offers/link'
import { SEEN_DAYS } from '../offers/service'
import { readPicture, shopProducts } from '../products/file'
import { cut } from './picture'
import { type Compared, type SavedOffer, sameInPrint, sameOffer } from './site'
import { type Leaflet, fetchPage, fetchPhoto, leafletsOf, siteOffersOf } from './sources'

const EVERY_DAYS = 2

const zoneOf = async (userId: string) => {
  const [profile] = await db.select({ timeZone: userProfiles.timeZone, dayStartHour: userProfiles.dayStartHour }).from(userProfiles).where(eq(userProfiles.userId, userId))
  return (now: Date): LocalDate => localDateAt(now, profile?.timeZone ?? 'Europe/Warsaw', profile?.dayStartHour ?? 0)
}

const usd = (micro: number) => Math.round(micro / 10_000) / 100

export async function getLeaflets(userId: string, now: Date = new Date()): Promise<Leaflets> {
  const today = (await zoneOf(userId))(now)
  const [[row], spent, items] = await Promise.all([
    db.select().from(leafletSettings).where(eq(leafletSettings.userId, userId)),
    spentThisMonth(userId, now, 'leaflets_auto'),
    db
      .select()
      .from(leaflets)
      .where(and(eq(leaflets.userId, userId), or(gte(leaflets.validTo, today), and(isNull(leaflets.validTo), gte(leaflets.validFrom, addDays(today, -6))))))
      .orderBy(asc(leaflets.chain), desc(leaflets.validFrom), asc(leaflets.id))
  ])
  return {
    available: hasClaude(),
    settings: { on: row?.on ?? false, everyDays: row?.everyDays ?? EVERY_DAYS, chains: row?.chains ?? [] },
    working: row?.on === true && row.leaseUntil !== null && row.leaseUntil > now,
    lastAt: row?.lastAt?.toISOString() ?? null,
    nextAt: row?.on ? (row.nextAt?.toISOString() ?? null) : null,
    problem: row?.problem ?? null,
    unreachable: row?.unreachable ?? [],
    spentUsd: usd(spent),
    limitUsd: config.assistant.leafletsBudgetUsd,
    items: items.map(({ id, chain, title, url, validFrom, validTo, pages, pagesDone, pagesFailed, offers: found }) => ({ id, chain, title, url, validFrom, validTo, pages, pagesDone: Math.min(pagesDone.length, pages), pagesFailed, offers: found }))
  }
}

/** Switched on, or with other chains, it looks at once. Another number of days only moves the next time. */
export async function saveLeafletSettings(userId: string, settings: LeafletSettings, now: Date = new Date()): Promise<Leaflets> {
  if (settings.on && !hasClaude()) throw new ApiError(503, 'unavailable', 'This server has no key to the model.')
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(leafletSettings).where(eq(leafletSettings.userId, userId)).for('update')
    const more = !before?.on || settings.chains.some((chain) => !before.chains.includes(chain))
    const later = before?.lastAt ? new Date(Math.max(now.getTime(), before.lastAt.getTime() + settings.everyDays * 86_400_000)) : now
    const nextAt = more ? now : settings.everyDays === before.everyDays ? before.nextAt : later
    const values = { ...settings, nextAt: settings.on ? nextAt : null }
    await tx.insert(leafletSettings).values({ userId, ...values }).onConflictDoUpdate({ target: leafletSettings.userId, set: values })
  })
  return getLeaflets(userId, now)
}

// ---- one round --------------------------------------------------------------------------------

/** Longer than one page takes. */
const LEASE_MS = 10 * 60_000
/** When the model does not answer, it is asked again after this long. */
const AGAIN_MS = 60 * 60_000
/** A date further away than this was misread. */
const FARTHEST_DAYS = 120
/** Pages of one chain that did not come, one after another, before the chain is left for this round. One alone is only skipped: it is asked for again next time. */
const MOST_MISSED = 3
/** Of offers waiting to be matched, in one round: what is left waits for the next. */
const MOST_BATCHES = 25

const keyOf = (page: string) => createHash('sha256').update(page).digest('hex').slice(0, 24)

/** Keeps the round ours for a while longer. false when the person has switched it off. */
async function renew(userId: string, now: Date): Promise<boolean> {
  const rows = await db
    .update(leafletSettings)
    .set({ leaseUntil: new Date(now.getTime() + LEASE_MS) })
    .where(and(eq(leafletSettings.userId, userId), eq(leafletSettings.on, true)))
    .returning({ userId: leafletSettings.userId })
  return rows.length > 0
}

interface Begun extends Leaflet {
  id: string
  chain: LeafletChain
  done: Set<string>
}

async function begin(userId: string, chain: LeafletChain, leaflet: Leaflet): Promise<Begun> {
  const id = derivedId(`leaflet:${userId}:${chain}:${leaflet.key}`)
  const { title, url, validFrom, validTo } = leaflet
  const facts = { title, url, validFrom, validTo, pages: leaflet.pages.length }
  const [row] = await db.insert(leaflets).values({ id, userId, chain, ...facts }).onConflictDoUpdate({ target: leaflets.id, set: facts }).returning({ done: leaflets.pagesDone })
  return { ...leaflet, id, chain, done: new Set(row!.done) }
}

/** The first page of every leaflet, then the second of every leaflet: when the money ends, each chain has had its share. */
function inTurns(begun: Begun[]): { leaflet: Begun, page: string }[] {
  const longest = Math.max(0, ...begun.map(({ pages }) => pages.length))
  return Array.from({ length: longest }, (_, at) => begun.flatMap((leaflet) => (leaflet.pages[at] === undefined ? [] : [{ leaflet, page: leaflet.pages[at] }]))).flat()
}

/** The last day most offers of the leaflet have, for a page that prints none. */
async function usualEnd(userId: string, { url, chain }: Begun): Promise<LocalDate | null> {
  const [row] = await db
    .select({ validTo: offers.validTo })
    .from(offers)
    .where(and(eq(offers.userId, userId), eq(offers.chain, chain), eq(offers.leafletUrl, url)))
    .groupBy(offers.validTo)
    .orderBy(desc(count()), asc(offers.validTo))
    .limit(1)
  return row?.validTo ?? null
}

/**
 * Saves what stood on a page together with the note that it was read. An offer whose end nobody
 * knows is left out: it would stay forever. One that is already there, from the site or another
 * page, is not saved again: it only gets the picture when it has none. Answers with the offers
 * saved now, to be matched with products.
 */
async function keep(userId: string, leaflet: Begun, page: string, image: Required<PageImage>, read: ReadOffer[] | null, today: LocalDate, onSite: Compared[]): Promise<ToMatch[]> {
  const key = keyOf(page)
  const idOf = (index: number) => derivedId(`leaflet-offer:${userId}:${key}:${index}`)
  const near = (date: LocalDate | null) => (date !== null && date >= addDays(today, -FARTHEST_DAYS) && date <= addDays(today, FARTHEST_DAYS) ? date : null)
  const end = leaflet.validTo ?? (read?.some(({ draft }) => near(draft.validTo) === null) ? await usualEnd(userId, leaflet) : null)
  const before = read ? await offersOf(userId, leaflet.chain, today) : []
  const rows: (typeof offers.$inferInsert & { id: string })[] = []
  const pictures = new Map<string, Buffer>()
  for (const [index, { draft: { validFrom: from, validTo: to, ...draft }, box }] of (read ?? []).entries()) {
    const id = idOf(index)
    const validTo = near(to) ?? end
    const validFrom = near(from) ?? leaflet.validFrom ?? today
    if (validTo === null || validTo < today || validFrom > validTo || (draft.priceGr === null && draft.condition === null)) continue
    const found = { ...draft, validFrom, validTo }
    // The site of the chain has it with a price nobody had to read.
    if (onSite.some((offer) => sameOffer(offer, found))) continue
    const known = before.find((offer) => offer.id !== id && sameInPrint(offer, found))
    if (!known) rows.push({ id, userId, chain: leaflet.chain, ...found, leafletUrl: leaflet.url })
    // An offer without its picture is still an offer.
    const webp = box === null || known?.removed || known?.hasPicture ? null : await cut(image, box).catch(() => null)
    if (webp) pictures.set(known?.id ?? id, webp)
    if (!known) before.push({ id, ...found, leafletUrl: leaflet.url, productUrl: null, removed: false, hasPicture: webp !== null })
    else if (webp) known.hasPicture = true
  }
  const savedIds = await db.transaction(async (tx) => {
    // One the person has changed or removed stays as they left it.
    const saved = rows.length > 0 ? await tx.insert(offers).values(rows).onConflictDoNothing().returning({ id: offers.id }) : []
    if (pictures.size > 0) await tx.insert(offerPictures).values([...pictures].map(([offerId, webp]) => ({ offerId, userId, webp }))).onConflictDoNothing()
    await tx
      .update(leaflets)
      .set({ pagesDone: sql`array_append(${leaflets.pagesDone}, ${key})`, offers: sql`${leaflets.offers} + ${saved.length}`, pagesFailed: sql`${leaflets.pagesFailed} + ${read === null ? 1 : 0}` })
      .where(and(eq(leaflets.id, leaflet.id), eq(leaflets.userId, userId)))
    return new Set(saved.map(({ id }) => id))
  })
  leaflet.done.add(key)
  return (read ?? []).flatMap(({ draft, brand, pack }, index) => (savedIds.has(idOf(index)) ? [{ id: idOf(index), draft, brand, pack }] : []))
}

// ---- what the site of a chain has -------------------------------------------------------------

type Size = Pick<SavedOffer, 'amount' | 'unit'>

const offersOf = (userId: string, chain: LeafletChain, today: LocalDate): Promise<SavedOffer[]> =>
  db
    .select({ id: offers.id, name: offers.name, priceGr: offers.priceGr, amount: offers.amount, unit: offers.unit, validFrom: offers.validFrom, validTo: offers.validTo, leafletUrl: offers.leafletUrl, productUrl: offers.productUrl, removed: sql<boolean>`${isNotNull(offers.deletedAt)}`, hasPicture: sql<boolean>`${isNotNull(offerPictures.offerId)}` })
    .from(offers)
    .leftJoin(offerPictures, eq(offerPictures.offerId, offers.id))
    .where(and(eq(offers.userId, userId), eq(offers.chain, chain), gte(offers.validTo, today)))
    .orderBy(asc(offers.id))

/** Photographs, one by one, until too many in a row do not come: an offer without one is still an offer. */
function photographer(chain: LeafletChain) {
  let missedInARow = 0
  return async (url: string | null): Promise<Buffer | null> => {
    if (url === null || missedInARow >= MOST_MISSED) return null
    try {
      const webp = await fetchPhoto(chain, url)
      missedInARow = 0
      return webp
    } catch (error) {
      missedInARow++
      console.warn(`[leaflets] ${chain}: a photograph is skipped: ${error instanceof Error ? error.message : String(error)}`)
      return null
    }
  }
}

/**
 * Saves what the site of the chain has on offer, one by one: a stop in between loses nothing. One
 * that was already read from a leaflet is not saved again: it only gets the photograph when it has
 * no picture, and the page and the size of its product when the site has no other product it could
 * be, so that it stands with that product. What the person changed or removed stays as they left
 * it. Every offer found goes to `onSite`. false when loading was switched off meanwhile.
 */
async function keepSite(userId: string, chain: LeafletChain, today: LocalDate, onSite: Compared[], clock: () => Date): Promise<boolean> {
  const before = await offersOf(userId, chain, today)
  /** Of every offer read from a leaflet that nobody has checked, the products on the site it may be about: their pages, and how much the price there is for. */
  const pagesOf = new Map<string, Map<string, Size>>()
  const compare = (url: string, found: Compared & Size) => {
    for (const offer of before) {
      if (offer.removed || offer.leafletUrl === null || offer.productUrl !== null || !sameOffer(offer, found)) continue
      pagesOf.set(offer.id, (pagesOf.get(offer.id) ?? new Map<string, Size>()).set(url, { amount: found.amount, unit: found.unit }))
    }
  }
  const photo = photographer(chain)
  const idOf = (key: string) => derivedId(`site-offer:${userId}:${chain}:${key}`)
  /** There is nothing to add to it, so its page is not asked for again. */
  const isKept = (key: string, url: string): boolean => {
    const kept = before.find(({ id, removed, hasPicture }) => id === idOf(key) && (removed || hasPicture))
    if (kept) {
      onSite.push(kept)
      compare(url, kept)
    }
    return kept !== undefined
  }
  for await (const { key, url, draft, photo: address, barcode } of siteOffersOf(chain, today, isKept)) {
    onSite.push(draft)
    compare(url, draft)
    const id = idOf(key)
    const known = before.find((offer) => offer.id === id) ?? before.find((offer) => sameOffer(offer, draft))
    if (known && (known.removed || known.hasPicture)) continue
    if (!(await renew(userId, clock()))) return false
    const webp = await photo(address)
    // A barcode that is known leaves the model nothing to choose.
    const product = barcode !== null && productOf(barcode) ? { productBarcode: barcode, productBy: 'chain' as const, productTriedAt: clock() } : {}
    await db.transaction(async (tx) => {
      if (!known) await tx.insert(offers).values({ id, userId, chain, ...draft, ...product, leafletUrl: url, productUrl: url }).onConflictDoNothing()
      if (webp) await tx.insert(offerPictures).values({ offerId: known?.id ?? id, userId, webp }).onConflictDoNothing()
    })
    if (known) known.hasPicture = webp !== null
  }
  // One the person has checked or removed meanwhile stays as they left it.
  for (const [id, pages] of pagesOf) {
    if (pages.size !== 1) continue
    const [[url, size]] = [...pages] as [[string, Size]]
    await db
      .update(offers)
      // At one price it is for as much as the site says. From the picture that may be read as all the pieces that have to be bought.
      .set({ leafletUrl: url, productUrl: url, ...(size.amount === null ? {} : size) })
      .where(and(eq(offers.id, id), eq(offers.userId, userId), isNull(offers.deletedAt), isNotNull(offers.leafletUrl), isNull(offers.productUrl)))
  }
  return true
}

/**
 * Lends photographs of the products of the chain's shop, where this server keeps them, to offers
 * without a picture. Only under the same name and of the same size: a wrong picture is worse than
 * none. One of Open Food Facts stays with the product, where the word about them stands next to it.
 */
async function lendPhotos(userId: string, chain: LeafletChain, today: LocalDate): Promise<void> {
  const pictured = shopProducts().products.filter(({ chain: its, picture }) => its === chain && picture !== null && picturedAt(picture) === null)
  if (pictured.length === 0) return
  const namesakes = namesakeFinder(pictured, ({ brand, name }) => `${brand ?? ''} ${name}`)
  for (const offer of await offersOf(userId, chain, today)) {
    if (offer.removed || offer.hasPicture) continue
    const product = namesakes(offer.name).find((one) => sameSize(offer, one))
    const webp = product && (await readPicture(product))
    if (webp) await db.insert(offerPictures).values({ offerId: offer.id, userId, webp }).onConflictDoNothing()
  }
}

/** Offers of Biedronka that carry the name of a product of its shop are about that product. What the person chose stays. */
async function linkShopFoods(userId: string, today: LocalDate, now: Date): Promise<void> {
  const products = await db.select({ id: foods.id, name: sql<string>`concat_ws(' ', ${foods.brand}, ${foods.name})` }).from(foods).where(and(eq(foods.source, SHOP_SOURCE), isNull(foods.deletedAt))).orderBy(asc(foods.id))
  if (products.length === 0) return
  const namesakes = namesakeFinder(products, ({ name }) => name)
  const waiting = await db
    .select({ id: offers.id, name: offers.name })
    .from(offers)
    .where(and(eq(offers.userId, userId), eq(offers.chain, 'Biedronka'), isNull(offers.deletedAt), isNull(offers.productBy), gte(offers.validTo, today)))
  for (const { id, name } of waiting) {
    const [product] = namesakes(name)
    if (product) await db.update(offers).set({ productFoodId: product.id, productBy: 'chain', productTriedAt: now }).where(and(eq(offers.id, id), eq(offers.userId, userId), isNull(offers.productBy)))
  }
}

interface OnSites {
  offers: Map<LeafletChain, Compared[]>
  /** Whose site did not answer as it should. */
  missed: LeafletChain[]
}

const warn = (chain: LeafletChain, error: unknown) => console.warn(`[leaflets] ${chain}: ${error instanceof Error ? error.message : String(error)}`)

/** Everything the sites of the chains give without the model. null when loading was switched off meanwhile. */
export async function loadSites(userId: string, chains: LeafletChain[], today: LocalDate, clock: () => Date): Promise<OnSites | null> {
  const found: OnSites = { offers: new Map(), missed: [] }
  for (const chain of chains) {
    if (!(await renew(userId, clock()))) return null
    const onSite: Compared[] = []
    found.offers.set(chain, onSite)
    try {
      if (!(await keepSite(userId, chain, today, onSite, clock))) return null
      if (chain === 'Biedronka') await linkShopFoods(userId, today, clock())
      await lendPhotos(userId, chain, today)
    } catch (error) {
      found.missed.push(chain)
      warn(chain, error)
    }
  }
  return found
}

interface Outcome {
  problem: LeafletProblem | null
  unreachable: LeafletChain[]
}

async function round(userId: string, chains: LeafletChain[], clock: () => Date): Promise<Outcome> {
  const dayOf = await zoneOf(userId)
  const today = dayOf(clock())
  const unreachable = new Set<LeafletChain>()
  /** Whose leaflets came, but not the rest of the site. */
  const partly = new Set<LeafletChain>()
  const lost = (chain: LeafletChain, error: unknown) => {
    unreachable.add(chain)
    warn(chain, error)
  }
  const end = (problem: LeafletProblem | null): Outcome => ({ problem, unreachable: chains.filter((chain) => unreachable.has(chain) || partly.has(chain)) })
  const missed = new Map<LeafletChain, number>()
  const within = async (now: Date) => (await spentThisMonth(userId, now, 'leaflets_auto')) < config.assistant.leafletsBudgetUsd * 1_000_000
  const problemOf = (error: unknown): LeafletProblem => {
    if (!(error instanceof ApiError)) throw error
    return error.code === 'budget_exceeded' ? 'budget' : 'model'
  }
  /** Which products the offers are about: from the chain's barcodes, or chosen by the model. */
  const match = async (toMatch: ToMatch[]): Promise<LeafletProblem | null> => {
    if (toMatch.length === 0) return null
    const now = clock()
    if (!(await within(now))) return 'budget'
    try {
      await matchOffers(userId, toMatch, { model: config.assistant.matchModel, feature: 'leaflets_auto', now })
      return null
    } catch (error) {
      return problemOf(error)
    }
  }

  const begun: Begun[] = []
  for (const chain of chains) {
    if (!(await renew(userId, clock()))) return end(null)
    try {
      for (const leaflet of await leafletsOf(chain, today)) begun.push(await begin(userId, chain, leaflet))
    } catch (error) {
      lost(chain, error)
    }
  }

  // Before the pages, for it costs nothing and is still there when the money has ended.
  const site = await loadSites(userId, chains, today, clock)
  if (!site) return end(null)
  for (const chain of site.missed) partly.add(chain)

  for (const { leaflet, page } of inTurns(begun)) {
    if (leaflet.done.has(keyOf(page)) || unreachable.has(leaflet.chain)) continue
    const now = clock()
    if (!(await renew(userId, now))) return end(null)
    if (!(await within(now))) return end('budget')
    let image: Required<PageImage>
    try {
      image = await fetchPage(leaflet.chain, page)
      missed.delete(leaflet.chain)
    } catch (error) {
      const times = (missed.get(leaflet.chain) ?? 0) + 1
      missed.set(leaflet.chain, times)
      if (times >= MOST_MISSED) lost(leaflet.chain, error)
      else console.warn(`[leaflets] ${leaflet.chain}: a page is skipped: ${error instanceof Error ? error.message : String(error)}`)
      continue
    }
    let read: ReadOffer[] | null
    try {
      read = await readPage(userId, image, today, { model: config.assistant.leafletsModel, feature: 'leaflets_auto', now })
    } catch (error) {
      return end(problemOf(error))
    }
    const problem = await match(await keep(userId, leaflet, page, image, read, today, site.offers.get(leaflet.chain) ?? []))
    if (problem) return end(problem)
  }

  // Offers typed in, read by hand, or saved before: a few at a time, while there is money.
  for (let batch = 0; batch < MOST_BATCHES; batch++) {
    if (!(await renew(userId, clock()))) return end(null)
    const waiting = await waitingOffers(userId, today)
    if (waiting.length === 0) break
    const problem = await match(waiting)
    if (problem) return end(problem)
  }
  return end(null)
}

/** Does a round for everybody whose time has come. Called once a minute; answers with how many there were. */
export async function loadDueLeaflets(clock: () => Date = () => new Date()): Promise<number> {
  if (!hasClaude()) return 0
  const now = clock()
  const free = or(isNull(leafletSettings.leaseUntil), lte(leafletSettings.leaseUntil, now))
  const isDue = and(eq(leafletSettings.on, true), lte(leafletSettings.nextAt, now), free)
  const due = await db.select({ userId: leafletSettings.userId }).from(leafletSettings).where(isDue)
  let rounds = 0
  for (const { userId } of due) {
    // Claimed first, so that two servers never read, and pay for, the same pages.
    const started = clock()
    const [mine] = await db
      .update(leafletSettings)
      .set({ leaseUntil: new Date(started.getTime() + LEASE_MS) })
      .where(and(eq(leafletSettings.userId, userId), isDue))
      .returning()
    if (!mine) continue
    rounds++
    let outcome: Outcome = { problem: 'model', unreachable: [] }
    try {
      outcome = await round(userId, mine.chains, clock)
    } catch (error) {
      // One person's trouble must not keep the others from theirs.
      console.error('[leaflets] a round failed', error)
    }
    const over = clock()
    const nextAt = new Date(over.getTime() + (outcome.problem === 'model' ? AGAIN_MS : mine.everyDays * 86_400_000))
    await db
      .update(leafletSettings)
      // When the person changed something meanwhile, the new time they were given holds.
      .set({ ...outcome, lastAt: over, leaseUntil: null, nextAt: sql`case when ${leafletSettings.nextAt} = ${mine.nextAt!.toISOString()}::timestamptz then ${nextAt.toISOString()}::timestamptz else ${leafletSettings.nextAt} end` })
      .where(eq(leafletSettings.userId, userId))
  }
  return rounds
}

/** Pictures are removed this many at a time. */
const FORGOTTEN_AT_ONCE = 1000

/**
 * Pictures of offers the person removed are of no use to anybody, and go at once. Of offers that
 * are over, one picture of every thing stays, for as long as the thing stands among the products
 * (`endedOffers`): that of its newest offer with a picture. Two days are left for the time zones.
 */
export async function forgetPictures(now: Date = new Date()): Promise<void> {
  const today = localDateAt(now, 'UTC')
  const [over, oldest] = [addDays(today, -2), addDays(today, -SEEN_DAYS)]
  await db.delete(offerPictures).where(inArray(offerPictures.offerId, db.select({ id: offers.id }).from(offers).where(isNotNull(offers.deletedAt))))
  const withPictures = await db
    .select({ id: offers.id, userId: offers.userId, chain: offers.chain, name: offers.name, amount: offers.amount, unit: offers.unit, validTo: offers.validTo })
    .from(offerPictures)
    .innerJoin(offers, eq(offers.id, offerPictures.offerId))
    .where(isNull(offers.deletedAt))
    .orderBy(desc(offers.validTo), desc(offers.createdAt), desc(offers.id))
  /** Things, of each person, whose newest picture came already. */
  const pictured = new Set<string>()
  const gone: string[] = []
  for (const offer of withPictures) {
    const thing = `${offer.userId}\u0000${kindOf(offer)}`
    const isNewest = !pictured.has(thing)
    pictured.add(thing)
    if (offer.validTo <= over && !(isNewest && offer.validTo >= oldest)) gone.push(offer.id)
  }
  for (let at = 0; at < gone.length; at += FORGOTTEN_AT_ONCE) await db.delete(offerPictures).where(inArray(offerPictures.offerId, gone.slice(at, at + FORGOTTEN_AT_ONCE)))
}

let look: (() => void) | null = null

/** Looks right away instead of within a minute. Does nothing where the server does not look at all, as in tests. */
export const wakeLeaflets = (): void => look?.()

/** Looks every minute for whose time has come, for as long as the server runs. */
export function startLeaflets(): () => void {
  if (!hasClaude()) return () => undefined
  let busy = false
  let cleanedOn = ''
  const clean = async () => {
    const today = localDateAt(new Date(), 'UTC')
    if (cleanedOn === today) return
    await forgetPictures()
    cleanedOn = today
  }
  look = () => {
    if (busy) return
    busy = true
    void clean()
      .then(() => loadDueLeaflets())
      .catch((error: unknown) => console.error('[leaflets] looking failed', error))
      .finally(() => {
        busy = false
      })
  }
  const timer = setInterval(look, 60_000)
  return () => {
    clearInterval(timer)
    look = null
  }
}
