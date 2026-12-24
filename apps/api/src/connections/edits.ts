/**
 * What a connection changes: a task or an event, a training plan, a recipe of the person's own, an
 * exercise of their own. A field left out stays as it was. Nothing is removed for good: what the
 * thing was before waits in the record (ledger.ts), and no photograph of the person's goes away.
 */
import {
  type ChangeTarget,
  type ConnectionChange,
  ENERGY_LEVELS,
  EQUIPMENT,
  type Exercise,
  ExerciseInputSchema,
  MEASURE_UNITS,
  MUSCLES,
  PRIORITIES,
  type PlannerItem,
  type PlannerItemInput,
  PlannerItemInputSchema,
  type ProgramDay,
  ProgramInputSchema,
  REPEAT_UNITS,
  type RecipeInput,
  RecipeInputSchema,
  type RecipeStep,
  partsWithin,
  portionOf
} from '@baseline/shared'
import { z } from 'zod'
import { derivedId } from '../db/catalog-id'
import { ApiError } from '../http/errors'
import { getRecipe, saveRecipe } from '../nutrition/recipes'
import { getPlannerItem, savePlannerItem } from '../planner/service'
import { listExercises, listPrograms, saveExercise, saveProgram } from '../training/service'
import { type Target, canonical, change, listChanges, restoreChange } from './ledger'
import { hasMore } from './reads'
import { type ConnectionTool, isId, misfit, refuse, say, tool } from './tool'

const SAME = 'It is like this already: nothing was changed.'

/** The fields of `before` that `after` has differently: what the model tells the person it changed. */
function changedFrom<T extends object>(before: T, after: T): Partial<T> {
  return Object.fromEntries(Object.entries(before).filter(([key, value]) => canonical(value) !== canonical((after as Record<string, unknown>)[key]))) as Partial<T>
}

// ---- a task or an event -----------------------------------------------------------------------

const item = PlannerItemInputSchema.shape

/** What a connection can change of a task or an event. Whether it is done, and how it felt, is the person's. */
const PlanItemShape = z.object({ title: item.title, notes: item.notes, date: item.date, time: item.time, durationMin: item.durationMin, priority: item.priority, energy: item.energy, repeat: item.repeat })
type PlanItemValue = z.infer<typeof PlanItemShape>

const planItemOf = ({ title, notes, date, time, durationMin, priority, energy, repeat }: PlannerItem | PlannerItemInput): PlanItemValue => ({ title, notes, date, time, durationMin, priority, energy, repeat })

/** A task or an event as the planner takes it, with nothing of it changed. */
export const plannerInputOf = ({ kind, doneDate, activity, ...rest }: PlannerItem): PlannerItemInput => ({ kind, ...planItemOf(rest as PlannerItem), doneDate, activity })

const PLAN_ITEM: Target<PlanItemValue> = {
  kind: 'plan_item',
  shape: PlanItemShape,
  read: async (userId, id) => {
    const found = await getPlannerItem(userId, id)
    return found ? planItemOf(found) : null
  },
  write: async (userId, id, value, now) => {
    const found = await getPlannerItem(userId, id)
    if (!found) throw new ApiError(404, 'not_found', 'No planner item with this id.')
    await savePlannerItem(userId, id, PlannerItemInputSchema.parse({ ...plannerInputOf(found), ...value }), now)
  },
  label: (value) => value.title
}

const editPlanItemTool = tool({
  name: 'edit_plan_item',
  title: 'Zmiana zadania albo wydarzenia',
  description: 'Changes a task or an event of the plan: its title, notes, day, hour, length, priority, the energy a task takes, or how it repeats. itemId is from get_plan or get_day. Send only what changes: a field left out stays as it is, and null clears one that can be empty. A task stays a task and an event an event, and this neither ticks off nor unticks. Look at get_plan before you move something to an hour. The person can put back what was there before, in the settings of the app.',
  schema: z.object({
    itemId: z.string(),
    title: z.string().optional().describe('Short, starting with what to do'),
    notes: z.string().optional().describe('"" for none'),
    date: z.string().nullable().optional().describe('YYYY-MM-DD. null puts a task back into the inbox, without a day and an hour; an event always has a day'),
    time: z.string().nullable().optional().describe('HH:MM, 24 hours; needs a day'),
    durationMin: z.number().int().nullable().optional().describe('5 to 1440'),
    priority: z.enum(PRIORITIES).optional(),
    energy: z.enum(ENERGY_LEVELS).nullable().optional().describe('How much energy a task takes; an event has none'),
    repeat: z
      .object({
        every: z.enum(REPEAT_UNITS),
        interval: z.number().int().describe('1 to 30'),
        weekdays: z.array(z.number().int()).optional().describe('Only for week: 1 = Monday to 7 = Sunday'),
        until: z.string().nullable().optional().describe('The last day, YYYY-MM-DD')
      })
      .nullable()
      .optional()
      .describe('null: it no longer repeats')
  }),
  needs: 'plan',
  does: 'edit',
  run: async (call, { itemId, ...wanted }) => {
    const found = isId(itemId) ? await getPlannerItem(call.caller.userId, itemId) : null
    if (!found) return refuse('No task or event with this itemId. Use one from get_plan or get_day.')
    const before = planItemOf(found)
    const repeat = wanted.repeat ? { every: wanted.repeat.every, interval: wanted.repeat.interval, weekdays: wanted.repeat.every === 'week' ? (wanted.repeat.weekdays ?? []) : [], until: wanted.repeat.until ?? null } : wanted.repeat
    const given = Object.fromEntries(Object.entries({ ...wanted, repeat }).filter(([, value]) => value !== undefined))
    // A task without a day has no hour either.
    const merged = { ...before, ...given, ...(wanted.date === null && wanted.time === undefined ? { time: null } : {}), ...(found.kind === 'event' ? { energy: null } : {}) }
    const checked = PlannerItemInputSchema.safeParse({ ...plannerInputOf(found), ...merged })
    if (!checked.success) return misfit(checked.error)
    const next = planItemOf(checked.data)
    if ((await change(call, 'edit_plan_item', PLAN_ITEM, found.id, before, next)) === 'same') return say(SAME)
    return say({ changed: { itemId: found.id, kind: found.kind, ...next }, was: changedFrom(before, next) })
  }
})

// ---- a training plan --------------------------------------------------------------------------

const plan = ProgramInputSchema.shape

/** What a connection can change of a plan. Which plan the person trains by is theirs to say. */
const ProgramShape = z.object({ name: plan.name, note: plan.note, days: plan.days })
type ProgramValue = z.infer<typeof ProgramShape>

const programOf = async (userId: string, id: string) => (await listPrograms(userId)).find((program) => program.id === id) ?? null

const PROGRAM: Target<ProgramValue> = {
  kind: 'program',
  shape: ProgramShape,
  read: async (userId, id) => {
    const found = await programOf(userId, id)
    return found ? { name: found.name, note: found.note, days: found.days } : null
  },
  write: async (userId, id, value) => {
    const found = await programOf(userId, id)
    if (!found) throw new ApiError(404, 'not_found', 'No plan with this id.')
    await saveProgram(userId, id, ProgramInputSchema.parse({ ...value, active: found.active }))
  },
  label: (value) => value.name
}

const entryInput = z.object({
  exerciseId: z.string(),
  sets: z.number().int().describe('Working sets, 1 to 12'),
  repMin: z.number().int().describe('Reps, or seconds when tracking is duration'),
  repMax: z.number().int(),
  targetRir: z.number().int().nullable().optional().describe('Reps left before failure to aim for, 0 to 6'),
  restSec: z.number().int().nullable().optional().describe('Up to 900'),
  incrementKg: z.number().optional().describe('Added once every set reaches repMax; 0 to add no weight'),
  supersetGroup: z.number().int().nullable().optional().describe('The same number for exercises of a day done in turns'),
  note: z.string().nullable().optional().describe('Up to 200 characters')
})

const dayInput = z.object({
  dayId: z.string().optional().describe('The dayId of a day of this plan that stays. Left out: a new day'),
  name: z.string().optional().describe('Needed for a new day'),
  weekdays: z.array(z.number().int()).optional().describe('1 = Monday to 7 = Sunday; empty when the days simply take turns'),
  exercises: z.array(entryInput).optional().describe('All the exercises of the day, in order. Needed for a new day')
})
type DayInput = z.infer<typeof dayInput>

/**
 * The days of a plan as a connection wants them. A day that stays keeps its id, which is what
 * workouts done by it and the turn of the days go by, and an exercise that stays in its day keeps
 * its own. What is new gets an id that follows from where it is, so the same call twice asks for
 * the same plan. A string says what is wrong.
 */
export function nextDays(programId: string, current: readonly ProgramDay[], wanted: readonly DayInput[], exercises: ReadonlyMap<string, Exercise>): ProgramDay[] | string {
  const known = new Map(current.map((planDay) => [planDay.id, planDay]))
  const kept = new Set<string>()
  for (const { dayId } of wanted) {
    if (dayId === undefined) continue
    if (!known.has(dayId)) return `This plan has no day with the dayId ${dayId}. Use the ones from get_training_plans.`
    if (kept.has(dayId)) return `The day ${dayId} is there twice.`
    kept.add(dayId)
  }
  const inPlan = new Set(current.flatMap((planDay) => planDay.exercises.map((exercise) => exercise.exerciseId)))
  const missing = [...new Set(wanted.flatMap((planDay) => planDay.exercises?.map(({ exerciseId }) => exerciseId) ?? []))].filter((id) => {
    const found = exercises.get(id)
    // One the person removed stays in the plans that have it, and goes into no other.
    return !found || (found.archived && !inPlan.has(id))
  })
  if (missing.length > 0) return `No exercise with the exerciseId ${missing.slice(0, 10).join(', ')}. Use ones from search_exercises.`

  // What stays takes its id first, so that nothing new is given the id of something that stays.
  const used = new Set<string>(kept)
  const drafts = wanted.map((planDay) => {
    const was = planDay.dayId === undefined ? undefined : known.get(planDay.dayId)
    const seen = new Map<string, number>()
    // Of two entries of one exercise in a day, the first stays the first.
    const entries = planDay.exercises?.map((entry) => {
      const nth = seen.get(entry.exerciseId) ?? 0
      seen.set(entry.exerciseId, nth + 1)
      return { entry, nth, before: was?.exercises.filter((old) => old.exerciseId === entry.exerciseId)[nth] }
    })
    for (const id of entries ? entries.flatMap(({ before }) => (before ? [before.id] : [])) : (was?.exercises.map((exercise) => exercise.id) ?? [])) used.add(id)
    return { planDay, was, entries }
  })
  const fresh = (name: string): string => {
    for (let attempt = 0; ; attempt++) {
      const id = derivedId(`${name}:${attempt}`)
      if (used.has(id)) continue
      used.add(id)
      return id
    }
  }
  /** What was sent, or what was there when nothing was. */
  const orAsItWas = <T>(sent: T | null | undefined, before: T | null | undefined): T | null => (sent === undefined ? (before ?? null) : sent)

  const days: ProgramDay[] = []
  for (const [index, { planDay, was, entries }] of drafts.entries()) {
    const name = planDay.name ?? was?.name
    const exercisesAsTheyWere = entries === undefined ? was?.exercises : undefined
    if (name === undefined || (entries === undefined && exercisesAsTheyWere === undefined)) return 'A new day needs a name and its exercises.'
    const id = was?.id ?? fresh(`connection-plan-day:${programId}:${index}:${name}`)
    days.push({
      id,
      name,
      weekdays: planDay.weekdays ?? was?.weekdays ?? [],
      exercises:
        exercisesAsTheyWere ??
        (entries ?? []).map(({ entry, before, nth }) => ({
          id: before?.id ?? fresh(`connection-plan-entry:${id}:${entry.exerciseId}:${nth}`),
          exerciseId: entry.exerciseId,
          supersetGroup: orAsItWas(entry.supersetGroup, before?.supersetGroup),
          note: orAsItWas(entry.note, before?.note),
          sets: entry.sets,
          repMin: entry.repMin,
          repMax: entry.repMax,
          targetRir: orAsItWas(entry.targetRir, before?.targetRir),
          restSec: orAsItWas(entry.restSec, before?.restSec),
          progression: { type: before?.progression.type ?? 'double', incrementKg: entry.incrementKg ?? before?.progression.incrementKg ?? (exercises.get(entry.exerciseId)?.tracking === 'weight_reps' ? 2.5 : 0) }
        }))
    })
  }
  return days
}

const editTrainingPlanTool = tool({
  name: 'edit_training_plan',
  title: 'Zmiana planu treningowego',
  description: 'Changes a training plan: its name, its note, or its days with their exercises. programId and the dayId of every day are in get_training_plans: read it first. name and note left out stay as they are. days, when given, is the whole plan in order: a day named by its dayId stays, and of it only what you send changes (its name, weekdays, or exercises: all of them, in order); a day without a dayId is new; a day of the plan you leave out is taken out of it, while the workouts done by it stay. Of an exercise that was in the day already, targetRir, restSec, incrementKg, supersetGroup and note left out stay as they were. Every exercise is one found with search_exercises or already in the plan. Loads are not part of a plan. Which plan the person trains by does not change here. The person can put back what was there before, in the settings of the app.',
  schema: z.object({
    programId: z.string(),
    name: z.string().optional(),
    note: z.string().nullable().optional().describe('Up to 500 characters; null for none'),
    days: z.array(dayInput).optional()
  }),
  needs: 'training',
  does: 'edit',
  run: async (call, { programId, name, note, days }) => {
    const { userId } = call.caller
    const found = isId(programId) ? await programOf(userId, programId) : null
    if (!found) return refuse('No training plan with this programId. Use one from get_training_plans.')
    const before: ProgramValue = { name: found.name, note: found.note, days: found.days }
    const wanted = days === undefined ? found.days : nextDays(found.id, found.days, days, new Map((await listExercises(userId)).map((exercise) => [exercise.id, exercise])))
    if (typeof wanted === 'string') return refuse(`Nothing was changed. ${wanted}`)
    const checked = ProgramInputSchema.safeParse({ name: name ?? found.name, note: note === undefined ? found.note : note, days: wanted, active: found.active })
    if (!checked.success) return misfit(checked.error)
    const next: ProgramValue = { name: checked.data.name, note: checked.data.note, days: checked.data.days }
    if ((await change(call, 'edit_training_plan', PROGRAM, found.id, before, next)) === 'same') return say(SAME)
    const still = new Set(next.days.map((planDay) => planDay.id))
    return say({
      changed: { programId: found.id, name: next.name, active: found.active, days: next.days.map((planDay) => ({ dayId: planDay.id, name: planDay.name, weekdays: planDay.weekdays, exercises: planDay.exercises.length })) },
      daysTakenOut: before.days.filter((planDay) => !still.has(planDay.id)).map((planDay) => planDay.name)
    })
  }
})

// ---- a recipe ---------------------------------------------------------------------------------

const dish = RecipeInputSchema.shape

/**
 * What a connection can change of a recipe. A step keeps whatever else it carries, known here or
 * not: it may be a photograph the person took, and the record must hand that back too.
 */
const RecipeShape = z.object({
  name: dish.name,
  ingredients: dish.ingredients,
  steps: z.array(z.looseObject({ text: z.string(), timerMin: z.number().nullable() })),
  minutes: dish.minutes,
  cookedG: dish.cookedG,
  servings: dish.servings
})
type RecipeValue = z.infer<typeof RecipeShape>

const ownRecipe = async (userId: string, id: string) => {
  try {
    return await getRecipe(userId, id)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

const recipeOf = ({ name, ingredients, steps, minutes, cookedG, servings }: Awaited<ReturnType<typeof getRecipe>>): RecipeValue => ({
  name,
  ingredients: ingredients.map(({ foodId, grams, measure }) => ({ foodId, grams, measure })),
  steps: steps.map((step) => ({ ...step })),
  minutes,
  cookedG,
  servings
})

const RECIPE: Target<RecipeValue> = {
  kind: 'recipe',
  shape: RecipeShape,
  read: async (userId, id) => {
    const found = await ownRecipe(userId, id)
    // One that came with the app is nobody's to change.
    return found && !found.ready ? recipeOf(found) : null
  },
  write: async (userId, id, value) => {
    await saveRecipe(userId, id, value as RecipeInput)
  },
  label: (value) => value.name
}

const stepInput = z.object({
  was: z.number().int().optional().describe('The number of the step this one is, from get_recipe: it keeps the photograph of that step. Left out: a new step'),
  text: z.string().describe('One thing to do, in a sentence or two, without a number in front'),
  timerMin: z.number().nullable().optional().describe('Minutes to wait. Left out, a step that was there keeps its own; null takes it away')
})
type StepInput = z.infer<typeof stepInput>

/**
 * The steps of a recipe as a connection wants them. A step that says which one it was keeps all of
 * that one but its words and its timer. A string says what is wrong: above all a step with a
 * photograph that would go, because only the person takes a photograph of theirs away.
 */
export function nextSteps(current: readonly RecipeStep[], wanted: readonly StepInput[]): RecipeStep[] | string {
  const stays = new Set<number>()
  const steps: RecipeStep[] = []
  for (const step of wanted) {
    if (step.was === undefined) {
      steps.push({ text: step.text, timerMin: step.timerMin ?? null })
      continue
    }
    const before = current[step.was - 1]
    if (!before) return `There is no step ${step.was}: the recipe has ${current.length}.`
    if (stays.has(step.was)) return `Step ${step.was} is there twice.`
    stays.add(step.was)
    steps.push({ ...before, text: step.text, timerMin: step.timerMin === undefined ? before.timerMin : step.timerMin })
  }
  const lost = current.flatMap((step, index) => (!stays.has(index + 1) && hasMore(step) ? [index + 1] : []))
  if (lost.length > 0) return `Step ${lost.join(', ')} has a photograph the person took, and it would go with the step. Keep the step, naming it with "was", or leave the steps as they are: only the person takes a photograph away, in the app.`
  return steps
}

const editRecipeTool = tool({
  name: 'edit_recipe',
  title: 'Zmiana przepisu',
  description: 'Changes a recipe of the person\'s own: its name, ingredients, steps, time or servings. Read it with get_recipe first. Send only what changes: a field left out stays as it is. ingredients, when given, are all the ingredients of the dish, each a food found with search_foods, with the grams for all the servings together. steps, when given, are all the steps in order: a step that was there says which one it was with "was" and keeps its photograph, and a step with a photograph cannot be left out. The app works out the numbers of a portion again. When what goes into the dish changes, the weight of the finished dish the person once measured is forgotten. A recipe that came with the app cannot be changed. The person can put back what was there before, in the settings of the app.',
  schema: z.object({
    recipeId: z.string(),
    name: z.string().optional(),
    ingredients: z
      .array(
        z.object({
          foodId: z.string(),
          grams: z.number().describe('For all the servings together'),
          measure: z.object({ count: z.number(), unit: z.enum(MEASURE_UNITS) }).nullable().optional().describe('The same amount without a scale, such as 2 clove')
        })
      )
      .optional(),
    steps: z.array(stepInput).optional(),
    minutes: z.number().int().nullable().optional().describe('About how long the whole dish takes'),
    servings: z.number().int().optional().describe('1 to 50')
  }),
  needs: 'nutrition',
  does: 'edit',
  run: async (call, { recipeId, name, ingredients, steps, minutes, servings }) => {
    const { userId } = call.caller
    const found = isId(recipeId) ? await ownRecipe(userId, recipeId) : null
    if (!found) return refuse('No recipe with this recipeId. Use one from find_recipes.')
    if (found.ready) return refuse('This recipe came with the app and cannot be changed. Add one of the person\'s own instead, if they want a different version.')
    const before = recipeOf(found)
    const wantedSteps = steps === undefined ? before.steps : nextSteps(found.steps, steps)
    if (typeof wantedSteps === 'string') return refuse(`Nothing was changed. ${wantedSteps}`)
    const wantedIngredients = ingredients?.map(({ foodId, grams, measure }) => ({ foodId, grams, measure: measure ?? null })) ?? before.ingredients
    const goesIn = (list: RecipeValue['ingredients']) => canonical(list.map(({ foodId, grams }) => ({ foodId, grams })))
    const cookedG = goesIn(wantedIngredients) === goesIn(before.ingredients) ? before.cookedG : null
    const checked = RecipeInputSchema.safeParse({ name: name ?? before.name, ingredients: wantedIngredients, steps: wantedSteps, minutes: minutes === undefined ? before.minutes : minutes, cookedG, servings: servings ?? before.servings })
    if (!checked.success) return misfit(checked.error)
    // The steps as they were put together, not as the schema read them: it may not know all a step carries.
    const next: RecipeValue = { ...checked.data, steps: checked.data.steps.map((step, index) => ({ ...wantedSteps[index], ...step })) }
    if ((await change(call, 'edit_recipe', RECIPE, found.id, before, next)) === 'same') return say(SAME)
    const saved = await getRecipe(userId, found.id)
    const { kcal, proteinG, fatG, carbsG } = portionOf(saved.food, saved.food.servingG ?? 100)
    return say({
      changed: { recipeId: saved.id, name: saved.name, servings: saved.servings, ingredients: saved.ingredients.length, steps: saved.steps.length, perServing: { kcal, proteinG, fatG, carbsG } },
      was: changedFrom({ name: before.name, minutes: before.minutes, servings: before.servings }, { name: next.name, minutes: next.minutes, servings: next.servings }),
      cookedWeightForgotten: before.cookedG !== null && cookedG === null ? 'The weight of the finished dish was forgotten, because what goes into it changed. A portion is counted from the ingredients until the person weighs the dish again.' : undefined
    })
  }
})

// ---- an exercise ------------------------------------------------------------------------------

const move = ExerciseInputSchema.shape

/** What a connection can change of an exercise. What its sets are counted in stays: the sets done would lose their meaning. */
const ExerciseShape = z.object({ name: move.name, equipment: move.equipment, primaryMuscles: move.primaryMuscles, secondaryMuscles: move.secondaryMuscles, muscleParts: move.muscleParts })
type ExerciseValue = z.infer<typeof ExerciseShape>

/**
 * The parts of its muscles go along although no connection sets them: with a muscle its parts go
 * too, and putting the muscle back has to bring them back. An exercise without any does not name
 * them, so that a change from before the parts still reads the same and can be undone.
 */
const exerciseOf = ({ name, equipment, primaryMuscles, secondaryMuscles, muscleParts = [] }: Exercise): ExerciseValue => {
  const parts = partsWithin(muscleParts, [...primaryMuscles, ...secondaryMuscles])
  return { name, equipment, primaryMuscles, secondaryMuscles, ...(parts.length > 0 ? { muscleParts: parts } : {}) }
}

/** One of the person's own exercises that they did not remove: saving a removed one would bring it back. */
const ownExercise = (all: readonly Exercise[], id: string) => all.find((exercise) => exercise.id === id && exercise.custom && !exercise.archived) ?? null

const EXERCISE: Target<ExerciseValue> = {
  kind: 'exercise',
  shape: ExerciseShape,
  read: async (userId, id) => {
    const found = ownExercise(await listExercises(userId), id)
    return found ? exerciseOf(found) : null
  },
  write: async (userId, id, value) => {
    const found = ownExercise(await listExercises(userId), id)
    if (!found) throw new ApiError(404, 'not_found', 'No exercise of yours with this id.')
    await saveExercise(userId, id, ExerciseInputSchema.parse({ ...value, tracking: found.tracking }))
  },
  label: (value) => value.name
}

const plain = (text: string): string => text.trim().toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{M}/gu, '')

const editExerciseTool = tool({
  name: 'edit_exercise',
  title: 'Zmiana własnego ćwiczenia',
  description: 'Changes an exercise of the person\'s own: its name, equipment or the muscles that work. exerciseId is from search_exercises, where own is true. Send only what changes: a field left out stays as it is. What its sets are counted in does not change, and an exercise of the app\'s catalogue cannot be changed at all. The person can put back what was there before, in the settings of the app.',
  schema: z.object({
    exerciseId: z.string(),
    name: z.string().optional(),
    equipment: z.enum(EQUIPMENT).optional(),
    primaryMuscles: z.array(z.enum(MUSCLES)).optional().describe('1 to 3'),
    secondaryMuscles: z.array(z.enum(MUSCLES)).optional().describe('Up to 8 that only assist; may be empty')
  }),
  needs: 'training',
  does: 'edit',
  run: async (call, { exerciseId, ...wanted }) => {
    const all = isId(exerciseId) ? await listExercises(call.caller.userId) : []
    const any = all.find((exercise) => exercise.id === exerciseId)
    if (!any) return refuse('No exercise with this exerciseId. Use one from search_exercises.')
    const found = ownExercise(all, exerciseId)
    if (!found) return refuse(any.custom ? 'The person removed this exercise. Nothing was changed.' : 'This exercise is from the catalogue of the app and cannot be changed. Add one of the person\'s own instead, if they want a different version.')
    const before = exerciseOf(found)
    const merged = { ...before, ...Object.fromEntries(Object.entries(wanted).filter(([, value]) => value !== undefined)) }
    const checked = ExerciseInputSchema.safeParse({ ...merged, secondaryMuscles: merged.secondaryMuscles.filter((muscle) => !merged.primaryMuscles.includes(muscle)), tracking: found.tracking })
    if (!checked.success) return misfit(checked.error)
    const next = exerciseOf({ ...found, ...checked.data })
    const same = all.find((other) => other.id !== found.id && !other.archived && (plain(other.name) === plain(next.name) || (other.namePl !== null && plain(other.namePl) === plain(next.name))))
    if (same && plain(before.name) !== plain(next.name)) return refuse(`Nothing was changed. The app already has ${same.namePl ?? same.name}, exerciseId ${same.id}.`)
    if ((await change(call, 'edit_exercise', EXERCISE, found.id, before, next)) === 'same') return say(SAME)
    return say({ changed: { exerciseId: found.id, ...next, tracking: found.tracking }, was: changedFrom(before, next) })
  }
})

// ---- the record, with the things it can put back ----------------------------------------------

const TARGETS = { plan_item: PLAN_ITEM, program: PROGRAM, recipe: RECIPE, exercise: EXERCISE } as { [K in ChangeTarget]: Target<unknown> }

export const listConnectionChanges = (userId: string, connectionId: string): Promise<ConnectionChange[]> => listChanges(userId, connectionId, TARGETS)

export const restoreConnectionChange = (userId: string, connectionId: string, id: string, now: Date = new Date()): Promise<ConnectionChange> => restoreChange(userId, connectionId, id, TARGETS, now)

export const EDITS: readonly ConnectionTool[] = [editPlanItemTool, editTrainingPlanTool, editRecipeTool, editExerciseTool]
