/**
 * The aims a person sets for their days and weeks: what they are, where each stands, and the points
 * of those that are met. Whether an aim is met is never kept. It is read from what is recorded, and
 * the ledger holds one fact for each day or week it was met in, taken back when it no longer is.
 */
import { ACTIVITY_RULES, AIM_KINDS, AIM_RULES, type Aim, type AimInput, type AimKind, type Aims, type LocalDate, addDays, aimAmountProblem, aimStanding, dateRange, startOfIsoWeek } from '@baseline/shared'
import { and, asc, eq } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { aims } from '../db/schema'
import { assertNotInFuture } from '../habits/service'
import { ApiError } from '../http/errors'
import { recordActivity, revokeActivity } from '../progress/service'
import { type AimFacts, aimFacts } from './facts'

type AimRow = typeof aims.$inferSelect

/** How many days back the points are brought in line when the aims are read: a night or steps may come a few days late. */
export const SETTLED_BACK_DAYS = 6

const XP = { day: ACTIVITY_RULES.aim_day.xp, week: ACTIVITY_RULES.aim_week.xp } as const
const TYPE = { day: 'aim_day', week: 'aim_week' } as const

/** For a kind, the row that holds on a day: the latest one that began on or before it. */
async function heldAims(tx: Tx, userId: string): Promise<{ kinds: AimKind[], on: (kind: AimKind, date: LocalDate) => AimRow | null }> {
  const rows = await tx.select().from(aims).where(eq(aims.userId, userId)).orderBy(asc(aims.effectiveFrom))
  const known = (AIM_KINDS as readonly string[]).filter((kind) => rows.some((row) => row.kind === kind)) as AimKind[]
  return { kinds: known, on: (kind, date) => rows.findLast((row) => row.kind === kind && row.effectiveFrom <= date) ?? null }
}

/** The last day of a week that has begun for the person: what an aim of a week goes by while the week runs. */
const lastDayOf = (monday: LocalDate, today: LocalDate): LocalDate => {
  const sunday = addDays(monday, 6)
  return sunday < today ? sunday : today
}

/** The day an aim is looked up on: the day itself, or for an aim of a week the last day of that week so far. */
const heldOn = (kind: AimKind, date: LocalDate, today: LocalDate): LocalDate => (AIM_RULES[kind].period === 'week' ? lastDayOf(startOfIsoWeek(date), today) : date)

/**
 * Brings the points of the aims in line with what is recorded for some days and for the weeks they
 * lie in. Whatever changes those records calls this: a night, steps, a workout, a check-in, the food
 * diary or its targets, and the aims themselves. Resolves to the points newly earned.
 */
export async function settleAims(userId: string, dates: readonly LocalDate[], tx: Tx, now: Date = new Date()): Promise<number> {
  const days = [...new Set(dates)].sort()
  if (days.length === 0) return 0
  const held = await heldAims(tx, userId)
  // Somebody who never set an aim has no points of one to give or to take back.
  if (held.kinds.length === 0) return 0
  const facts = await aimFacts(tx, userId, days[0]!, days.at(-1)!, now)
  return settleWith(userId, days, held, facts, tx)
}

async function settleWith(userId: string, days: readonly LocalDate[], held: Awaited<ReturnType<typeof heldAims>>, facts: AimFacts, tx: Tx): Promise<number> {
  let gained = 0
  const settle = async (kind: AimKind, about: LocalDate, subject: string, localDate: LocalDate) => {
    const { period, area } = AIM_RULES[kind]
    const row = held.on(kind, heldOn(kind, about, facts.today))
    const met = row?.active === true && aimStanding(kind, row.amount, facts.day(about), facts.week(about)).met
    if (met) gained += (await recordActivity(userId, { type: TYPE[period], subject, localDate, area }, tx)).xp
    else await revokeActivity(userId, TYPE[period], subject, tx)
  }
  const daily = held.kinds.filter((kind) => AIM_RULES[kind].period === 'day')
  const weekly = held.kinds.filter((kind) => AIM_RULES[kind].period === 'week')
  for (const date of days) for (const kind of daily) await settle(kind, date, `${kind}:${date}`, date)
  // A week is settled once, however many of its days changed. Its points belong to the last of them.
  const weeks = new Map<LocalDate, LocalDate>()
  for (const date of days) if (date <= facts.today) weeks.set(startOfIsoWeek(date), date)
  for (const [monday, date] of weeks) for (const kind of weekly) await settle(kind, date, `${kind}:${monday}`, date)
  return gained
}

/** Every kind of aim as it stands on a day, whether the person set it or not. */
function standings(date: LocalDate, held: Awaited<ReturnType<typeof heldAims>>, facts: AimFacts): Aim[] {
  return AIM_KINDS.map((kind) => {
    const { period, area } = AIM_RULES[kind]
    const row = held.on(kind, heldOn(kind, date, facts.today))
    const active = row?.active === true
    const amount = row?.amount ?? null
    const standing = aimStanding(kind, amount, facts.day(date), facts.week(date))
    return { kind, period, area, active, amount, value: standing.value, target: standing.target, met: active && standing.met, xp: XP[period] }
  })
}

/** The aims of a person on a day. Reading them also settles the days just before: a night or steps may have come late, and energy is judged once its day is over. */
export async function listAims(userId: string, date: LocalDate, now: Date = new Date()): Promise<Aims> {
  assertNotInFuture(date, now)
  return db.transaction(async (tx) => {
    const held = await heldAims(tx, userId)
    const days = dateRange(addDays(date, -SETTLED_BACK_DAYS), date)
    const facts = await aimFacts(tx, userId, days[0]!, date, now)
    if (held.kinds.length > 0) await settleWith(userId, days, held, facts, tx)
    return { date, items: standings(date, held, facts) }
  })
}

/** Sets an aim from a day on, changes it, or puts it away. Sent again it changes nothing. */
export async function saveAim(userId: string, kind: AimKind, input: AimInput, now: Date = new Date()): Promise<Aims> {
  assertNotInFuture(input.date, now)
  // An aim that is put away may come without its number; one that is set never does.
  const problem = input.active || input.amount !== null ? aimAmountProblem(kind, input.amount) : null
  if (problem) throw new ApiError(422, 'validation_error', `This number will not do for the aim "${kind}".`, [{ path: 'amount', message: problem }])
  return db.transaction(async (tx) => {
    const values = { active: input.active, amount: input.amount }
    await tx
      .insert(aims)
      .values({ userId, kind, effectiveFrom: input.date, ...values })
      .onConflictDoUpdate({ target: [aims.userId, aims.kind, aims.effectiveFrom], set: values })
    const held = await heldAims(tx, userId)
    const facts = await aimFacts(tx, userId, input.date, input.date, now)
    await settleWith(userId, [input.date], held, facts, tx)
    return { date: input.date, items: standings(input.date, held, facts) }
  })
}

/** The hours a night is measured against on each day: those of the aim that held on it, when it was set. */
export async function sleepNeedOn(tx: Tx, userId: string): Promise<(date: LocalDate) => number | null> {
  const rows = await tx
    .select()
    .from(aims)
    .where(and(eq(aims.userId, userId), eq(aims.kind, 'sleep_hours')))
    .orderBy(asc(aims.effectiveFrom))
  return (date) => {
    const held = rows.findLast((row) => row.effectiveFrom <= date)
    return held?.active && held.amount !== null ? held.amount : null
  }
}
