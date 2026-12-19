/**
 * Reminders the person can ask for, and their words. A notification is read on a locked screen,
 * maybe by somebody else: it says nothing about what is in the app, and never that something was
 * missed.
 */
import type { Localised } from './habit-library'

/**
 * plan     in the morning, when the day has something in the plan
 * workout  on a day the active plan has a workout for, when none was done yet
 * checkin  in the evening, when the day has no check-in yet
 */
export const REMINDERS = ['plan', 'workout', 'checkin'] as const
export type ReminderKind = (typeof REMINDERS)[number]

export interface ReminderText {
  title: Localised
  body: Localised
  /** The screen it opens. */
  url: string
}

export const REMINDER_TEXTS: Record<ReminderKind, ReminderText> = {
  plan: { title: { pl: 'Dzień dobry' }, body: { pl: 'W planie na dziś coś jest. Zobacz, od czego zacząć.' }, url: '/plan' },
  workout: { title: { pl: 'Trening z planu' }, body: { pl: 'Jeśli dziś pasuje, wszystko jest przygotowane.' }, url: '/training' },
  checkin: { title: { pl: 'Jak minął dzień?' }, body: { pl: 'Jedno dotknięcie wystarczy.' }, url: '/' }
}

/** Under every reminder sent by e-mail, before the address of the settings. */
export const MAIL_FOOTER: Localised = { pl: 'Ten mail przychodzi, bo w Baseline są włączone przypomnienia na maila. Wyłączysz je w Ustawieniach:' }

/** Sent by hand from the settings, to see that it works. */
export const TEST_TEXT: ReminderText = { title: { pl: 'Powiadomienia działają' }, body: { pl: 'Tak będą wyglądać przypomnienia.' }, url: '/settings' }
