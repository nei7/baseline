/**
 * The review of a week: what the app counted, day by day, and the words the model puts to it. The
 * numbers on the page come from here, never from the model. Written on a button, or by itself on
 * Monday for a person who asked for that (`weekly.ts`).
 */
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import {
  type AssistantAllow,
  type LocalDate,
  type WeekFacts,
  type WeekText,
  WeekTextSchema,
  type WeekTimeText,
  WeekTimeTextSchema,
  addDays,
  areasOf,
  localDateAt,
  mentionsSelfHarm,
  startOfIsoWeek
} from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { config } from '../config'
import { db } from '../db/client'
import { assistantSummaries, userProfiles } from '../db/schema'
import { ApiError } from '../http/errors'
import { countRecords, getTrainingSummary } from '../training/service'
import { FALLBACK, claude } from './claude'
import { assertReady } from './consent'
import { hasFacts, isDoneBy, readPeriod } from './facts'
import { WEEK_INSTRUCTIONS, WEEK_TIME_INSTRUCTIONS } from './prompt'
import { readWeekTime } from './time'
import { modelProblem, recordUsage } from './usage'

/** Room for the model's reasoning as well as the review. */
const MAX_TOKENS = 16_000

/** The most the page has room for; the instructions ask for less. */
const LIMITS = { headline: 140, overview: 1200, section: 900, line: 300, lines: 5 }

/**
 * Whether the week that ends on `to` is over for the person: `to` is its Sunday and their own
 * today is a later day. Without a profile nobody knows what day it is for them.
 */
async function isOver(userId: string, to: LocalDate, now: Date): Promise<boolean> {
  if (to !== addDays(startOfIsoWeek(to), 6)) return false
  const [profile] = await db.select({ timeZone: userProfiles.timeZone, dayStartHour: userProfiles.dayStartHour }).from(userProfiles).where(eq(userProfiles.userId, userId))
  return profile !== undefined && localDateAt(now, profile.timeZone, profile.dayStartHour) > to
}

/**
 * What the app counted from the Monday to `to`, with the week before next to it, and the words of
 * the person the model reads with it. Only what the person allowed is read at all.
 */
export async function readWeek(userId: string, monday: LocalDate, to: LocalDate, allow: AssistantAllow, over: boolean) {
  const [period, before, training, records] = await Promise.all([
    readPeriod(userId, monday, to, allow, over),
    readPeriod(userId, addDays(monday, -7), addDays(monday, -1), allow, true),
    allow.training ? getTrainingSummary(userId, monday, 1) : null,
    allow.training ? countRecords(userId, monday, to) : 0
  ])
  // After the others and not among them: it asks the database a good deal by itself.
  const time = await readWeekTime(userId, monday, to, allow)
  const { facts: totals } = period
  const tasks = period.plan.filter((item) => item.kind === 'task')
  const done = tasks.filter((task) => isDoneBy(task, to))
  const finished = period.workouts.filter((workout) => workout.finishedAt !== null).sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))
  const days = [...period.checkins].sort((a, b) => (a.date < b.date ? -1 : 1))

  const facts: WeekFacts = {
    from: monday,
    to,
    over,
    habits: totals.habits && {
      ...totals.habits,
      each: period.habits.map(({ habit, kept, expected, days: marks }) => ({ id: habit.id, name: habit.name, area: habit.area, kept, expected, days: marks }))
    },
    tasks: totals.tasks,
    training: totals.training && {
      ...totals.training,
      // By whole muscles: the review says how much there was, not where in a muscle.
      muscles: (training?.weeks[0]?.muscles ?? []).map(({ muscle, sets }) => ({ muscle, sets })),
      records,
      sessions: finished.map(({ date, name, sets, volumeKg }) => ({ date, name, sets, volumeKg: Math.round(volumeKg) }))
    },
    weight: totals.weight,
    nutrition: totals.nutrition && { ...totals.nutrition, days: period.diary.map(({ date, kcal, proteinG }) => ({ date, kcal: Math.round(kcal), proteinG: Math.round(proteinG) })) },
    sleep: totals.sleep && period.sleep && { nights: period.sleep.nights, hours: totals.sleep.hours, usual: totals.sleep.usual },
    steps: totals.steps && { days: period.steps.map(({ date, total }) => ({ date, steps: total })), perDay: totals.steps.perDay },
    mood: totals.mood && {
      days: days.map(({ date, mood, energy, stress }) => ({ date, mood, energy, stress })),
      mood: totals.mood.mood,
      energy: totals.mood.energy,
      stress: totals.mood.stress,
      sleepHours: totals.mood.sleepHours
    },
    journal: totals.journal,
    before: hasFacts(before.facts) ? before.facts : null,
    // The phone and coding are here only in a week that has numbers of them: every other week reads as it did before the app knew of them.
    ...(time ? { time } : {})
  }

  const notes = days.map(({ date, note }) => ({ date, note })).filter(({ note }) => note)
  const journal = period.journal.map(({ date, kind, body, answers }) => ({ date, kind, text: [body, ...Object.values(answers)].filter(Boolean).join('\n').slice(0, 800) }))
  /** What goes to the model next to the numbers: the person's own words. */
  const words = {
    tasksDone: done.map((task) => task.title).slice(0, 30),
    tasksOpen: tasks.filter((task) => !done.includes(task)).map((task) => task.title).slice(0, 15),
    notes,
    journal
  }
  const crisis = [...notes.map(({ note }) => note ?? ''), ...journal.map(({ text }) => text)].some(mentionsSelfHarm)
  return { facts, period: totals, words, crisis }
}

/** Whether the week has anything to write about. The week before does not count. */
const hasWeek = ({ from, to, over, before, ...parts }: WeekFacts): boolean => from <= to && Object.values(parts).some((part) => part !== null)

const few = (lines: string[]): string[] =>
  lines
    .map((line) => line.trim().slice(0, LIMITS.line))
    .filter(Boolean)
    .slice(0, LIMITS.lines)

/** The words of a review, with the paragraph about the phone and coding in a week that was asked for one. */
type Written = WeekText | WeekTimeText

/** What the model is held to: a week with numbers of the phone or of coding is asked for one paragraph more. */
const textFor = (facts: WeekFacts) => (facts.time ? WeekTimeTextSchema : WeekTextSchema)

/** The words as the page takes them: one paragraph for each part that has numbers, in a fixed order, and nothing longer than there is room for. */
function tidy(written: Written, facts: WeekFacts): Written {
  const time = facts.time && 'time' in written ? written.time.trim().slice(0, LIMITS.section) : ''
  return {
    headline: written.headline.trim().slice(0, LIMITS.headline),
    overview: written.overview.trim().slice(0, LIMITS.overview),
    // A paragraph stays only where the page has numbers for it to stand on, one for each part, in the order of the page.
    sections: areasOf(facts).flatMap((area) => {
      const text = written.sections.find((section) => section.area === area)?.text.trim().slice(0, LIMITS.section)
      return text ? [{ area, text }] : []
    }),
    good: few(written.good),
    noticed: few(written.noticed),
    suggestions: few(written.suggestions),
    // The same holds for the paragraph about the phone and coding, which is no section: the areas of a page are a closed list.
    ...(time ? { time } : {})
  }
}

/** The review in an answer that ended by itself; null when it is not what was asked for. */
function reviewIn(message: BetaMessage, asked: ReturnType<typeof textFor>): Written | null {
  if (message.stop_reason !== 'end_turn') return null
  try {
    return asked.parse(JSON.parse(message.content.map((block) => (block.type === 'text' ? block.text : '')).join('')))
  } catch {
    return null
  }
}

/**
 * Writes the review of the week `date` is in, up to that day, in place of an earlier one, and its
 * short form next to it for the card of the week. `over` says the week is finished; left out, the
 * clock of the person decides.
 */
export async function writeWeek(userId: string, date: LocalDate, now: Date = new Date(), over?: boolean): Promise<typeof assistantSummaries.$inferSelect> {
  const allow = await assertReady(userId, now)
  const monday = startOfIsoWeek(date)
  const week = await readWeek(userId, monday, date, allow, over ?? (await isOver(userId, date, now)))
  if (!hasWeek(week.facts)) throw new ApiError(409, 'conflict', 'There is nothing to write about yet.')

  // The numbers as the page has them, only without the ids of habits, and the person's words.
  const { facts } = week
  const asked = textFor(facts)
  const data = { ...facts, habits: facts.habits && { ...facts.habits, each: facts.habits.each.map(({ id: _, ...habit }) => habit) }, ...week.words }
  // An answer that was cut short costs as much: it is written down before it is looked into.
  let message: BetaMessage
  try {
    message = await claude().beta.messages.create({
      ...FALLBACK,
      betas: [...FALLBACK.betas],
      model: config.assistant.summaryModel,
      max_tokens: MAX_TOKENS,
      output_config: { effort: 'medium', format: betaZodOutputFormat(asked) },
      // The instructions say more only in a week that has those numbers, so that every other week is asked for as before.
      system: facts.time ? `${WEEK_INSTRUCTIONS}\n\n${WEEK_TIME_INSTRUCTIONS}` : WEEK_INSTRUCTIONS,
      messages: [{ role: 'user', content: JSON.stringify(data) }]
    })
  } catch (error) {
    throw modelProblem(error)
  }
  await recordUsage(userId, 'summary', message)
  const written = reviewIn(message, asked)
  if (!written) {
    console.warn(`[assistant] the model wrote no review of the week (${message.stop_reason ?? 'no reason given'})`)
    throw new ApiError(503, 'unavailable', 'The model did not write a review.')
  }

  const text = tidy(written, facts)
  const values = {
    // The card of the week has room for a few lines.
    text: { headline: text.headline, good: text.good.slice(0, 3), noticed: text.noticed.slice(0, 3), suggestions: text.suggestions.slice(0, 3) },
    facts: week.period,
    detail: { text, facts, crisis: week.crisis }
  }
  const [row] = await db
    .insert(assistantSummaries)
    .values({ userId, kind: 'week', periodStart: monday, ...values })
    .onConflictDoUpdate({ target: [assistantSummaries.userId, assistantSummaries.kind, assistantSummaries.periodStart], set: values })
    .returning()
  if (!row) throw new ApiError(500, 'internal_error', 'The review was not saved.')
  return row
}

