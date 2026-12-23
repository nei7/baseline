/**
 * Beginnings of rules for a habit that keeps itself: a name and a rule each, offered at the top of
 * the form so that nobody starts from an empty one. The numbers are there to be changed.
 *
 * A name says what the rule counts and nothing more. What such a habit does for a person would be
 * a claim, and claims belong to the habit library, each with its source (see CLAUDE.md).
 */
import type { HabitRule } from '../schemas/habits'
import type { Localised } from './habit-library'

export interface HabitRulePreset {
  id: string
  name: Localised
  /** A rule of a yes/no habit: every condition says how much. */
  rule: HabitRule
}

export const HABIT_RULE_PRESETS: readonly HabitRulePreset[] = [
  { id: 'phone-day', name: { pl: 'Telefon do 2 godzin dziennie' }, rule: { weekly: false, all: [{ of: 'screen_minutes', most: 120 }] } },
  { id: 'phone-before-sleep', name: { pl: 'Telefon odłożony przed snem' }, rule: { weekly: false, all: [{ of: 'screen_minutes', near: 'bedtime', within: 60, most: 10 }] } },
  { id: 'coding-morning', name: { pl: 'Kodowanie przed południem' }, rule: { weekly: false, all: [{ of: 'coding_minutes', from: 6, to: 12, least: 60 }] } },
  { id: 'focus', name: { pl: 'Godzina skupienia' }, rule: { weekly: false, all: [{ of: 'focus_minutes', least: 60 }] } },
  { id: 'workouts-week', name: { pl: '3 treningi w tygodniu' }, rule: { weekly: true, all: [{ of: 'workouts', least: 3 }] } },
  { id: 'steps', name: { pl: '8000 kroków dziennie' }, rule: { weekly: false, all: [{ of: 'steps', least: 8000 }] } },
  { id: 'sleep', name: { pl: '7 godzin snu' }, rule: { weekly: false, all: [{ of: 'sleep_hours', least: 7 }] } },
  { id: 'journal', name: { pl: 'Wpis w dzienniku' }, rule: { weekly: false, all: [{ of: 'journal', least: 1 }] } },
  { id: 'food-logged', name: { pl: 'Zapisane posiłki' }, rule: { weekly: false, all: [{ of: 'food_logged', least: 1 }] } }
]
