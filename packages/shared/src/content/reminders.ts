/**
 * Reminders the person can ask for, and their words. A notification is read on a locked screen,
 * maybe by somebody else: it says nothing about what is in the app, and never that something was
 * missed. The one exception is the name of a habit, for a person who asked for names.
 */
import type { NoticeAction } from '../domain/notices'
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
  checkin: { title: { pl: 'Jak minął dzień?' }, body: { pl: 'Jedno dotknięcie wystarczy.' }, url: '/?checkin=1' }
}

/** A habit at its own hour. Which habit, the notification does not say: the screen it opens does. */
export const HABIT_TEXT: ReminderText = { title: { pl: 'Pora na nawyk' }, body: { pl: 'Odhacz go tutaj albo zajrzyj do aplikacji.' }, url: '/' }

/**
 * Under the name of the habit, for a person who asked for names in notifications. The name is
 * then the title, and can be read on a locked screen: the switch says so before it is turned on.
 */
export const HABIT_NAMED_BODY: Localised = { pl: 'Pora na ten nawyk.' }

/** The review of the week is written. Not a word of what is in it. */
export const WEEK_TEXT: ReminderText = { title: { pl: 'Podsumowanie tygodnia' }, body: { pl: 'Jest gotowe. Zobacz, jak minął tydzień.' }, url: '/assistant/week' }

/** The buttons under a notification. */
export const NOTICE_BUTTONS: Record<NoticeAction, Localised> = {
  done: { pl: 'Zrobione' },
  minimal: { pl: 'Wersja mini' },
  skip: { pl: 'Pomiń dziś' },
  later: { pl: 'Za godzinę' },
  quiet: { pl: 'Nie dziś' }
}

/** Under every reminder sent by e-mail, before the address of the settings. */
export const MAIL_FOOTER: Localised = { pl: 'Ten mail przychodzi, bo w Baseline są włączone przypomnienia na maila. Wyłączysz je w Ustawieniach:' }

/** Sent by hand from the settings, to see that it works. */
export const TEST_TEXT: ReminderText = { title: { pl: 'Powiadomienia działają' }, body: { pl: 'Tak będą wyglądać przypomnienia.' }, url: '/settings' }
