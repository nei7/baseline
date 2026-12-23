/** Reminders: what the person asked for, their devices, which are due right now, and what was answered to them. */
import {
  HABIT_NAMED_BODY,
  HABIT_TEXT,
  type HabitReminders,
  LATER_MINUTES,
  type LocalDate,
  type PushSubscription,
  REMINDERS,
  REMINDER_TEXTS,
  type ReminderAnswerInput,
  type ReminderKind,
  type ReminderSettings,
  type Reminders,
  TEST_TEXT,
  type TodayHabit,
  WEEK_TEXT,
  buttonLog,
  buttonsNow,
  dayPlan,
  habitWaits,
  isHabitAnswer,
  isOpenTask,
  laterAt,
  localDateAt,
  minutesOf
} from '@baseline/shared'
import { and, eq, exists, isNotNull, isNull, lte, or, sql } from 'drizzle-orm'
import { db } from '../db/client'
import { habits, pushDevices, reminderSettings, remindersSent, userProfiles, users } from '../db/schema'
import { assertNotInFuture, getTodayHabits, logHabit } from '../habits/service'
import { ApiError } from '../http/errors'
import { throttle } from '../http/throttle'
import { getPlannerLayers, listPlanner } from '../planner/service'
import { getCheckin } from '../today/service'
import { canMail, mail } from './mail'
import { type Notice, canSend, isPushService, push, pushKey } from './push'

const devicesOf = (userId: string) => db.select().from(pushDevices).where(eq(pushDevices.userId, userId))

async function addressOf(userId: string): Promise<string> {
  const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId))
  return user!.email
}

export async function getReminders(userId: string): Promise<Reminders> {
  const [[row], devices, address] = await Promise.all([db.select().from(reminderSettings).where(eq(reminderSettings.userId, userId)), devicesOf(userId), addressOf(userId)])
  return {
    publicKey: pushKey(),
    settings: { plan: row?.plan ?? null, workout: row?.workout ?? null, checkin: row?.checkin ?? null },
    habits: { on: row?.habits ?? false, names: row?.names ?? false },
    devices: devices.length,
    mail: canMail() ? { address, on: row?.mail ?? false } : null
  }
}

export async function saveReminders(userId: string, settings: ReminderSettings): Promise<Reminders> {
  await db.insert(reminderSettings).values({ userId, ...settings }).onConflictDoUpdate({ target: reminderSettings.userId, set: settings })
  return getReminders(userId)
}

/** Switches the e-mails on or off. The hours are shared with the notifications. */
export async function saveMail(userId: string, on: boolean): Promise<Reminders> {
  await db.insert(reminderSettings).values({ userId, mail: on }).onConflictDoUpdate({ target: reminderSettings.userId, set: { mail: on } })
  return getReminders(userId)
}

/** Habits at their own hours, and whether their names may be read on a locked screen. Apart from the hours, like the mail. */
export async function saveHabitReminders(userId: string, { on, names }: HabitReminders): Promise<Reminders> {
  const values = { habits: on, names }
  await db.insert(reminderSettings).values({ userId, ...values }).onConflictDoUpdate({ target: reminderSettings.userId, set: values })
  return getReminders(userId)
}

/** Adds the browser the person is using. One that somebody else used before is theirs no more. */
export async function addDevice(userId: string, { endpoint, keys }: PushSubscription): Promise<Reminders> {
  if (!isPushService(endpoint)) throw new ApiError(422, 'validation_error', 'This is not the address of a known push service.', [{ path: 'endpoint', message: 'Unknown push service' }])
  const values = { userId, ...keys }
  await db.insert(pushDevices).values({ endpoint, ...values }).onConflictDoUpdate({ target: pushDevices.endpoint, set: values })
  return getReminders(userId)
}

export async function removeDevice(userId: string, endpoint: string): Promise<Reminders> {
  await db.delete(pushDevices).where(and(eq(pushDevices.endpoint, endpoint), eq(pushDevices.userId, userId)))
  return getReminders(userId)
}

/** Sends to every device of the person and forgets the ones that are gone. Answers with how many took it. */
export async function notify(userId: string, notice: Notice): Promise<number> {
  if (!canSend()) return 0
  const outcomes = await Promise.all((await devicesOf(userId)).map(async (device) => ({ endpoint: device.endpoint, outcome: await push(device, notice) })))
  for (const { endpoint, outcome } of outcomes) if (outcome === 'gone') await db.delete(pushDevices).where(eq(pushDevices.endpoint, endpoint))
  return outcomes.filter(({ outcome }) => outcome === 'sent').length
}

export async function sendTest(userId: string): Promise<number> {
  if (!canSend()) throw new ApiError(503, 'unavailable', 'This server has no keys for notifications.')
  return notify(userId, { text: TEST_TEXT, tag: 'test' })
}

/** The address of an account is not confirmed, so the button must not flood somebody else's mailbox. */
const testMailAllowed = throttle(5, 3_600_000)

export async function sendTestMail(userId: string): Promise<number> {
  if (!canMail()) throw new ApiError(503, 'unavailable', 'This server has no mailbox to send from.')
  if (!testMailAllowed(userId)) throw new ApiError(429, 'rate_limited', 'Too many test messages. Try again in an hour.')
  return (await mail(await addressOf(userId), 'test')) ? 1 : 0
}

// ---- what a notification says -----------------------------------------------------------------

/** `comesBack`: an hour from now is still the same day of the person, so "in an hour" can be offered. */
const reminderNotice = (kind: ReminderKind, date: LocalDate, comesBack: boolean): Notice => ({ text: REMINDER_TEXTS[kind], tag: kind, actions: buttonsNow(kind, { comesBack }), about: { kind, date } })

/** The name of the habit is in it only for a person who asked for names. The id in the address says nothing to anybody else. */
function habitNotice(item: TodayHabit, date: LocalDate, names: boolean, comesBack: boolean): Notice {
  const { habit } = item
  const url = `/?habit=${habit.id}`
  return {
    text: names ? { title: { pl: habit.name }, body: HABIT_NAMED_BODY, url } : { ...HABIT_TEXT, url },
    tag: `habit:${habit.id}`,
    actions: buttonsNow('habit', { item, comesBack }),
    about: { kind: 'habit', date, habitId: habit.id }
  }
}

/** The review of the week that began on `monday` is written. */
export const weekNotice = (monday: LocalDate): Notice => ({ text: { ...WEEK_TEXT, url: `${WEEK_TEXT.url}/${monday}` }, tag: 'week', about: { kind: 'week', date: monday } })

// ---- what is due ------------------------------------------------------------------------------

/** After this long the moment has passed: a server that was down does not wake anybody late. */
const WINDOW_MINUTES = 30

/** The row of a habit among the reminders sent. */
const habitRow = (habitId: string): string => `habit:${habitId}`

const clockAt = (now: Date, timeZone: string): string => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(now)

/** Whether there is anything to be reminded of. An empty plan or a check-in already done stays quiet. */
async function isWorthIt(userId: string, kind: ReminderKind, date: LocalDate): Promise<boolean> {
  if (kind === 'checkin') return (await getCheckin(userId, date)) === null
  if (kind === 'workout') return (await getPlannerLayers(userId, date, date, date)).workouts.some((workout) => !workout.done)
  return dayPlan(await listPlanner(userId, date, date, false), date).some(({ item }) => item.kind === 'event' || isOpenTask(item))
}

/** The habit as it stands on a day, when it still waits there; null for one that is kept, off or gone. */
async function waitingHabit(userId: string, habitId: string, date: LocalDate): Promise<TodayHabit | null> {
  const item = (await getTodayHabits(userId, date)).find(({ habit }) => habit.id === habitId)
  return item && habitWaits(item) ? item : null
}

const wasSent = async (userId: string, kind: string, date: LocalDate): Promise<boolean> =>
  (await db.select({ kind: remindersSent.kind }).from(remindersSent).where(and(eq(remindersSent.userId, userId), eq(remindersSent.kind, kind), eq(remindersSent.localDate, date)))).length > 0

/** Takes the reminder of a day for this server: two servers, or two minutes, never send the same one. */
async function claim(userId: string, kind: string, date: LocalDate): Promise<boolean> {
  const [claimed] = await db.insert(remindersSent).values({ userId, kind, localDate: date }).onConflictDoNothing().returning({ kind: remindersSent.kind })
  return claimed !== undefined
}

/**
 * Sends the reminders a person put off whose hour has come. They go to the devices alone: the
 * buttons that put them off are there, and an e-mail has none.
 */
async function sendPutOff(now: Date): Promise<number> {
  const waiting = await db
    .select({ row: remindersSent, names: reminderSettings.names, timeZone: userProfiles.timeZone, dayStartHour: userProfiles.dayStartHour })
    .from(remindersSent)
    .innerJoin(userProfiles, eq(userProfiles.userId, remindersSent.userId))
    .leftJoin(reminderSettings, eq(reminderSettings.userId, remindersSent.userId))
    .where(lte(remindersSent.againAt, now))
  let sent = 0
  for (const { row, names, timeZone, dayStartHour } of waiting) {
    const { userId, kind, localDate: date } = row
    try {
      const mine = and(eq(remindersSent.userId, userId), eq(remindersSent.kind, kind), eq(remindersSent.localDate, date))
      const [taken] = await db
        .update(remindersSent)
        .set({ againAt: null })
        .where(and(mine, lte(remindersSent.againAt, now)))
        .returning({ kind: remindersSent.kind })
      // Another server has it, the moment has passed, or the day it was of is over.
      if (!taken || now.getTime() - row.againAt!.getTime() >= WINDOW_MINUTES * 60_000 || localDateAt(now, timeZone, dayStartHour) !== date) continue
      const comesBack = laterAt(clockAt(now, timeZone), dayStartHour) !== null
      if (kind.startsWith('habit:')) {
        const habit = await waitingHabit(userId, kind.slice('habit:'.length), date)
        if (habit) sent += await notify(userId, habitNotice(habit, date, names ?? false, comesBack))
      } else if ((REMINDERS as readonly string[]).includes(kind) && (await isWorthIt(userId, kind as ReminderKind, date))) {
        sent += await notify(userId, reminderNotice(kind as ReminderKind, date, comesBack))
      }
    } catch (error) {
      console.error(`[reminders] ${kind.split(':')[0]} put off failed`, error)
    }
  }
  return sent
}

/** Sends every reminder whose hour has come on the person's own clock. Called once a minute. */
export async function sendDueReminders(now: Date = new Date()): Promise<number> {
  if (!canSend() && !canMail()) return 0
  const hasDevice = exists(db.select({ one: sql`1` }).from(pushDevices).where(eq(pushDevices.userId, reminderSettings.userId)))
  const people = await db
    .select({ settings: reminderSettings, email: users.email, timeZone: userProfiles.timeZone, dayStartHour: userProfiles.dayStartHour })
    .from(reminderSettings)
    .innerJoin(userProfiles, eq(userProfiles.userId, reminderSettings.userId))
    .innerJoin(users, eq(users.id, reminderSettings.userId))
    .where(
      or(
        and(
          or(isNotNull(reminderSettings.plan), isNotNull(reminderSettings.workout), isNotNull(reminderSettings.checkin)),
          // Somewhere to send it. Without one the day is not claimed either.
          or(canMail() ? eq(reminderSettings.mail, true) : undefined, canSend() ? hasDevice : undefined)
        ),
        // Habits go to devices alone: an e-mail for each of them would be too many.
        canSend() ? and(eq(reminderSettings.habits, true), hasDevice) : undefined
      )
    )
  let sent = canSend() ? await sendPutOff(now) : 0
  for (const { settings, email, timeZone, dayStartHour } of people) {
    const { userId } = settings
    const clock = clockAt(now, timeZone)
    const date = localDateAt(now, timeZone, dayStartHour)
    const comesBack = laterAt(clock, dayStartHour) !== null
    const isDue = (time: string): boolean => {
      const late = minutesOf(clock) - minutesOf(time)
      return late >= 0 && late < WINDOW_MINUTES
    }
    for (const kind of REMINDERS) {
      const time = settings[kind]
      if (time === null || !isDue(time)) continue
      try {
        // Looked into before it is claimed: a plan filled in a few minutes after the hour is still reminded of.
        if ((await wasSent(userId, kind, date)) || !(await isWorthIt(userId, kind, date)) || !(await claim(userId, kind, date))) continue
        const [devices, mailed] = await Promise.all([notify(userId, reminderNotice(kind, date, comesBack)), settings.mail ? mail(email, kind) : false])
        sent += devices + (mailed ? 1 : 0)
      } catch (error) {
        // One person's trouble must not keep the others from theirs.
        console.error(`[reminders] ${kind} failed`, error)
      }
    }
    if (!settings.habits || !canSend()) continue
    try {
      const timed = await db
        .select({ id: habits.id, time: habits.time })
        .from(habits)
        .where(and(eq(habits.userId, userId), isNotNull(habits.time), isNull(habits.archivedAt), isNull(habits.deletedAt)))
      for (const { id, time } of timed) {
        if (!isDue(time!) || (await wasSent(userId, habitRow(id), date))) continue
        const habit = await waitingHabit(userId, id, date)
        if (habit && (await claim(userId, habitRow(id), date))) sent += await notify(userId, habitNotice(habit, date, settings.names, comesBack))
      }
    } catch (error) {
      console.error('[reminders] habits failed', error)
    }
  }
  return sent
}

// ---- what the person answered -----------------------------------------------------------------

/**
 * Takes the answer from a button of a reminder. `later`: it comes back in an hour, when the day it
 * was of is still going on then; an answer given twice keeps the first hour. `quiet`: nothing more
 * of it today. `done`, `minimal`, `skip`: the day of the habit is written, by the same service as
 * anywhere else, unless it has moved on since the notification came (`buttonLog`). Answers with
 * the moment the reminder comes back at, or null.
 */
export async function answerReminder(userId: string, input: ReminderAnswerInput, now: Date = new Date()): Promise<Date | null> {
  assertNotInFuture(input.date, now)
  if (input.habitId !== null) {
    const [own] = await db
      .select({ id: habits.id })
      .from(habits)
      .where(and(eq(habits.userId, userId), eq(habits.id, input.habitId), isNull(habits.deletedAt)))
    if (!own) throw new ApiError(404, 'not_found', 'No habit with this id.')
  }
  const kind = input.habitId === null ? input.kind : habitRow(input.habitId)
  if (input.habitId !== null && isHabitAnswer(input.answer)) {
    const item = (await getTodayHabits(userId, input.date)).find(({ habit }) => habit.id === input.habitId)
    const log = item ? buttonLog(item, input.answer) : null
    if (log) await logHabit(userId, input.habitId, input.date, log)
    // Dealt with, or already written otherwise: either way it does not come back.
    await db
      .update(remindersSent)
      .set({ againAt: null })
      .where(and(eq(remindersSent.userId, userId), eq(remindersSent.kind, kind), eq(remindersSent.localDate, input.date)))
    return null
  }
  let againAt: Date | null = null
  if (input.answer === 'later') {
    const [profile] = await db.select({ timeZone: userProfiles.timeZone, dayStartHour: userProfiles.dayStartHour }).from(userProfiles).where(eq(userProfiles.userId, userId))
    // Only a reminder of the day that is still going on comes back, and only within that day.
    if (profile && localDateAt(now, profile.timeZone, profile.dayStartHour) === input.date && laterAt(clockAt(now, profile.timeZone), profile.dayStartHour) !== null) {
      againAt = new Date(now.getTime() + LATER_MINUTES * 60_000)
    }
  }
  const [row] = await db
    .insert(remindersSent)
    .values({ userId, kind, localDate: input.date, againAt })
    .onConflictDoUpdate({
      target: [remindersSent.userId, remindersSent.kind, remindersSent.localDate],
      set: { againAt: input.answer === 'later' ? sql`coalesce(${remindersSent.againAt}, ${againAt ? againAt.toISOString() : null}::timestamptz)` : null }
    })
    .returning({ againAt: remindersSent.againAt })
  return row?.againAt ?? null
}

/** Looks every minute for what is due, for as long as the server runs. */
export function startReminders(): () => void {
  if (!canSend() && !canMail()) return () => undefined
  let busy = false
  const timer = setInterval(() => {
    if (busy) return
    busy = true
    void sendDueReminders()
      .catch((error: unknown) => console.error('[reminders] a round failed', error))
      .finally(() => {
        busy = false
      })
  }, 60_000)
  return () => clearInterval(timer)
}
