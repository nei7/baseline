/** Reminders: what the person asked for, their devices, and which are due right now. */
import { type LocalDate, type PushSubscription, REMINDERS, type ReminderKind, type ReminderSettings, type Reminders, dayPlan, isOpenTask, localDateAt, minutesOf } from '@baseline/shared'
import { and, eq, exists, isNotNull, or, sql } from 'drizzle-orm'
import { db } from '../db/client'
import { pushDevices, reminderSettings, remindersSent, userProfiles, users } from '../db/schema'
import { ApiError } from '../http/errors'
import { throttle } from '../http/throttle'
import { getPlannerLayers, listPlanner } from '../planner/service'
import { getCheckin } from '../today/service'
import { canMail, mail } from './mail'
import { canSend, isPushService, push, pushKey } from './push'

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
async function sendTo(userId: string, kind: ReminderKind | 'test'): Promise<number> {
  const outcomes = await Promise.all((await devicesOf(userId)).map(async (device) => ({ endpoint: device.endpoint, outcome: await push(device, kind) })))
  for (const { endpoint, outcome } of outcomes) if (outcome === 'gone') await db.delete(pushDevices).where(eq(pushDevices.endpoint, endpoint))
  return outcomes.filter(({ outcome }) => outcome === 'sent').length
}

export async function sendTest(userId: string): Promise<number> {
  if (!canSend()) throw new ApiError(503, 'unavailable', 'This server has no keys for notifications.')
  return sendTo(userId, 'test')
}

/** The address of an account is not confirmed, so the button must not flood somebody else's mailbox. */
const testMailAllowed = throttle(5, 3_600_000)

export async function sendTestMail(userId: string): Promise<number> {
  if (!canMail()) throw new ApiError(503, 'unavailable', 'This server has no mailbox to send from.')
  if (!testMailAllowed(userId)) throw new ApiError(429, 'rate_limited', 'Too many test messages. Try again in an hour.')
  return (await mail(await addressOf(userId), 'test')) ? 1 : 0
}

// ---- what is due ------------------------------------------------------------------------------

/** After this long the moment has passed: a server that was down does not wake anybody late. */
const WINDOW_MINUTES = 30

/** Whether there is anything to be reminded of. An empty plan or a check-in already done stays quiet. */
async function isWorthIt(userId: string, kind: ReminderKind, date: LocalDate): Promise<boolean> {
  if (kind === 'checkin') return (await getCheckin(userId, date)) === null
  if (kind === 'workout') return (await getPlannerLayers(userId, date, date, date)).workouts.some((workout) => !workout.done)
  return dayPlan(await listPlanner(userId, date, date, false), date).some(({ item }) => item.kind === 'event' || isOpenTask(item))
}

/** Sends every reminder whose hour has come on the person's own clock. Called once a minute. */
export async function sendDueReminders(now: Date = new Date()): Promise<number> {
  if (!canSend() && !canMail()) return 0
  const people = await db
    .select({ settings: reminderSettings, email: users.email, timeZone: userProfiles.timeZone, dayStartHour: userProfiles.dayStartHour })
    .from(reminderSettings)
    .innerJoin(userProfiles, eq(userProfiles.userId, reminderSettings.userId))
    .innerJoin(users, eq(users.id, reminderSettings.userId))
    .where(
      and(
        or(isNotNull(reminderSettings.plan), isNotNull(reminderSettings.workout), isNotNull(reminderSettings.checkin)),
        // Somewhere to send it. Without one the day is not claimed either.
        or(
          canMail() ? eq(reminderSettings.mail, true) : undefined,
          canSend() ? exists(db.select({ one: sql`1` }).from(pushDevices).where(eq(pushDevices.userId, reminderSettings.userId))) : undefined
        )
      )
    )
  let sent = 0
  for (const { settings, email, timeZone, dayStartHour } of people) {
    const { userId } = settings
    const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(now)
    const date = localDateAt(now, timeZone, dayStartHour)
    for (const kind of REMINDERS) {
      const time = settings[kind]
      if (time === null) continue
      const late = minutesOf(clock) - minutesOf(time)
      if (late < 0 || late >= WINDOW_MINUTES) continue
      try {
        // Claimed before it is looked into: two servers, or two minutes, never send the same one.
        const [claimed] = await db.insert(remindersSent).values({ userId, kind, localDate: date }).onConflictDoNothing().returning({ kind: remindersSent.kind })
        if (!claimed || !(await isWorthIt(userId, kind, date))) continue
        const [devices, mailed] = await Promise.all([sendTo(userId, kind), settings.mail ? mail(email, kind) : false])
        sent += devices + (mailed ? 1 : 0)
      } catch (error) {
        // One person's trouble must not keep the others from theirs.
        console.error(`[reminders] ${kind} failed`, error)
      }
    }
  }
  return sent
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
