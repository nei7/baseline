/**
 * What a connection adds and ticks off. Whatever the app's own assistant can propose is checked by
 * that assistant's tools and carried out by the code that carries out an accepted proposal: here
 * the person agreed beforehand, with a switch, instead of on a card. The rest writes down what the
 * person said about a day, and never over what is there.
 */
import { type AssistantProposal, CheckinInputSchema, JournalEntryInputSchema, MEASUREMENT_METRICS, MeasurementInputSchema } from '@baseline/shared'
import { z } from 'zod'
import { carryOut } from '../assistant/service'
import { TOOLS, runTool } from '../assistant/tools'
import { listMeasurements, saveMeasurement } from '../body/service'
import { listHabits, logHabit } from '../habits/service'
import { saveJournalEntry } from '../mind/service'
import { getPlannerItem, savePlannerItem } from '../planner/service'
import { getCheckin, saveCheckin } from '../today/service'
import { listPrograms } from '../training/service'
import { plannerInputOf } from './edits'
import { actionId, begin, canonical, doneAt, note, partOf, undo } from './ledger'
import { type Call, type ConnectionTool, appContext, clockAt, dayProblem, isId, misfit, refusalOf, refuse, say, tool } from './tool'

/** How far back a day can be ticked off or written about: a week, as far as somebody remembers a day. */
const BACK_DAYS = 7

const date = z.string().optional().describe('YYYY-MM-DD; left out: today')

/** The names of several things in one line, for the list the person reads. */
function named(names: readonly string[]): string {
  const line = names.join(', ')
  return line.length > 200 ? `${line.slice(0, 199)}…` : line
}

const repeated = (call: Call, at: Date | null): string =>
  `Nothing was added now: exactly this was added through this connection earlier today${at ? `, at ${clockAt(at, call.timeZone)}` : ''}. If the person wants it a second time, they add it in the app.`

// ---- what the app's own assistant proposes ----------------------------------------------------

/** What an addition is called on the list, and what the model hears of it: the ids to go on with. */
function summed(proposal: AssistantProposal, part: (index: number | string) => string): { label: string, added: unknown } {
  switch (proposal.kind) {
    case 'plan':
      return { label: named(proposal.items.map((item) => item.title)), added: proposal.items.map(({ kind, title, date: day, time }, index) => ({ itemId: part(index), kind, title, date: day, time })) }
    case 'habit':
      return { label: proposal.habit.name, added: { habitId: part(0), name: proposal.habit.name } }
    case 'meal':
      return { label: named(proposal.foods.map((food) => food.name)), added: { date: proposal.date, meal: proposal.meal, foods: proposal.foods.map(({ name, grams, kcal, proteinG }) => ({ name, grams: grams ?? undefined, kcal, proteinG })) } }
    case 'shopping':
      return { label: named(proposal.items.map((item) => item.name)), added: proposal.items.map(({ name, grams, measure }) => ({ name, grams: grams ?? undefined, measure: measure ?? undefined })) }
    case 'exercise':
      return { label: proposal.exercise.name, added: { exerciseId: part(0), name: proposal.exercise.name } }
    case 'program':
      return { label: proposal.program.name, added: { programId: part(0), name: proposal.program.name, days: proposal.program.days.map((planDay, index) => ({ dayId: part(`day:${index}`), name: planDay.name })) } }
    case 'recipe':
      return { label: proposal.recipe.name, added: { recipeId: part(0), name: proposal.recipe.name, servings: proposal.recipe.servings, perServing: proposal.recipe.portion } }
  }
}

/** A proposing tool of the app refuses with words about the card nobody sees here. */
const NOT_SHOWN = /^Not shown to the person\. /

/**
 * Adds what a proposing tool of the app would put on a card. The row in the record is written
 * first and its id follows from what is added and the person's day: the same call arriving twice
 * adds once, and so does a second try after a lost answer.
 */
async function add(call: Call, tool: string, from: string, input: unknown): Promise<ReturnType<typeof say>> {
  const { caller, today, now } = call
  const answer = await runTool(appContext(call), from, input)
  if (!answer.proposal) return refuse(`Nothing was added. ${answer.content.replace(NOT_SHOWN, '')}`)
  const { proposal } = answer
  const id = actionId(call, tool, `${today}:${canonical(proposal)}`)
  const part = partOf(id)
  const { label, added } = summed(proposal, part)
  if (!(await begin(call, id, tool, label))) return say(repeated(call, await doneAt(id)))
  try {
    await carryOut(caller.userId, proposal, part, today, now)
  } catch (error) {
    await undo(id)
    const refusal = refusalOf(error)
    if (refusal) return refusal
    throw error
  }
  if (proposal.kind !== 'program') return say({ added })
  const active = (await listPrograms(caller.userId)).find((program) => program.id === part(0))?.active ?? false
  return say({ added, active, note: active ? 'The person had no plan to train by, so this one is it now.' : 'The person trains by another plan: this one waits on the list of plans until they switch to it in the app.' })
}

/** A proposing tool of the app as a tool that adds: the same input and the same checks, under words of its own. */
function adding(name: string, from: string, title: string, description: string): ConnectionTool {
  const found = TOOLS.find((candidate) => candidate.name === from)
  if (!found?.needs) throw new Error(`The app has no proposing tool called ${from}.`)
  return { name, title, description, schema: found.schema, needs: found.needs, does: 'add', run: (call, input) => add(call, name, from, input) }
}

const PROPOSED: ConnectionTool[] = [
  adding(
    'add_plan_items',
    'propose_plan',
    'Dodanie zadań i wydarzeń',
    'Adds tasks and events to the plan, up to 20 at once. A task is something to do and can be ticked off; an event happens at its time. Give a day whenever the person means one; a task without a day goes to the inbox. Look at get_plan before you put hours on things, so that nothing lands on top of something else.'
  ),
  adding(
    'add_habit',
    'propose_habit',
    'Dodanie nawyku',
    'Adds one new habit, which starts today. kind: boolean is done or not; quantity and duration reach a target in unit (duration in "min"); limit stays at or under a target. minimalLabel is a version so small it can be done on the worst day; cue names what in the day it follows, such as "Po porannej kawie, w kuchni". Look at get_habits first, so that you do not add one the person already has.'
  ),
  adding(
    'add_meal',
    'propose_meal',
    'Dodanie posiłku',
    'Adds entries to the meal diary, for one meal of a day that has come. Prefer foods found with search_foods, by foodId and grams: the app works out their numbers. For something that is not there give foodId null and your own estimate of the whole portion, and tell the person it is an estimate.'
  ),
  adding(
    'add_recipe',
    'propose_recipe',
    'Dodanie przepisu',
    'Adds one new recipe to the person\'s own recipes. Every ingredient is a food found with search_foods or the food of an offer, by foodId, with the grams for the whole dish; the app works out the numbers of a portion. Choose the raw food for what goes in raw. When a food is missing, take the closest one and say so, or leave it out if it weighs next to nothing.'
  ),
  adding(
    'add_shopping_items',
    'propose_shopping',
    'Dodanie do listy zakupów',
    'Adds things to the shopping list, up to 30 at once. Give the foodId of a food from search_foods or of an offer when there is one, and "" otherwise. grams is how much to buy, 0 when it does not matter; pieces is how many, 0 when it is not counted in pieces. A food already on the list gets more of it.'
  ),
  adding(
    'add_exercise',
    'propose_exercise',
    'Dodanie własnego ćwiczenia',
    'Adds one new exercise of the person\'s own, for something search_exercises does not find, also under other names. tracking: weight_reps for an outside load, bodyweight_reps for the body with or without added weight, duration for time. The exerciseId in the answer can go into a training plan.'
  ),
  adding(
    'add_training_plan',
    'propose_program',
    'Dodanie planu treningowego',
    'Adds one whole new training plan of 1 to 10 days. Every exercise is one found with search_exercises or get_training, by exerciseId. If the person already trains by a plan, the new one waits on the list of plans until they switch to it in the app; otherwise it becomes the one they train by. Loads are not part of a plan: the app suggests them from what was lifted. Before you make one, know what the person wants from it, how many days a week they have and what equipment.'
  )
]

// ---- ticking off ------------------------------------------------------------------------------

const completeTaskTool = tool({
  name: 'complete_task',
  title: 'Odhaczenie zadania',
  description: `Ticks a task off as done, on the day it was done: today when date is left out, at most ${BACK_DAYS} days back. itemId is from get_plan or get_day. A task that repeats gets its next round by itself. An event is not ticked off, and nothing here unticks a task: the person does that in the app.`,
  schema: z.object({ itemId: z.string(), date }),
  needs: 'plan',
  does: 'add',
  run: async (call, { itemId, date: day = call.today }) => {
    const { caller, today, now } = call
    const problem = dayProblem(day, today, BACK_DAYS)
    if (problem) return refuse(problem)
    const found = isId(itemId) ? await getPlannerItem(caller.userId, itemId) : null
    if (!found) return refuse('No task with this itemId. Use one from get_plan or get_day.')
    if (found.kind !== 'task') return refuse('This is an event: only a task is ticked off.')
    if (found.doneDate !== null) return say(`"${found.title}" is ticked off already, on ${found.doneDate}. Nothing was changed.`)
    const saved = await savePlannerItem(caller.userId, found.id, { ...plannerInputOf(found), doneDate: day }, now)
    await note(call, actionId(call, 'complete_task', `${found.id}:${day}`), 'complete_task', found.title)
    return say({ done: found.title, on: day, nextRound: saved.next ? { itemId: saved.next.id, date: saved.next.date } : undefined })
  }
})

const tickHabitTool = tool({
  name: 'tick_habit',
  title: 'Odhaczenie nawyku',
  description: `Writes down a day of a habit: today when date is left out, at most ${BACK_DAYS} days back. habitId is from get_habits or get_day. For a habit that is done or not, send nothing more, or status minimal when the person did its smallest version. For one that counts an amount or a time, or keeps under a limit, send value: the whole amount of the day in the unit of the habit, not what was added since the last time, because it takes the place of what the day had. Nothing here unticks a habit: the person does that in the app.`,
  schema: z.object({
    habitId: z.string(),
    date,
    status: z.enum(['done', 'minimal']).optional().describe('Left out: done'),
    value: z.number().optional().describe('The whole amount of the day, in the unit of the habit')
  }),
  needs: 'habits',
  does: 'add',
  run: async (call, { habitId, date: day = call.today, status = 'done', value }) => {
    const { caller, today } = call
    const problem = dayProblem(day, today, BACK_DAYS)
    if (problem) return refuse(problem)
    const habit = isId(habitId) ? (await listHabits(caller.userId)).find((candidate) => candidate.id === habitId && candidate.archivedAt === null) : undefined
    if (!habit) return refuse('No habit with this habitId. Use one from get_habits or get_day.')
    if (value !== undefined && (value < 0 || value > 1_000_000)) return refuse('Nothing was written. value is an amount: 0 or more.')
    // The day itself is asked about, so that the answer says what that day has now.
    const { item } = await logHabit(caller.userId, habit.id, day, habit.kind !== 'boolean' && value !== undefined ? { value } : { status }, day)
    await note(call, actionId(call, 'tick_habit', `${habit.id}:${day}`), 'tick_habit', habit.name)
    return say({ habit: habit.name, date: day, status: item.log?.status, value: item.log?.value ?? undefined, unit: habit.unit ?? undefined, target: habit.target ?? undefined })
  }
})

// ---- what the person said about a day ---------------------------------------------------------

const scale = (words: string) => z.number().int().nullable().optional().describe(words)

const saveCheckinTool = tool({
  name: 'save_checkin',
  title: 'Zapisanie check-inu',
  description: `Saves the check-in of a day from what the person told you about it: their mood, and when they said so their energy, stress, hours and quality of sleep, a few tags and a note. Today when date is left out, at most ${BACK_DAYS} days back. Only for a day that has none: a check-in that is there is the person's own, and they change it in the app. Ask for the numbers; never guess them from how a message sounds.`,
  schema: z.object({
    date,
    mood: z.number().int().describe('1 very low to 5 very good'),
    energy: scale('1 to 5'),
    stress: scale('1 calm to 5 overwhelmed'),
    sleepHours: z.number().nullable().optional().describe('Hours slept, such as 7.5'),
    sleepQuality: scale('1 to 5'),
    tags: z.array(z.string()).optional().describe('Up to 10 short words of the person\'s about the day'),
    note: z.string().nullable().optional().describe('Up to 500 characters, in the person\'s words')
  }),
  needs: 'mood',
  does: 'add',
  run: async (call, { date: day = call.today, mood, energy, stress, sleepHours, sleepQuality, tags, note: words }) => {
    const { caller, today } = call
    const problem = dayProblem(day, today, BACK_DAYS)
    if (problem) return refuse(problem)
    const checked = CheckinInputSchema.safeParse({ mood, energy: energy ?? null, stress: stress ?? null, sleepHours: sleepHours ?? null, sleepQuality: sleepQuality ?? null, tags: tags ?? [], note: words?.trim() || null })
    if (!checked.success) return misfit(checked.error)
    const id = actionId(call, 'save_checkin', day)
    if (await getCheckin(caller.userId, day)) {
      return (await doneAt(id)) ? say('The check-in of this day was saved through this connection already. Nothing was changed.') : refuse('Nothing was saved. This day has a check-in already: it is the person\'s own, and they change it in the app.')
    }
    await saveCheckin(caller.userId, day, checked.data)
    await note(call, id, 'save_checkin', '')
    return say({ saved: { date: day, ...checked.data } })
  }
})

const addMeasurementTool = tool({
  name: 'add_measurement',
  title: 'Zapisanie wagi albo pomiaru',
  description: `Writes down the body weight (kg) or a circumference (waist, hips, chest, thigh or arm, in cm) the person told you. Today when date is left out, at most ${BACK_DAYS} days back. Only for a day that has none of that kind: one that is there is changed by the person, in the app. Write down only a number the person gave, as they gave it, and do not comment on it.`,
  schema: z.object({ metric: z.enum(MEASUREMENT_METRICS), value: z.number().describe('Kilograms for weight, centimetres for the rest'), date }),
  needs: 'measurements',
  does: 'add',
  run: async (call, { metric, value, date: day = call.today }) => {
    const { caller, today } = call
    const problem = dayProblem(day, today, BACK_DAYS)
    if (problem) return refuse(problem)
    const checked = MeasurementInputSchema.safeParse({ value })
    if (!checked.success) return misfit(checked.error)
    const id = actionId(call, 'add_measurement', `${metric}:${day}`)
    const [known] = await listMeasurements(caller.userId, metric, day, day)
    if (known) {
      return (await doneAt(id))
        ? say(`This was written down through this connection already: ${known.value}. Nothing was changed.`)
        : refuse(`Nothing was written. This day has one already: ${known.value}. The person changes it in the app.`)
    }
    await saveMeasurement(caller.userId, metric, day, checked.data.value)
    await note(call, id, 'add_measurement', `${String(checked.data.value).replace('.', ',')} ${metric === 'weight' ? 'kg' : 'cm'}`)
    return say({ saved: { metric, date: day, value: checked.data.value } })
  }
})

const addJournalEntryTool = tool({
  name: 'add_journal_entry',
  title: 'Wpis w dzienniku',
  description: `Writes a new entry into the person's journal: what they dictated or asked you to note down, in their words, and not your summary of them unless they asked for one. Today when date is left out, at most ${BACK_DAYS} days back. It adds an entry and never changes one that is there.`,
  schema: z.object({ date, title: z.string().nullable().optional().describe('Up to 120 characters; may be left out'), text: z.string().describe('The entry itself') }),
  needs: 'journal',
  does: 'add',
  run: async (call, { date: day = call.today, title, text }) => {
    const { caller, today } = call
    const problem = dayProblem(day, today, BACK_DAYS)
    if (problem) return refuse(problem)
    const checked = JournalEntryInputSchema.safeParse({ date: day, kind: 'free', title: title?.trim() || null, body: text, answers: {} })
    if (!checked.success) return misfit(checked.error)
    // The words of the entry are not kept in the record, only that there was one.
    const id = actionId(call, 'add_journal_entry', `${today}:${canonical(checked.data)}`)
    if (!(await begin(call, id, 'add_journal_entry', checked.data.title ?? ''))) return say(repeated(call, await doneAt(id)))
    try {
      await saveJournalEntry(caller.userId, partOf(id)(0), checked.data)
    } catch (error) {
      await undo(id)
      throw error
    }
    return say({ added: { date: day, title: checked.data.title ?? undefined } })
  }
})

export const WRITES: readonly ConnectionTool[] = [...PROPOSED, completeTaskTool, tickHabitTool, saveCheckinTool, addMeasurementTool, addJournalEntryTool]
