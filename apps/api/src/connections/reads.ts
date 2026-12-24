/**
 * What a connection reads. Most of it are the reading tools of the app's own assistant, under words
 * that fit an assistant which can also add and change; the rest is what that one does not read.
 */
import {
  CONNECTION_DATA,
  CRISIS_RESOURCES_PL,
  MEASUREMENT_METRICS,
  type Night,
  USUAL_MIN_NIGHTS,
  USUAL_WINDOW_DAYS,
  addDays,
  diffDays,
  exerciseGuide,
  isLocalDate,
  isoWeekday,
  portionOf,
  usualRange
} from '@baseline/shared'
import { z } from 'zod'
import { TOOLS, type ToolContext, runTool } from '../assistant/tools'
import { listMeasurements } from '../body/service'
import { ApiError } from '../http/errors'
import { listNights } from '../nights/service'
import { listTrackers } from '../nights/trackers'
import { getRecipe } from '../nutrition/recipes'
import { getHeart, listSteps } from '../signals/service'
import { listExercises, listPrograms } from '../training/service'
import { type Call, type ConnectionTool, appContext, clockAt, isId, rangeProblem, refuse, say, tool } from './tool'

const day = z.string().describe('A day as YYYY-MM-DD')
const MAX_DAYS = 35
const MAX_BODY_DAYS = 366
/** Steps and the pulse come hour by hour only for a few days: a month of hours is more than a question needs. */
const HOURLY_DAYS = 7

// ---- the tools of the app's own assistant -----------------------------------------------------

/** A reading tool of the app, as it is: its input, its switch and its answer. Only the words may differ, and for one tool the switch a part goes by. */
function fromApp(name: string, title: string, description?: string, context: (call: Call) => ToolContext = appContext): ConnectionTool {
  const found = TOOLS.find((candidate) => candidate.name === name)
  if (!found) throw new Error(`The app has no tool called ${name}.`)
  return { name, title, description: description ?? found.description, schema: found.schema, needs: found.needs, does: 'read', run: (call, input) => runTool(context(call), name, input) }
}

/**
 * The call as get_time takes it. For the app's own assistant the night on the clock is with `body`.
 * A connection has a switch of its own for when the person fell asleep and woke up, `sleep`, and
 * here the night goes by that one: `body` shares with it the hours of a night and no more.
 */
const nightBySleep = (call: Call): ToolContext => {
  const context = appContext(call)
  return { ...context, allow: { ...context.allow, body: call.caller.allow.sleep } }
}

const APP_TOOLS: ConnectionTool[] = [
  fromApp(
    'get_day',
    'Jeden dzień',
    'One day as the app shows it: habits and whether they were kept, tasks and events, the planned or finished workout, what was eaten against the targets, and the check-in. Use it for questions about today or another single day. habitId and itemId name a habit, a task or an event for the tools that tick one off or change one. Parts the person did not share are listed under notShared.'
  ),
  fromApp('get_period', 'Tydzień albo miesiąc w liczbach'),
  fromApp('get_time', 'Czas dnia: sen, trening, kodowanie i telefon', undefined, nightBySleep),
  fromApp(
    'get_plan',
    'Zadania i wydarzenia',
    'Tasks and events between two days, at most 35 of them, with the planned and finished workouts, and every task still to do: earlier ones and the ones without a day. Look here before you add or move anything with an hour, so that nothing lands on top of something else. An event with repeat also falls on later days by that rule. itemId names a task or an event for the tools that tick one off or change one.'
  ),
  fromApp(
    'get_habits',
    'Nawyki',
    'Every active habit with its schedule, target, what it is attached to in the day and its smallest version. Look here before you add a habit, so that you do not add one the person already has. habitId names a habit for the tool that ticks one off. keptBy other than hand: the app ticks it off by itself, from what was recorded, and rule says in words what it counts for that.'
  ),
  fromApp('get_training', 'Trening i postępy'),
  fromApp(
    'search_exercises',
    'Szukanie ćwiczeń',
    'Exercises of the app, at most 15, the person\'s own and the common ones first. name is in Polish or English and may be empty, to list by muscle and equipment. tracking says what a set is counted in. Use it before you add or change a training plan and before you add an exercise; you can call it several times at once, for example once per muscle.'
  ),
  fromApp('get_nutrients', 'Witaminy i minerały'),
  fromApp(
    'search_foods',
    'Szukanie jedzenia',
    'Foods of the app matching a name, in Polish or English, with values per 100 g and the amount the person ate last time. Use it before you add a meal, and before you add or change a recipe, once per food, with a short plain name such as "ryż gotowany".'
  ),
  fromApp(
    'find_recipes',
    'Szukanie przepisów',
    'The person\'s own recipes and those that come with the app, found by words of their name or ingredients (empty for all), at most 15. perServing is worked out by the app. ingredientsOnOffer counts the ingredients some shop has on offer today; it is there only when the person shared offers. get_recipe gives the whole of one by its recipeId.'
  ),
  fromApp('get_offers', 'Promocje w sklepach'),
  fromApp('get_shopping_list', 'Lista zakupów'),
  fromApp('get_journal', 'Dziennik')
]

// ---- what only a connection reads -------------------------------------------------------------

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const getNowTool = tool({
  name: 'get_now',
  title: 'Dzisiejsza data i godzina',
  description: 'The person\'s today, the time on their clock, and what this connection may read, add and change. Call it first: every day in the other tools is a day of the person\'s, and theirs may begin later than midnight.',
  schema: z.object({}),
  needs: null,
  does: 'read',
  run: async ({ caller, today, now, timeZone, dayStartHour }) =>
    say({
      date: today,
      weekday: WEEKDAYS[isoWeekday(today) - 1],
      time: clockAt(now, timeZone),
      timeZone,
      dayBeginsAtHour: dayStartHour,
      mayRead: CONNECTION_DATA.filter((part) => caller.allow[part]),
      notShared: CONNECTION_DATA.filter((part) => !caller.allow[part]),
      mayAdd: caller.mayWrite,
      mayChange: caller.mayEdit
    })
})

const getCrisisTool = tool({
  name: 'get_crisis_resources',
  title: 'Numery pomocy',
  description: 'The numbers to call in Poland when life is in danger. Call it right away whenever the person speaks of suicide, wanting to die, hurting themselves or danger to life, and give them these numbers and no others.',
  schema: z.object({}),
  needs: null,
  does: 'read',
  run: async () =>
    say({
      danger: CRISIS_RESOURCES_PL.emergencyNumber,
      lines: CRISIS_RESOURCES_PL.lines.map(({ phoneLabel, alwaysOn, url }) => ({ phone: phoneLabel, freeAndAroundTheClock: alwaysOn, url })),
      checkedOn: CRISIS_RESOURCES_PL.verifiedOn
    })
})

const whole = (range: { low: number, high: number } | null) => (range ? { low: Math.round(range.low), high: Math.round(range.high) } : null)

const getSleepTool = tool({
  name: 'get_sleep',
  title: 'Sen z opaski',
  description: `Nights measured by the person's strap or watch between two days, at most ${MAX_DAYS}, each under the day they woke up on: when they fell asleep and woke up, minutes asleep and in each stage, the resting pulse, its variability (RMSSD in ms) and breaths a minute. null: the tracker does not measure it. Stages are the tracker's estimate from pulse and movement. usual says between which values eight in ten nights of the same tracker lay in the four weeks before the last night listed, and is null while there are fewer than ${USUAL_MIN_NIGHTS} of them. Compare a night only with that range of the person's own, never with other people or a norm. The score the app gives a night is no part of this answer: do not make one up.`,
  schema: z.object({ from: day, to: day }),
  needs: 'sleep',
  does: 'read',
  run: async ({ caller: { userId }, timeZone }, { from, to }) => {
    const problem = rangeProblem(from, to, MAX_DAYS)
    if (problem) return refuse(problem)
    const [known, trackers] = await Promise.all([listNights(userId, addDays(from, -USUAL_WINDOW_DAYS), to), listTrackers(userId)])
    // Trackers the person joined share a range: they are the same strap that came in two ways, or the one before it.
    const shownUnder = (id: string) => trackers.find((tracker) => tracker.id === id)?.joinedTo ?? id
    const nights = known.filter((night) => night.date >= from)
    const last = nights.at(-1)
    const usual = (value: (night: Night) => number | null) =>
      last ? whole(usualRange(known.map((night) => ({ date: night.date, tracker: shownUnder(night.tracker), value: value(night) })), { date: last.date, tracker: shownUnder(last.tracker) })) : null
    return say({
      nights: nights.map(({ date, tracker, startedAt, endedAt, asleepMin, deepMin, remMin, lightMin, restingHr, hrvMs, breathsPerMin }) => ({
        date,
        // The id of a tracker may be the serial number of a strap: the name the person gave it says enough.
        tracker: trackers.find((candidate) => candidate.id === tracker)?.name,
        fellAsleep: clockAt(new Date(startedAt), timeZone),
        wokeUp: clockAt(new Date(endedAt), timeZone),
        asleepMin,
        deepMin,
        remMin,
        lightMin,
        restingHr,
        hrvMs,
        breathsPerMin
      })),
      usual: last ? { beforeTheNightOf: last.date, asleepMin: usual((night) => night.asleepMin), restingHr: usual((night) => night.restingHr), hrvMs: usual((night) => night.hrvMs) } : null
    })
  }
})

const getStepsTool = tool({
  name: 'get_steps',
  title: 'Kroki',
  description: `Steps between two days, at most ${MAX_DAYS}: the total of each day, and for up to ${HOURLY_DAYS} days also hour by hour (24 values from midnight; null: nothing was counted in that hour). Where several trackers counted, each hour is from one of them, never a sum. A day that is missing was not measured, which is not a day without walking. The app has no goal for steps: do not make one up.`,
  schema: z.object({ from: day, to: day }),
  needs: 'signals',
  does: 'read',
  run: async ({ caller: { userId } }, { from, to }) => {
    const problem = rangeProblem(from, to, MAX_DAYS)
    if (problem) return refuse(problem)
    const hourly = diffDays(from, to) < HOURLY_DAYS
    return say({ days: (await listSteps(userId, from, to)).map(({ date, total, steps }) => ({ date, total, hours: hourly ? steps : undefined })) })
  }
})

const HOURS = 24

const getHeartTool = tool({
  name: 'get_heart',
  title: 'Tętno w ciągu dnia',
  description: 'The pulse through one day, hour by hour (24 mean values from midnight, beats a minute; null: not measured), with the mean and the highest of the day. usual: between which values the pulse of this person mostly is when they are awake and still, from their own last four weeks; null while that is not known. These are measurements and nothing more: the scores the app gives to the load, the recovery and the stress of the body are no part of this answer, so do not make up any, and do not diagnose.',
  schema: z.object({ date: day }),
  needs: 'signals',
  does: 'read',
  run: async ({ caller: { userId } }, { date }) => {
    if (!isLocalDate(date)) return refuse('Days are written as YYYY-MM-DD.')
    const { beats, average, highest, usual, usualDays } = await getHeart(userId, date)
    const perHour = beats.length / HOURS
    const hours = Array.from({ length: HOURS }, (_, hour) => {
      const measured = beats.slice(hour * perHour, (hour + 1) * perHour).filter((value) => value !== null)
      return measured.length > 0 ? Math.round(measured.reduce((sum, value) => sum + value, 0) / measured.length) : null
    })
    if (average === null) return say({ date, measured: false })
    return say({ date, measured: true, hours, average, highest, usual: whole(usual), usualFromDays: usualDays })
  }
})

const getBodyTool = tool({
  name: 'get_body',
  title: 'Waga i pomiary ciała',
  description: `Body weight (kg) and circumferences (waist, hips, chest, thigh and arm, in cm) the person wrote down between two days, at most ${MAX_BODY_DAYS}. A day without a value is a day nothing was written down. Weight moves by a kilogram or two from one day to the next by itself: speak of where it goes over weeks, never of one weighing, and never judge the numbers.`,
  schema: z.object({ from: day, to: day }),
  needs: 'measurements',
  does: 'read',
  run: async ({ caller: { userId } }, { from, to }) => {
    const problem = rangeProblem(from, to, MAX_BODY_DAYS)
    if (problem) return refuse(problem)
    const all = await Promise.all(MEASUREMENT_METRICS.map(async (metric) => [metric, (await listMeasurements(userId, metric, from, to)).map(({ date, value }) => ({ date, value }))] as const))
    return say(Object.fromEntries(all.filter(([, values]) => values.length > 0)))
  }
})

const getTrainingPlansTool = tool({
  name: 'get_training_plans',
  title: 'Plany treningowe',
  description: 'Every training plan of the person, with the one they train by marked active, and the ids of the plans and of their days. Each exercise of a day has its working sets, its range of reps (seconds for one counted in time), the reps left before failure to aim for, the rest, the weight added once every set reaches the top of the range, and a note. Read it before you change a plan.',
  schema: z.object({}),
  needs: 'training',
  does: 'read',
  run: async ({ caller: { userId } }) => {
    const [programs, exercises] = await Promise.all([listPrograms(userId), listExercises(userId)])
    const names = new Map(exercises.map((exercise) => [exercise.id, exercise.namePl ?? exercise.name]))
    return say({
      plans: programs.map((program) => ({
        programId: program.id,
        name: program.name,
        note: program.note ?? undefined,
        active: program.active,
        days: program.days.map((planDay) => ({
          dayId: planDay.id,
          name: planDay.name,
          weekdays: planDay.weekdays,
          exercises: planDay.exercises.map(({ exerciseId, sets, repMin, repMax, targetRir, restSec, progression, supersetGroup, note }) => ({
            exerciseId,
            name: names.get(exerciseId) ?? 'unknown exercise',
            sets,
            repMin,
            repMax,
            targetRir,
            restSec,
            incrementKg: progression.incrementKg,
            supersetGroup: supersetGroup ?? undefined,
            note: note ?? undefined
          }))
        }))
      }))
    })
  }
})

const getExerciseTool = tool({
  name: 'get_exercise',
  title: 'Jedno ćwiczenie',
  description: 'One exercise by its exerciseId: the equipment, what a set is counted in, the muscles that work, whether it is the person\'s own, and for the common ones how to do it, step by step and in Polish, as the app says it. When the person asks how to do an exercise, give them those steps rather than your own.',
  schema: z.object({ exerciseId: z.string() }),
  needs: 'training',
  does: 'read',
  run: async ({ caller: { userId } }, { exerciseId }) => {
    const found = isId(exerciseId) ? (await listExercises(userId)).find((exercise) => exercise.id === exerciseId) : undefined
    if (!found) return refuse('No exercise with this exerciseId. Use one from search_exercises.')
    return say({
      exerciseId: found.id,
      name: found.namePl ?? found.name,
      englishName: found.namePl ? found.name : undefined,
      equipment: found.equipment,
      tracking: found.tracking,
      primaryMuscles: found.primaryMuscles,
      secondaryMuscles: found.secondaryMuscles,
      own: found.custom,
      removed: found.archived || undefined,
      howTo: exerciseGuide(found.sourceKey)?.steps.pl
    })
  }
})

/** Whether a step of a recipe carries more than its words and its timer: a photograph, which nothing here may lose. */
export const hasMore = (step: object): boolean => Object.entries(step).some(([key, value]) => key !== 'text' && key !== 'timerMin' && value !== null && value !== undefined)

const getRecipeTool = tool({
  name: 'get_recipe',
  title: 'Jeden przepis',
  description: 'One recipe by its recipeId from find_recipes: the ingredients with their foodId and the grams for the whole dish, the steps in order with their numbers, the servings, and what a portion holds as the app worked it out. own false: it came with the app and cannot be changed. hasPhoto: the person put a photograph on that step. Read it before you change a recipe.',
  schema: z.object({ recipeId: z.string() }),
  needs: 'nutrition',
  does: 'read',
  run: async ({ caller: { userId } }, { recipeId }) => {
    if (!isId(recipeId)) return refuse('No recipe with this recipeId. Use one from find_recipes.')
    try {
      const recipe = await getRecipe(userId, recipeId)
      const { kcal, proteinG, fatG, carbsG } = portionOf(recipe.food, recipe.food.servingG ?? 100)
      return say({
        recipeId: recipe.id,
        own: !recipe.ready,
        name: recipe.name,
        servings: recipe.servings,
        minutes: recipe.minutes,
        cookedG: recipe.cookedG ?? undefined,
        ingredients: recipe.ingredients.map(({ foodId, name, grams, measure }) => ({ foodId, name, grams, measure: measure ?? undefined })),
        steps: recipe.steps.map((step, index) => ({ number: index + 1, text: step.text, timerMin: step.timerMin ?? undefined, hasPhoto: hasMore(step) || undefined })),
        perServing: { kcal, proteinG, fatG, carbsG }
      })
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return refuse('No recipe with this recipeId. Use one from find_recipes.')
      throw error
    }
  }
})

/** In the order an assistant is shown them: where it is, then what it reads, part by part. */
export const READS: readonly ConnectionTool[] = [getNowTool, ...APP_TOOLS, getTrainingPlansTool, getExerciseTool, getRecipeTool, getSleepTool, getStepsTool, getHeartTool, getBodyTool, getCrisisTool]
