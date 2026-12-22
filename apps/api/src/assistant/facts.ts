/** What the app counted for some days: the numbers of a summary, and what the assistant reads about a period. */
import { type AssistantAllow, type Checkin, type LocalDate, type PeriodFacts, USUAL_WINDOW_DAYS, type UsualRange, addDays, sleepHoursOf, usualRange, weeklyRate, weightTrend } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { listMeasurements } from '../body/service'
import { db } from '../db/client'
import { trackers } from '../db/schema'
import { getHabitsBetween } from '../habits/service'
import { listJournal } from '../mind/service'
import { countedNights } from '../nights/counted'
import { getTargets, listDiaryDays } from '../nutrition/service'
import { listPlanner } from '../planner/service'
import { listSteps } from '../signals/service'
import { listCheckins } from '../today/service'
import { listWorkouts } from '../training/service'

export const round = (value: number, digits = 1): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** The mean of what was answered; null when nothing was. */
export function mean(values: (number | null)[], digits = 1): number | null {
  const known = values.filter((value) => value !== null)
  return known.length === 0 ? null : round(known.reduce((sum, value) => sum + value, 0) / known.length, digits)
}

/** Whether a task was done by the end of a day. */
export const isDoneBy = (task: { doneDate: LocalDate | null }, day: LocalDate): boolean => task.doneDate !== null && task.doneDate <= day

export interface SleepRead {
  /** The night that counts on each day, by the day of waking up. */
  nights: { date: LocalDate, hours: number }[]
  usual: UsualRange | null
}

/**
 * The nights that count between two days, and between which hours most nights of the four weeks
 * before lay. A night is compared only with nights of the same device, or of devices the person
 * joined into one: when the days were measured by more than one of those, nothing is called usual.
 */
async function readSleep(userId: string, from: LocalDate, to: LocalDate): Promise<SleepRead> {
  const [counted, known] = await Promise.all([
    countedNights(db, userId, addDays(from, -USUAL_WINDOW_DAYS), to),
    db.select({ id: trackers.id, joinedTo: trackers.joinedTo }).from(trackers).where(eq(trackers.userId, userId))
  ])
  const leader = new Map(known.map(({ id, joinedTo }) => [id, joinedTo ?? id]))
  const values = counted.map((night) => ({ date: night.localDate, tracker: leader.get(night.trackerId) ?? night.trackerId, value: sleepHoursOf(night) }))
  const nights = values.filter((night) => night.date >= from)
  const lines = [...new Set(nights.map((night) => night.tracker))]
  const usual = lines.length === 1 ? usualRange(values, { date: from, tracker: lines[0]! }) : null
  return { nights: nights.map(({ date, value }) => ({ date, hours: value })), usual: usual && { low: round(usual.low), high: round(usual.high) } }
}

/**
 * The facts of the days from `from` to `to`, together with the rows behind them. Only what the
 * person allowed is read at all; the rest is null, and so is a part with nothing in it. `over`:
 * the last day is over too, so habits are expected on it like on the others.
 */
export async function readPeriod(userId: string, from: LocalDate, to: LocalDate, allow: AssistantAllow, over = false) {
  const [habits, plan, workouts, weighings, diary, targets, checkins, journal, sleep, steps] = await Promise.all([
    allow.habits ? getHabitsBetween(userId, from, to, over) : [],
    allow.plan ? listPlanner(userId, from, to, false) : [],
    allow.training ? listWorkouts(userId, from, to) : [],
    // The trend needs a run-up before the first day to mean anything.
    allow.training || allow.nutrition ? listMeasurements(userId, 'weight', addDays(from, -60), to) : [],
    allow.nutrition ? listDiaryDays(userId, from, to) : [],
    allow.nutrition ? getTargets(userId, to) : null,
    allow.mood ? listCheckins(userId, from, to) : [],
    allow.journal ? listJournal(userId, from, to) : [],
    allow.body ? readSleep(userId, from, to) : null,
    allow.body ? listSteps(userId, from, to) : []
  ])

  const tasks = plan.filter((item) => item.kind === 'task')
  const finished = workouts.filter((workout) => workout.finishedAt !== null)
  const trend = weightTrend(weighings)
  const weight = trend.at(-1)
  const rate = weeklyRate(trend, to)
  const answered = (pick: (checkin: Checkin) => number | null) => mean(checkins.map(pick))

  const facts: PeriodFacts = {
    from,
    to,
    habits: habits.length > 0 ? { kept: habits.reduce((sum, habit) => sum + habit.kept, 0), expected: habits.reduce((sum, habit) => sum + habit.expected, 0) } : null,
    // A task ticked off after the last day was still open on it.
    tasks: tasks.length > 0 ? { done: tasks.filter((task) => isDoneBy(task, to)).length, open: tasks.filter((task) => !isDoneBy(task, to)).length } : null,
    training:
      finished.length > 0
        ? { workouts: finished.length, sets: finished.reduce((sum, workout) => sum + workout.sets, 0), volumeKg: Math.round(finished.reduce((sum, workout) => sum + workout.volumeKg, 0)) }
        : null,
    weight: weight && weight.date >= from ? { trendKg: round(weight.trend), perWeekKg: rate ? round(rate.perWeek, 2) : null } : null,
    nutrition:
      diary.length > 0
        ? {
            days: diary.length,
            kcal: mean(diary.map((day) => day.kcal), 0)!,
            proteinG: mean(diary.map((day) => day.proteinG), 0)!,
            targetKcal: targets?.kcal ?? null,
            targetProteinG: targets?.proteinG ?? null
          }
        : null,
    mood:
      checkins.length > 0
        ? { checkins: checkins.length, mood: answered((checkin) => checkin.mood)!, energy: answered((checkin) => checkin.energy), stress: answered((checkin) => checkin.stress), sleepHours: answered((checkin) => checkin.sleepHours) }
        : null,
    journal: journal.length > 0 ? { entries: journal.length } : null,
    sleep: sleep && sleep.nights.length > 0 ? { nights: sleep.nights.length, hours: mean(sleep.nights.map((night) => night.hours))!, usual: sleep.usual } : null,
    steps: steps.length > 0 ? { days: steps.length, perDay: mean(steps.map((day) => day.total), 0)! } : null
  }

  return { facts, habits, plan, workouts, diary, targets, checkins, journal, sleep, steps }
}

/** Whether there is anything to write a summary about. */
export const hasFacts = ({ from, to, ...parts }: PeriodFacts): boolean => from <= to && Object.values(parts).some((part) => part !== null)
