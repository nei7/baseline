/**
 * Reading the days of coding from WakaTime, for everybody who linked it: every hour today and
 * yesterday, and the days before them a week at a time, for as far back as WakaTime gives them
 * and at most a year.
 *
 * The weeks are counted from today: the last seven days, the seven before them, and so on. The
 * plans of WakaTime are cut the same way (a week of history, two weeks, all of it: its pricing
 * page on 2026-12-24), so a week asked about lies within what a plan gives or outside it, not
 * across its edge.
 *
 * A reading belongs to one server at a time (`lease_until`). The moment its lease ends also stands
 * for the reading itself: once anybody else touched the link (a new token, a removal, a later
 * reading after this one took too long), that moment is not in the row any more, and nothing
 * further of this reading is written.
 */
import { type CodingProblem, type LocalDate, addDays, diffDays, localDateAt } from '@baseline/shared'
import { type SQL, and, eq, gt, gte, isNull, lte, ne, or } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { codingDays, codingLinks } from '../db/schema'
import { oneAtATime } from '../nights/trackers'
import { dayClock, timeZoneOf } from '../time/clock'
import { type ReadDay, keepDays, readAt } from './days'
import { unseal } from './sealed'
import { type Failure, askDays, askHours } from './wakatime'

type Link = typeof codingLinks.$inferSelect

/** Longer than a reading takes: a second server, the next minute and the person who asks leave the link alone meanwhile. */
const LEASE_MS = 10 * 60_000
const HOUR_MS = 3_600_000
/** After WakaTime asked to wait, or did not answer. */
const AGAIN_MS = 10 * 60_000
/** How far back days are read. */
const BACK_DAYS = 365
/**
 * The most days one reading makes up for when the one before it was longer ago than yesterday: a week, which is
 * the least any plan of WakaTime shows. Past that the way back begins again, from today.
 */
const RECENT_DAYS = 7
/**
 * With no coding on this many days in a row, the oldest that were read, WakaTime was most likely not in use before
 * them. When an account began is not among the two things asked of it, so the days themselves have to tell.
 * Eight weeks, so that a long leave does not hide the year before it; a week without coding costs one question.
 */
const EMPTY_DAYS = 56

/** What a link is told when a question went wrong. One that WakaTime would not serve made no sense where it was sure to be served. */
export const problemOf = (why: Failure): CodingProblem => (why === 'refused' ? 'unreachable' : why)

/** Nobody is reading for the person. */
const isFree = (now: Date) => or(isNull(codingLinks.leaseUntil), lte(codingLinks.leaseUntil, now))
/** A token WakaTime did not take is not tried again: the person pastes a new one. */
const isAsked = or(isNull(codingLinks.problem), ne(codingLinks.problem, 'token'))

/** What a reading goes by. */
interface Reader {
  userId: string
  token: string
  timeZone: string
  today: LocalDate
  /** Seconds of today that have passed. */
  passed: number
  /** The day the person linked WakaTime. */
  linkedOn: LocalDate
  /** The link, for as long as it is held for this reading. */
  held: SQL | undefined
}

const heldFor = (userId: string, lease: Date) => and(eq(codingLinks.userId, userId), eq(codingLinks.leaseUntil, lease))

/** Whether the link is still held for the reading. Once the person removed or replaced the token, it is not sent again. */
async function isHeld(reader: Reader): Promise<boolean> {
  const [link] = await db.select({ userId: codingLinks.userId }).from(codingLinks).where(reader.held)
  return link !== undefined
}

/** Writes for a reading, unless the link is not held for it any more: then nothing is written, and the answer is false. */
async function whileHeld(reader: Reader, write: (tx: Tx) => Promise<unknown>): Promise<boolean> {
  return db.transaction(async (tx) => {
    // Whatever settles the habits of a person goes one at a time, so that each sees what the other wrote.
    await oneAtATime(tx, reader.userId)
    const [link] = await tx.select({ userId: codingLinks.userId }).from(codingLinks).where(reader.held)
    if (!link) return false
    await write(tx)
    return true
  })
}

interface Read {
  /** What the days add up to was read and kept. */
  kept: boolean
  /** The token may read the hours of a day, as far as anybody knows. */
  hours: boolean
  /** What stopped the reading short. */
  why: Failure | null
}

/**
 * Reads the days between two days and keeps them: what each adds up to and, where the token may
 * read that, when it was. The hours of a day are asked for only when they are not known: a day
 * that adds up to what it did has not changed. null: the link is not held for this reading any more.
 */
async function readDays(reader: Reader, hours: boolean, from: LocalDate, to: LocalDate): Promise<Read | null> {
  const totals = await askDays(reader.token, from, to, reader.timeZone)
  if (!totals.ok) return { kept: false, hours, why: totals.why }
  const yesterday = addDays(reader.today, -1)
  const rows = await db
    .select({ date: codingDays.localDate, totalS: codingDays.totalS, spans: codingDays.spans })
    .from(codingDays)
    .where(and(eq(codingDays.userId, reader.userId), gte(codingDays.localDate, from), lte(codingDays.localDate, to)))
  const known = new Map(rows.map((row) => [row.date, row]))
  const days: ReadDay[] = []
  let why: Failure | null = null
  for (const total of totals.value) {
    const day = readAt(total, reader.today, reader.passed)
    const before = known.get(day.date)
    const isKnown = before !== undefined && before.totalS === day.seconds && before.spans !== null
    if (hours && why === null && day.seconds > 0 && !isKnown) {
      if (!(await isHeld(reader))) return null
      const asked = await askHours(reader.token, day.date, reader.timeZone)
      if (asked.ok) day.spans = asked.value
      // The token has no right to the hours: the days keep what they add up to, and nobody asks again. Only today and
      // yesterday tell: about an older day the same answer may mean that the account is not given days that old.
      else if (asked.why === 'rights' && day.date >= yesterday) hours = false
      // WakaTime does not give the hours of this one day. Anything else ends the asking, and what was read so far is kept.
      else if (asked.why !== 'refused' && asked.why !== 'rights') why = asked.why
    }
    days.push(day)
  }
  const held = await whileHeld(reader, (tx) => keepDays(tx, reader.userId, days, reader.today, reader.linkedOn))
  return held ? { kept: true, hours, why } : null
}

/** Whether the oldest days read so far, EMPTY_DAYS of them, have no coding at all. */
async function isEmptyFrom(reader: Reader, first: LocalDate): Promise<boolean> {
  const last = addDays(first, EMPTY_DAYS - 1)
  if (last > reader.today) return false
  const [day] = await db
    .select({ date: codingDays.localDate })
    .from(codingDays)
    .where(and(eq(codingDays.userId, reader.userId), gte(codingDays.localDate, first), lte(codingDays.localDate, last), gt(codingDays.totalS, 0)))
    .limit(1)
  return day === undefined
}

/** What a reading leaves in the link. */
interface Left extends Pick<Link, 'problem' | 'hours' | 'backTo' | 'backDone'> {
  /** Today and yesterday were read. */
  read: boolean
}

/**
 * One reading for a link that is held. Today and yesterday come first, with the days since the
 * last reading when that was longer ago. Unless the person asked for it (`asked`), the next week
 * of the way back follows: the one that ends today, then the one before it, and so on until
 * WakaTime gives no older days, has had nothing for EMPTY_DAYS days, or a year is reached.
 * null: the link is not held for it any more.
 */
async function reading(link: Link, lease: Date, now: Date, asked: boolean): Promise<Left | null> {
  const token = unseal(link.token)
  // Sealed with a secret this server no longer has: the person pastes their token again.
  if (token === null) return { problem: 'token', hours: link.hours, backTo: link.backTo, backDone: link.backDone, read: false }
  const timeZone = await timeZoneOf(link.userId)
  const { date: today, at: passed } = dayClock(timeZone)(now.getTime())
  const reader: Reader = { userId: link.userId, token, timeZone, today, passed, linkedOn: localDateAt(link.createdAt, timeZone), held: heldFor(link.userId, lease) }
  const yesterday = addDays(today, -1)

  let { hours, backDone } = link
  // The day the next week of the way back ends before. At first that is tomorrow: the week that ends today comes first.
  let backTo = link.backTo ?? addDays(today, 1)
  const last = link.lastAt === null ? yesterday : localDateAt(link.lastAt, timeZone)
  let from = last < yesterday ? last : yesterday
  if (diffDays(from, today) >= RECENT_DAYS) {
    // The last reading that worked is long ago: the way back begins again, and goes over the days that were missed.
    from = yesterday
    backTo = addDays(today, 1)
    backDone = false
  }
  let recent = await readDays(reader, hours, from, today)
  // The days that were missed may be more than the account is given at once. Today and yesterday are read all the same,
  // or the link would stay where it is.
  const tooMany = recent !== null && !recent.kept && (recent.why === 'refused' || recent.why === 'rights')
  if (tooMany && from < yesterday) recent = await readDays(reader, hours, yesterday, today)
  if (recent === null) return null
  hours = recent.hours
  const read = recent.kept
  const left = (problem: CodingProblem | null): Left => ({ problem, hours, backTo, backDone, read })
  if (recent.why !== null) return left(problemOf(recent.why))
  if (asked || backDone) return left(null)

  const first = addDays(backTo, -7)
  if (diffDays(first, today) > BACK_DAYS) {
    backDone = true
  } else {
    const week = await readDays(reader, hours, first, addDays(backTo, -1))
    if (week === null) return null
    hours = week.hours
    // WakaTime does not give this account days that old: the way back ends here, and that is no trouble to tell of.
    if (!week.kept && (week.why === 'rights' || week.why === 'refused')) backDone = true
    else if (week.why !== null) return left(problemOf(week.why))
    else {
      backTo = first
      backDone = await isEmptyFrom(reader, first)
    }
  }
  return left(null)
}

/** When the next reading of every hour is due. */
function nextAfter(left: Left, over: Date): Date {
  if (left.problem === 'busy' || left.problem === 'unreachable') return new Date(over.getTime() + AGAIN_MS)
  // While there are older days to read, the next look takes the next week: a year is read within an hour, not within two days.
  if (left.problem === null && !left.backDone) return over
  return new Date(over.getTime() + HOUR_MS)
}

/** Reads for a link whose lease was taken, and gives it back with what the reading found. A reading the person asked for leaves the hour of the next one alone. */
async function hold(link: Link, lease: Date, asked: boolean, clock: () => Date): Promise<void> {
  const held = heldFor(link.userId, lease)
  const now = clock()
  let left: Left | null
  try {
    left = await reading(link, lease, now, asked)
  } catch (error) {
    // One person's trouble must not keep the others from theirs.
    console.error('[coding] a reading failed', error)
    await db
      .update(codingLinks)
      .set({ leaseUntil: null, ...(!asked && { nextAt: new Date(clock().getTime() + AGAIN_MS) }) })
      .where(held)
    return
  }
  // Somebody changed the link meanwhile: what they left there holds.
  if (left === null) return
  const { read, ...found } = left
  await db
    .update(codingLinks)
    .set({ ...found, leaseUntil: null, ...(read && { lastAt: now }), ...(!asked && { nextAt: nextAfter(left, clock()) }) })
    .where(held)
}

/** Reads for everybody whose time has come. Called once a minute; answers with how many readings there were. */
export async function readDueCoding(clock: () => Date = () => new Date()): Promise<number> {
  const now = clock()
  const isDue = and(lte(codingLinks.nextAt, now), isFree(now), isAsked)
  const due = await db.select({ userId: codingLinks.userId }).from(codingLinks).where(isDue)
  let readings = 0
  for (const { userId } of due) {
    // Claimed first, so that two servers never read the same days at once.
    const lease = new Date(clock().getTime() + LEASE_MS)
    const [link] = await db
      .update(codingLinks)
      .set({ leaseUntil: lease })
      .where(and(eq(codingLinks.userId, userId), isDue))
      .returning()
    if (!link) continue
    readings++
    await hold(link, lease, false, clock)
  }
  return readings
}

/** Reads today and yesterday for one person now. Does nothing while another reading of theirs is going on, or when their token is not taken. */
export async function readNow(userId: string, now: Date): Promise<void> {
  const lease = new Date(now.getTime() + LEASE_MS)
  const [link] = await db
    .update(codingLinks)
    .set({ leaseUntil: lease })
    .where(and(eq(codingLinks.userId, userId), isFree(now), isAsked))
    .returning()
  if (link) await hold(link, lease, true, () => now)
}

let look: (() => void) | null = null

/** Looks right away instead of within a minute. Does nothing where the server does not look at all, as in tests. */
export const wakeCoding = (): void => look?.()

/** Looks every minute for whose time has come, for as long as the server runs. */
export function startCoding(): () => void {
  let busy = false
  let again = false
  look = () => {
    // Asked while it is looking, it looks once more afterwards: a link made meanwhile is not left to wait a minute.
    if (busy) {
      again = true
      return
    }
    busy = true
    again = false
    void readDueCoding()
      .catch((error: unknown) => console.error('[coding] looking failed', error))
      .finally(() => {
        busy = false
        if (again) look?.()
      })
  }
  const timer = setInterval(look, 60_000)
  return () => {
    clearInterval(timer)
    look = null
  }
}
