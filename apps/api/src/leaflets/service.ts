/**
 * Leaflets loaded by themselves: every few days the server looks for new leaflets of the chains a
 * person chose, has the model read their pages, and saves the offers for that person. They are
 * marked as not checked by anybody. Off until it is switched on, because it costs.
 */
import { type LeafletSettings, type Leaflets, type LeafletChain, type LeafletProblem, type LocalDate, type OfferDraft, addDays, localDateAt } from '@baseline/shared'
import { and, asc, count, desc, eq, gte, isNull, lte, or, sql } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import { hasClaude } from '../assistant/claude'
import { spentThisMonth } from '../assistant/usage'
import { config } from '../config'
import { derivedId } from '../db/catalog-id'
import { db } from '../db/client'
import { leafletSettings, leaflets, offers, userProfiles } from '../db/schema'
import { ApiError } from '../http/errors'
import { readPage } from '../offers/leaflet'
import { type Leaflet, fetchPage, leafletsOf } from './sources'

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
    items: items.map(({ id, chain, title, url, validFrom, validTo, pages, pagesDone, pagesFailed, offers: found }) => ({ id, chain, title, url, validFrom, validTo, pages, pagesDone: pagesDone.length, pagesFailed, offers: found }))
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

/** Saves what stood on a page together with the note that it was read. An offer whose end nobody knows is left out: it would stay forever. */
async function keep(userId: string, leaflet: Begun, page: string, drafts: OfferDraft[] | null, today: LocalDate): Promise<void> {
  const key = keyOf(page)
  const near = (date: LocalDate | null) => (date !== null && date >= addDays(today, -FARTHEST_DAYS) && date <= addDays(today, FARTHEST_DAYS) ? date : null)
  const end = leaflet.validTo ?? (drafts?.some((draft) => near(draft.validTo) === null) ? await usualEnd(userId, leaflet) : null)
  const rows = (drafts ?? []).flatMap(({ validFrom: from, validTo: to, ...draft }, index) => {
    const validTo = near(to) ?? end
    const validFrom = near(from) ?? leaflet.validFrom ?? today
    if (validTo === null || validTo < today || validFrom > validTo || (draft.priceGr === null && draft.condition === null)) return []
    return [{ id: derivedId(`leaflet-offer:${userId}:${key}:${index}`), userId, chain: leaflet.chain, ...draft, validFrom, validTo, leafletUrl: leaflet.url }]
  })
  await db.transaction(async (tx) => {
    // One the person has changed or removed stays as they left it.
    const saved = rows.length > 0 ? await tx.insert(offers).values(rows).onConflictDoNothing().returning({ id: offers.id }) : []
    await tx
      .update(leaflets)
      .set({ pagesDone: sql`array_append(${leaflets.pagesDone}, ${key})`, offers: sql`${leaflets.offers} + ${saved.length}`, pagesFailed: sql`${leaflets.pagesFailed} + ${drafts === null ? 1 : 0}` })
      .where(and(eq(leaflets.id, leaflet.id), eq(leaflets.userId, userId)))
  })
  leaflet.done.add(key)
}

interface Outcome {
  problem: LeafletProblem | null
  unreachable: LeafletChain[]
}

async function round(userId: string, chains: LeafletChain[], clock: () => Date): Promise<Outcome> {
  const dayOf = await zoneOf(userId)
  const today = dayOf(clock())
  const unreachable = new Set<LeafletChain>()
  const lost = (chain: LeafletChain, error: unknown) => {
    unreachable.add(chain)
    console.warn(`[leaflets] ${chain}: ${error instanceof Error ? error.message : String(error)}`)
  }
  const end = (problem: LeafletProblem | null): Outcome => ({ problem, unreachable: [...unreachable] })

  const begun: Begun[] = []
  for (const chain of chains) {
    if (!(await renew(userId, clock()))) return end(null)
    try {
      for (const leaflet of await leafletsOf(chain, today)) begun.push(await begin(userId, chain, leaflet))
    } catch (error) {
      lost(chain, error)
    }
  }

  for (const { leaflet, page } of inTurns(begun)) {
    if (leaflet.done.has(keyOf(page)) || unreachable.has(leaflet.chain)) continue
    const now = clock()
    if (!(await renew(userId, now))) return end(null)
    if ((await spentThisMonth(userId, now, 'leaflets_auto')) >= config.assistant.leafletsBudgetUsd * 1_000_000) return end('budget')
    let image
    try {
      image = await fetchPage(leaflet.chain, page)
    } catch (error) {
      lost(leaflet.chain, error)
      continue
    }
    let drafts: OfferDraft[] | null
    try {
      drafts = await readPage(userId, image, today, { model: config.assistant.leafletsModel, feature: 'leaflets_auto', now })
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      return end(error.code === 'budget_exceeded' ? 'budget' : 'model')
    }
    await keep(userId, leaflet, page, drafts, today)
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

let look: (() => void) | null = null

/** Looks right away instead of within a minute. Does nothing where the server does not look at all, as in tests. */
export const wakeLeaflets = (): void => look?.()

/** Looks every minute for whose time has come, for as long as the server runs. */
export function startLeaflets(): () => void {
  if (!hasClaude()) return () => undefined
  let busy = false
  look = () => {
    if (busy) return
    busy = true
    void loadDueLeaflets()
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
