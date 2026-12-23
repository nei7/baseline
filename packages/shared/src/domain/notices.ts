/**
 * What a notification lets a person do without opening the app. The server goes by these rules
 * when it sends one to a browser, the phone when it shows its own: it has them again in Dart.
 */
import type { Habit, HabitLogInput, TodayHabit } from '../schemas/habits'
import { isAtMost } from './habit-rules'
import { minutesOf } from './planner'

/**
 * plan, workout, checkin  the reminders of the day, each at the hour the person chose
 * habit                   a habit at its own hour
 * week                    the review of the week is written
 */
export const NOTICE_KINDS = ['plan', 'workout', 'checkin', 'habit', 'week'] as const
export type NoticeKind = (typeof NOTICE_KINDS)[number]

/**
 * done     the habit is kept
 * minimal  its smallest version is
 * skip     a day off from the habit: nothing is expected of this day
 * later    come back in an hour
 * quiet    not today
 */
export const NOTICE_ACTIONS = ['done', 'minimal', 'skip', 'later', 'quiet'] as const
export type NoticeAction = (typeof NOTICE_ACTIONS)[number]

/** What a reminder can be answered with where nothing in the app changes by it. */
export const REMINDER_ANSWERS = ['later', 'quiet'] as const
export type ReminderAnswer = (typeof REMINDER_ANSWERS)[number]

/** The buttons that write something into the day of a habit. */
export const HABIT_ANSWERS = ['done', 'minimal', 'skip'] as const
export type HabitAnswer = (typeof HABIT_ANSWERS)[number]
export const isHabitAnswer = (action: NoticeAction): action is HabitAnswer => (HABIT_ANSWERS as readonly string[]).includes(action)

/** Android shows this many buttons under a notification. Browsers show the first two, some none. */
export const MOST_ACTIONS = 3

/**
 * The buttons of a notification, the most useful first: where there is room for two, the first
 * two are shown. `minimal` says whether the habit has a smaller version to offer.
 */
export function noticeActions(kind: NoticeKind, { minimal }: { minimal: boolean } = { minimal: false }): NoticeAction[] {
  if (kind === 'week') return []
  if (kind !== 'habit') return ['later', 'quiet']
  return minimal ? ['done', 'minimal', 'later'] : ['done', 'later', 'skip']
}

/** Whether a habit has a smaller version that one touch can record. A limit has none. */
export function hasMinimal(habit: Pick<Habit, 'kind' | 'minimalTarget' | 'minimalLabel'>): boolean {
  return habit.kind !== 'limit' && (habit.minimalTarget !== null || habit.minimalLabel !== null)
}

/**
 * Whether a habit still waits on the day its item is of: it is expected, nothing final is logged,
 * and a habit of some times a week has not had its times yet. An amount logged in part still waits.
 * A habit whose rule asks for at most so much never waits: it is not done by doing something, and
 * the day says by itself how it went.
 */
export function habitWaits(item: Pick<TodayHabit, 'due' | 'log' | 'stats'> & { habit: Pick<Habit, 'schedule' | 'archivedAt'> & Partial<Pick<Habit, 'kind' | 'rule'>> }): boolean {
  if (item.habit.archivedAt !== null || !item.due || isAtMost(item.habit)) return false
  if (item.log !== null && item.log.status !== 'partial') return false
  const { schedule } = item.habit
  return schedule.type !== 'timesPerWeek' || item.stats.keptThisWeek < schedule.times
}

/**
 * What a button under a notification writes into the day of a habit; null when it writes nothing.
 * A notification can be hours old, and a button must never undo or lower what the person wrote in
 * the app since. So it works only on a habit that still waits, the smaller version only where
 * there is one, and a day off never takes away an amount logged in part.
 */
export function buttonLog(
  item: Pick<TodayHabit, 'due' | 'log' | 'stats'> & { habit: Pick<Habit, 'schedule' | 'archivedAt' | 'kind' | 'minimalTarget' | 'minimalLabel'> },
  answer: HabitAnswer
): HabitLogInput | null {
  if (!habitWaits(item)) return null
  if (answer === 'skip') return item.log === null ? { status: 'skipped' } : null
  if (answer === 'minimal') return hasMinimal(item.habit) ? { status: 'minimal' } : null
  return { status: 'done' }
}

/**
 * The buttons of a notification as the day stands when it is shown: none that could write nothing
 * (a day off after an amount logged in part), and no "in an hour" when `comesBack` says that hour
 * is past the end of the person's day. `item` is the habit's day, for a notification about a habit.
 */
export function buttonsNow(kind: NoticeKind, { item = null, comesBack }: { item?: Parameters<typeof buttonLog>[0] | null, comesBack: boolean }): NoticeAction[] {
  return noticeActions(kind, { minimal: item !== null && hasMinimal(item.habit) }).filter(
    (action) => (action !== 'later' || comesBack) && (item === null || !isHabitAnswer(action) || buttonLog(item, action) !== null)
  )
}

/** A reminder put off comes back after this long. */
export const LATER_MINUTES = 60

/**
 * The hour a reminder put off at `clock` comes back at, as `HH:MM`. null when that would be past
 * the end of the person's day, which starts at `dayStartHour`: tomorrow has its own reminders.
 */
export function laterAt(clock: string, dayStartHour: number): string | null {
  const now = minutesOf(clock)
  const intoDay = (now - dayStartHour * 60 + 1440) % 1440
  if (intoDay + LATER_MINUTES >= 1440) return null
  const minutes = (now + LATER_MINUTES) % 1440
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** How far into the person's day an hour is, in minutes: 01:00 of a day that starts at 4 is late, not early. */
export function intoDay(time: string, dayStartHour: number): number {
  return (minutesOf(time) - dayStartHour * 60 + 1440) % 1440
}
