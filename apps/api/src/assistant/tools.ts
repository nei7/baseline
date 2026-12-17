/**
 * What the assistant can do. Reading tools answer with what the person allowed and nothing else;
 * proposing tools write nothing: they hand back a proposal for the person to decide on.
 *
 * The list, its order and every word of it belong to the rules of a conversation (see
 * prompt.ts): changing anything here closes the conversations begun before.
 */
import type { BetaTool } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import {
  AREAS,
  type AssistantAllow,
  type AssistantData,
  type AssistantProposal,
  AssistantProposalSchema,
  CRISIS_RESOURCES_PL,
  ENERGY_LEVELS,
  HABIT_KINDS,
  type LocalDate,
  MEAL_SLOTS,
  PLANNER_KINDS,
  PRIORITIES,
  type ProposedFood,
  REPEAT_UNITS,
  addDays,
  diffDays,
  findJournalTemplate,
  findStall,
  isLocalDate,
  portionOf,
  suggestNext
} from '@baseline/shared'
import { z } from 'zod'
import { listHabits } from '../habits/service'
import { listJournal, listResponses } from '../mind/service'
import { getNutrientReport } from '../nutrition/nutrients'
import { getDay, getFood, searchFoods } from '../nutrition/service'
import { getPlannerLayers, listPlanner } from '../planner/service'
import { getToday } from '../today/service'
import { getTrainingPack, getTrainingSummary, listExercises, listWorkouts } from '../training/service'
import { ApiError } from '../http/errors'
import { readPeriod } from './facts'

export interface ToolContext {
  userId: string
  /** The person's today. */
  today: LocalDate
  allow: AssistantAllow
}

export interface ToolAnswer {
  /** What the model reads. */
  content: string
  isError?: boolean
  proposal?: AssistantProposal
  /** The numbers to call go next to the answer. */
  crisis?: boolean
}

interface Tool<S extends z.ZodType = z.ZodType> {
  name: string
  description: string
  schema: S
  /** The switch that has to be on. */
  needs: AssistantData | null
  run: (context: ToolContext, input: z.output<S>) => Promise<ToolAnswer>
}
const tool = <S extends z.ZodType>(definition: Tool<S>): Tool => definition as unknown as Tool

const say = (value: unknown): ToolAnswer => ({ content: typeof value === 'string' ? value : JSON.stringify(value) })
const refuse = (content: string): ToolAnswer => ({ content, isError: true })

const day = z.string().describe('A day as YYYY-MM-DD')
const MAX_DAYS = 35
const MAX_JOURNAL_DAYS = 14
const MAX_JOURNAL_CHARS = 1500

/** Why a pair of days cannot be asked about, or null. */
function rangeProblem(from: string, to: string, most: number): string | null {
  if (!isLocalDate(from) || !isLocalDate(to)) return 'Days are written as YYYY-MM-DD.'
  if (from > to) return 'The first day is after the last.'
  if (diffDays(from, to) >= most) return `At most ${most} days at a time.`
  return null
}

// ---- reading ----------------------------------------------------------------------------------

const getDayTool = tool({
  name: 'get_day',
  description: 'One day as the app shows it: habits and whether they were kept, tasks and events, the planned or finished workout, what was eaten against the targets, and the check-in. Use it for questions about today or another single day. Parts the person did not share are listed under notShared.',
  schema: z.object({ date: day }),
  needs: null,
  run: async ({ userId, today, allow }, { date }) => {
    if (!isLocalDate(date)) return refuse('Days are written as YYYY-MM-DD.')
    const overview = allow.habits || allow.mood ? await getToday(userId, date) : null
    const plan = allow.plan ? await listPlanner(userId, date, date, false) : null
    const layers = allow.training ? await getPlannerLayers(userId, date, date, today) : null
    const food = allow.nutrition ? await getDay(userId, date) : null
    return say({
      date,
      hardDay: overview ? overview.mode === 'hard' : undefined,
      habits: allow.habits
        ? overview?.habits.map(({ habit, due, log, stats }) => ({
            name: habit.name,
            due,
            status: log?.status ?? null,
            value: log?.value ?? undefined,
            target: habit.target ?? undefined,
            unit: habit.unit ?? undefined,
            smallestVersion: habit.minimalLabel ?? undefined,
            consistency30Days: stats.consistency === null ? null : Math.round(stats.consistency * 100) / 100
          }))
        : undefined,
      checkin: allow.mood && overview ? (overview.checkin ?? 'none yet') : undefined,
      plan: plan?.map(({ kind, title, time, durationMin, priority, energy, doneDate }) => ({ kind, title, time, durationMin, priority, energy, done: doneDate !== null })),
      workouts: layers?.workouts.map(({ name, done }) => ({ name, done })),
      food: food
        ? {
            meals: food.entries.map(({ meal, name, grams, kcal, proteinG }) => ({ meal, name, grams, kcal, proteinG })),
            total: { kcal: food.totals.kcal, proteinG: food.totals.proteinG, fatG: food.totals.fatG, carbsG: food.totals.carbsG },
            targets: food.targets ? { kcal: food.targets.kcal, proteinG: food.targets.proteinG, fatG: food.targets.fatG, carbsG: food.targets.carbsG } : null
          }
        : undefined,
      notShared: (Object.keys(allow) as AssistantData[]).filter((part) => !allow[part] && part !== 'journal')
    })
  }
})

const getPeriodTool = tool({
  name: 'get_period',
  description: `What the app counted between two days, at most ${MAX_DAYS} of them: habits kept, tasks done, workouts, the weight trend, average food against the targets, average mood, energy, stress and sleep, with the day-by-day values. Use it for questions about a week or a month, about how things are going, and for patterns. Days without a food entry are days nothing was written down, not days without eating.`,
  schema: z.object({ from: day, to: day }),
  needs: null,
  run: async ({ userId, allow }, { from, to }) => {
    const problem = rangeProblem(from, to, MAX_DAYS)
    if (problem) return refuse(problem)
    const period = await readPeriod(userId, from, to, allow)
    return say({
      facts: period.facts,
      habits: period.habits.map(({ habit, kept, expected }) => ({ name: habit.name, kept, expected })),
      workouts: period.workouts.map(({ date, name, sets, volumeKg, finishedAt }) => ({ date, name, sets, volumeKg, finished: finishedAt !== null })),
      food: period.diary,
      checkins: period.checkins.map(({ date, mood, energy, stress, sleepHours, sleepQuality, tags, note }) => ({ date, mood, energy, stress, sleepHours, sleepQuality, tags, note })),
      notShared: (Object.keys(allow) as AssistantData[]).filter((part) => !allow[part])
    })
  }
})

const getTrainingTool = tool({
  name: 'get_training',
  description: 'The active training plan with the last session of every exercise and the load the app suggests next, the latest workouts, and hard sets per muscle in the last four weeks. Use it for questions about training, progress and what to change in the plan.',
  schema: z.object({}),
  needs: 'training',
  run: async ({ userId, today }) => {
    const [pack, summary, exercises] = await Promise.all([getTrainingPack(userId, today), getTrainingSummary(userId, today, 4), listExercises(userId)])
    const names = new Map(exercises.map((exercise) => [exercise.id, exercise.namePl ?? exercise.name]))
    const history = new Map(pack.history.map((entry) => [entry.exerciseId, entry]))
    const program = pack.programs.find((candidate) => candidate.active)
    return say({
      plan: program
        ? {
            name: program.name,
            days: program.days.map((planDay) => ({
              name: planDay.name,
              weekdays: planDay.weekdays,
              exercises: planDay.exercises.map((exercise) => {
                const past = history.get(exercise.exerciseId)
                const last = past?.sessions[0]
                const sessions = past?.sessions.map(({ workoutId, date, sets }) => ({ workoutId, date, sets: sets.map((set) => ({ ...set, completed: true })) })) ?? []
                return {
                  name: names.get(exercise.exerciseId) ?? 'unknown exercise',
                  sets: exercise.sets,
                  reps: `${exercise.repMin}-${exercise.repMax}`,
                  last: last ? { date: last.date, sets: last.sets.filter((set) => set.type !== 'warmup').map(({ weightKg, reps, rir, durationSec }) => ({ weightKg, reps, rir, durationSec })) } : null,
                  suggestedNext: suggestNext(exercise, sessions),
                  noStepForwardSince: findStall(sessions, today)?.since ?? null,
                  bestEstimated1RmKg: past?.bests.e1rm ?? null
                }
              })
            }))
          }
        : null,
      recentWorkouts: pack.recent.slice(0, 8).map(({ date, name, sets, volumeKg, finishedAt }) => ({ date, name, sets, volumeKg, finished: finishedAt !== null })),
      weeks: summary.weeks.map(({ weekStart, workouts, hardSets, muscles }) => ({ weekStart, workouts, hardSets, hardSetsPerMuscle: Object.fromEntries(muscles.map(({ muscle, sets }) => [muscle, sets])) })),
      bodyweightKg: pack.bodyweightKg
    })
  }
})

const getPlanTool = tool({
  name: 'get_plan',
  description: `Tasks and events between two days, at most ${MAX_DAYS} of them, with the planned and finished workouts, and every task still to do: earlier ones and the ones without a day. Look here before proposing anything with an hour. An event with repeat also falls on later days by that rule.`,
  schema: z.object({ from: day, to: day }),
  needs: 'plan',
  run: async ({ userId, today, allow }, { from, to }) => {
    const problem = rangeProblem(from, to, MAX_DAYS)
    if (problem) return refuse(problem)
    const items = await listPlanner(userId, from, to, true)
    const layers = allow.training ? await getPlannerLayers(userId, from, to, today) : null
    return say({
      items: items.map(({ kind, title, notes, date, time, durationMin, priority, energy, repeat, doneDate }) => ({ kind, title, notes: notes || undefined, date, time, durationMin, priority, energy, repeat, doneDate })),
      workouts: layers?.workouts.map(({ date, name, done }) => ({ date, name, done }))
    })
  }
})

const getHabitsTool = tool({
  name: 'get_habits',
  description: 'Every active habit with its schedule, target, what it is attached to in the day and its smallest version. Look here before proposing a new habit, so you do not propose one the person already has.',
  schema: z.object({}),
  needs: 'habits',
  run: async ({ userId }) =>
    say(
      (await listHabits(userId))
        .filter((habit) => habit.archivedAt === null)
        .map(({ name, kind, area, unit, target, minimalTarget, cue, minimalLabel, schedule, auto }) => ({ name, kind, area, unit, target, minimalTarget, cue, minimalLabel, schedule, keptBy: auto?.type ?? 'hand' }))
    )
})

const getMoodTool = tool({
  name: 'get_questionnaires',
  description: 'The PHQ-9 and GAD-7 results the person filled in, newest first, with the score and the words the app uses for its severity. They describe the last two weeks and are not a diagnosis.',
  schema: z.object({}),
  needs: 'mood',
  run: async ({ userId }) => {
    const [phq9, gad7] = await Promise.all([listResponses(userId, 'phq9'), listResponses(userId, 'gad7')])
    const brief = (responses: typeof phq9) => responses.slice(-6).reverse().map(({ date, score, severity }) => ({ date, score, severity }))
    return say({ phq9: brief(phq9), gad7: brief(gad7) })
  }
})

const getJournalTool = tool({
  name: 'get_journal',
  description: `Journal entries between two days, at most ${MAX_JOURNAL_DAYS} of them. Read them only when the question is about the journal or cannot be answered without it, and do not quote long passages back.`,
  schema: z.object({ from: day, to: day }),
  needs: 'journal',
  run: async ({ userId }, { from, to }) => {
    const problem = rangeProblem(from, to, MAX_JOURNAL_DAYS)
    if (problem) return refuse(problem)
    const entries = await listJournal(userId, from, to)
    return say(
      entries.slice(0, 20).map(({ date, kind, title, body, answers }) => ({
        date,
        kind,
        title: title ?? undefined,
        text: [body, ...Object.entries(answers).map(([key, answer]) => `${findJournalTemplate(kind)?.prompts.find((prompt) => prompt.key === key)?.label.pl ?? key}: ${answer}`)].filter(Boolean).join('\n').slice(0, MAX_JOURNAL_CHARS)
      }))
    )
  }
})

const getNutrientsTool = tool({
  name: 'get_nutrients',
  description: 'Average vitamins and minerals a day over the last 7 days next to reference values for adults, what most of each came from, and common foods rich in the low ones. coverage is the share of the energy from foods whose nutrients are known: when it is small, say the numbers are too low to judge by. Below the reference is not a deficiency; never call it one, and do not recommend supplements or doses.',
  schema: z.object({}),
  needs: 'nutrition',
  run: async ({ userId, today }) => say(await getNutrientReport(userId, today, 7))
})

const searchFoodsTool = tool({
  name: 'search_foods',
  description: 'Foods of the app matching a name, in Polish or English, with values per 100 g and the amount the person ate last time. Use it before propose_meal, once per food, with a short plain name such as "ryż gotowany".',
  schema: z.object({ name: z.string() }),
  needs: 'nutrition',
  run: async ({ userId }, { name }) =>
    say(
      (await searchFoods(userId, name)).slice(0, 8).map((food) => ({
        foodId: food.id,
        name: food.namePl ?? food.name,
        brand: food.brand ?? undefined,
        per100g: { kcal: food.kcal, proteinG: food.proteinG, fatG: food.fatG, carbsG: food.carbsG },
        serving: food.servingG ? { name: food.servingLabel, grams: food.servingG } : undefined,
        lastGrams: food.lastGrams ?? undefined
      }))
    )
})

const showCrisisTool = tool({
  name: 'show_crisis_resources',
  description: 'Shows the person the numbers to call right now, next to your answer, and tells you what they are. Call it right away whenever they speak of suicide, wanting to die, hurting themselves or danger to life.',
  schema: z.object({}),
  needs: null,
  run: async () => ({
    content: JSON.stringify({
      shown: true,
      danger: CRISIS_RESOURCES_PL.emergencyNumber,
      lines: CRISIS_RESOURCES_PL.lines.map(({ phoneLabel, alwaysOn, url }) => ({ phone: phoneLabel, freeAndAroundTheClock: alwaysOn, url })),
      safetyPlan: 'The person may have a safety plan of their own in the app, under Głowa and on the help page.'
    }),
    crisis: true
  })
})

// ---- proposing --------------------------------------------------------------------------------

const PROPOSED = 'The person now sees this as a card and decides there. Nothing is in the app yet. Say in a sentence what is on the card and end your answer.'

/** The proposal as the app will carry it out, or what is wrong with it, in words the model can act on. */
function propose(proposal: unknown): ToolAnswer {
  const checked = AssistantProposalSchema.safeParse(proposal)
  if (!checked.success) return refuse(`Not shown to the person. ${checked.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).slice(0, 5).join('; ')}`)
  return { content: PROPOSED, proposal: checked.data }
}

const proposePlanTool = tool({
  name: 'propose_plan',
  description: 'Proposes tasks and events for the plan, up to 20 on one card. A task is something to do and can be ticked off; an event happens at its time. Give a day whenever the person means one; a task without a day goes to the inbox.',
  schema: z.object({
    items: z.array(
      z.object({
        kind: z.enum(PLANNER_KINDS),
        title: z.string().describe('Short, starting with what to do'),
        notes: z.string().nullable(),
        date: z.string().nullable().describe('YYYY-MM-DD; required for an event'),
        time: z.string().nullable().describe('HH:MM, 24 hours; needs a date'),
        durationMin: z.number().int().nullable().describe('5 to 1440'),
        priority: z.enum(PRIORITIES),
        energy: z.enum(ENERGY_LEVELS).nullable().describe('How much energy the task takes; null for an event'),
        repeat: z
          .object({
            every: z.enum(REPEAT_UNITS),
            interval: z.number().int().describe('1 to 30'),
            weekdays: z.array(z.number().int()).describe('Only for week: 1 = Monday to 7 = Sunday; empty otherwise'),
            until: z.string().nullable().describe('The last day, YYYY-MM-DD')
          })
          .nullable()
      })
    )
  }),
  needs: 'plan',
  run: async (_, { items }) =>
    propose({
      kind: 'plan',
      items: items.map((item) => ({
        ...item,
        notes: item.notes ?? '',
        energy: item.kind === 'event' ? null : item.energy,
        repeat: item.repeat && item.repeat.every !== 'week' ? { ...item.repeat, weekdays: [] } : item.repeat,
        doneDate: null,
        activity: null
      }))
    })
})

const proposeHabitTool = tool({
  name: 'propose_habit',
  description: 'Proposes one new habit. kind: boolean is done or not; quantity and duration reach a target in unit (duration in "min"); limit stays at or under a target. minimalLabel is a version so small it can be done on the worst day; cue names what in the day it follows, such as "Po porannej kawie, w kuchni".',
  schema: z.object({
    name: z.string(),
    kind: z.enum(HABIT_KINDS),
    area: z.enum(AREAS),
    unit: z.string().nullable().describe('null for boolean'),
    target: z.number().nullable().describe('null for boolean'),
    minimalTarget: z.number().nullable().describe('Less than target; only for quantity and duration'),
    cue: z.string().nullable(),
    minimalLabel: z.string().nullable(),
    schedule: z.enum(['daily', 'weekdays', 'timesPerWeek']),
    weekdays: z.array(z.number().int()).describe('For weekdays: 1 = Monday to 7 = Sunday; empty otherwise'),
    timesPerWeek: z.number().int().nullable().describe('For timesPerWeek: 1 to 7; null otherwise')
  }),
  needs: 'habits',
  run: async (_, { schedule, weekdays, timesPerWeek, ...habit }) =>
    propose({
      kind: 'habit',
      habit: { ...habit, schedule: schedule === 'daily' ? { type: 'daily' } : schedule === 'weekdays' ? { type: 'weekdays', days: weekdays } : { type: 'timesPerWeek', times: timesPerWeek } }
    })
})

const proposeMealTool = tool({
  name: 'propose_meal',
  description: 'Proposes entries for the meal diary of one meal. Prefer foods found with search_foods, by foodId and grams: the app works out their numbers. For something that is not there give foodId null and your own estimate of the whole portion.',
  schema: z.object({
    date: day,
    meal: z.enum(MEAL_SLOTS),
    foods: z.array(
      z.object({
        foodId: z.string().nullable(),
        name: z.string(),
        grams: z.number().nullable().describe('Required with a foodId'),
        estimate: z.object({ kcal: z.number(), proteinG: z.number(), fatG: z.number(), carbsG: z.number() }).nullable().describe('Only when foodId is null')
      })
    )
  }),
  needs: 'nutrition',
  run: async ({ userId, today }, { date, meal, foods }) => {
    if (!isLocalDate(date) || date > addDays(today, 1)) return refuse('A meal is logged on the day it was eaten, not ahead.')
    const proposed: ProposedFood[] = []
    for (const food of foods) {
      if (food.foodId === null) {
        if (!food.estimate) return refuse(`${food.name}: give a foodId or an estimate.`)
        proposed.push({ foodId: null, name: food.name, grams: food.grams, ...food.estimate })
        continue
      }
      if (food.grams === null) return refuse(`${food.name}: a food from the list needs grams.`)
      try {
        const known = await getFood(userId, food.foodId)
        const { kcal, proteinG, fatG, carbsG } = portionOf(known, food.grams)
        proposed.push({ foodId: known.id, name: known.namePl ?? known.name, grams: food.grams, kcal, proteinG, fatG, carbsG })
      } catch (error) {
        if (error instanceof ApiError || !/^[0-9a-f-]{36}$/.test(food.foodId)) return refuse(`${food.name}: no food with this foodId. Use one from search_foods.`)
        throw error
      }
    }
    return propose({ kind: 'meal', date, meal, foods: proposed })
  }
})

const TOOLS: readonly Tool[] = [
  getDayTool,
  getPeriodTool,
  getTrainingTool,
  getPlanTool,
  getHabitsTool,
  getMoodTool,
  getJournalTool,
  getNutrientsTool,
  searchFoodsTool,
  showCrisisTool,
  proposePlanTool,
  proposeHabitTool,
  proposeMealTool
]

/** Parts of JSON Schema that guaranteed tool inputs do not support; the real limits are checked when the tool runs. */
const UNSUPPORTED = new Set(['$schema', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'minLength', 'maxLength', 'minItems', 'maxItems', 'pattern', 'format', 'default'])

function supported(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(supported)
  if (typeof schema !== 'object' || schema === null) return schema
  return Object.fromEntries(
    Object.entries(schema)
      .filter(([key]) => !UNSUPPORTED.has(key))
      .map(([key, value]) => [key, supported(value)])
  )
}

/** The tools as the API takes them. Worked out once, in a fixed order: the bytes must not move between requests. */
export const TOOL_DEFINITIONS: BetaTool[] = TOOLS.map(({ name, description, schema }) => ({
  name,
  description,
  strict: true,
  input_schema: supported(z.toJSONSchema(schema)) as BetaTool['input_schema']
}))

const NOT_SHARED: Record<AssistantData, string> = {
  plan: 'their plan',
  habits: 'their habits',
  training: 'their training',
  nutrition: 'what they eat',
  mood: 'their mood and questionnaires',
  journal: 'their journal'
}

/** Runs a tool the model asked for. Whatever goes wrong comes back as words, so the model can go on. */
export async function runTool(context: ToolContext, name: string, input: unknown): Promise<ToolAnswer> {
  const found = TOOLS.find((candidate) => candidate.name === name)
  if (!found) return refuse(`There is no tool called ${name}.`)
  if (found.needs && !context.allow[found.needs]) return say(`The person has not shared ${NOT_SHARED[found.needs]} with the assistant.`)
  const checked = found.schema.safeParse(input)
  if (!checked.success) return refuse(`The input does not fit: ${checked.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).slice(0, 5).join('; ')}`)
  try {
    return await found.run(context, checked.data)
  } catch (error) {
    console.error(`[assistant] tool ${name} failed`, error)
    return refuse('This could not be looked up right now.')
  }
}
