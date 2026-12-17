/** What the app counted for some days: the numbers of a summary, and what the assistant reads about a period. */
import { type AssistantAllow, type Checkin, type LocalDate, type PeriodFacts, addDays, weeklyRate, weightTrend } from '@baseline/shared'
import { listMeasurements } from '../body/service'
import { getHabitsBetween } from '../habits/service'
import { listJournal } from '../mind/service'
import { getTargets, listDiaryDays } from '../nutrition/service'
import { listPlanner } from '../planner/service'
import { listCheckins } from '../today/service'
import { listWorkouts } from '../training/service'

const round = (value: number, digits = 1): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** The mean of what was answered; null when nothing was. */
function mean(values: (number | null)[], digits = 1): number | null {
  const known = values.filter((value) => value !== null)
  return known.length === 0 ? null : round(known.reduce((sum, value) => sum + value, 0) / known.length, digits)
}

/**
 * The facts of the days from `from` to `to`, together with the rows behind them. Only what the
 * person allowed is read at all; the rest is null, and so is a part with nothing in it.
 */
export async function readPeriod(userId: string, from: LocalDate, to: LocalDate, allow: AssistantAllow) {
  const [habits, plan, workouts, weighings, diary, targets, checkins, journal] = await Promise.all([
    allow.habits ? getHabitsBetween(userId, from, to) : [],
    allow.plan ? listPlanner(userId, from, to, false) : [],
    allow.training ? listWorkouts(userId, from, to) : [],
    // The trend needs a run-up before the first day to mean anything.
    allow.training || allow.nutrition ? listMeasurements(userId, 'weight', addDays(from, -60), to) : [],
    allow.nutrition ? listDiaryDays(userId, from, to) : [],
    allow.nutrition ? getTargets(userId, to) : null,
    allow.mood ? listCheckins(userId, from, to) : [],
    allow.journal ? listJournal(userId, from, to) : []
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
    tasks: tasks.length > 0 ? { done: tasks.filter((task) => task.doneDate !== null).length, open: tasks.filter((task) => task.doneDate === null).length } : null,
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
    journal: journal.length > 0 ? { entries: journal.length } : null
  }

  return { facts, habits, plan, workouts, diary, checkins, journal }
}

/** Whether there is anything to write a summary about. */
export const hasFacts = ({ from, to, ...parts }: PeriodFacts): boolean => from <= to && Object.values(parts).some((part) => part !== null)
