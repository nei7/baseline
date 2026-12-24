/**
 * How the muscles are laid out for a person: groups that are trained on one day, the muscles in
 * them, and in the large muscles the parts that different exercises load more.
 *
 * The muscles stay what everything is counted by. A part only says where in a muscle an exercise
 * puts most of the work: the rest of the muscle works too, so nothing is ever counted by parts alone.
 */
import type { Muscle } from './training'

/** The parts of the muscles that have them. The names are unique, also among the muscles. */
export const PARTS_OF_MUSCLES = {
  chest: ['upper_chest', 'mid_chest', 'lower_chest'],
  shoulders: ['front_delts', 'side_delts', 'rear_delts'],
  traps: ['upper_traps', 'lower_traps'],
  abdominals: ['upper_abs', 'lower_abs', 'obliques']
} as const satisfies Partial<Record<Muscle, readonly string[]>>

export const MUSCLE_PARTS = ['upper_chest', 'mid_chest', 'lower_chest', 'front_delts', 'side_delts', 'rear_delts', 'upper_traps', 'lower_traps', 'upper_abs', 'lower_abs', 'obliques'] as const
export type MusclePart = (typeof MUSCLE_PARTS)[number]

/** Head to toe. A group of one muscle has the name of the muscle. */
export const MUSCLE_GROUPS = {
  chest: ['chest'],
  back: ['lats', 'middle_back', 'traps', 'lower_back'],
  shoulders: ['shoulders'],
  arms: ['biceps', 'triceps', 'forearms'],
  abdominals: ['abdominals'],
  legs: ['quadriceps', 'hamstrings', 'glutes', 'abductors', 'adductors', 'calves'],
  neck: ['neck']
} as const satisfies Record<string, readonly Muscle[]>
export type MuscleGroup = keyof typeof MUSCLE_GROUPS

/** Anything exercises can be looked for by: a group, a muscle or a part of one. */
export type MusclePlace = MuscleGroup | Muscle | MusclePart

/** The parts of a muscle, from the top; none for a muscle that is not divided. */
export const partsOfMuscle = (muscle: Muscle): readonly MusclePart[] => (PARTS_OF_MUSCLES as Partial<Record<Muscle, readonly MusclePart[]>>)[muscle] ?? []

/** Every place in the order of a list, each with how deep it stands in it. */
export const MUSCLE_PLACES: readonly { place: MusclePlace, depth: 0 | 1 | 2 }[] = Object.entries(MUSCLE_GROUPS).flatMap(([group, muscles]) => {
  // A group of one muscle would only say its name twice.
  const alone = muscles.length === 1
  return [
    ...(alone ? [] : [{ place: group as MuscleGroup, depth: 0 as const }]),
    ...muscles.flatMap((muscle) => [
      { place: muscle, depth: alone ? (0 as const) : (1 as const) },
      ...partsOfMuscle(muscle).map((place) => ({ place, depth: alone ? (1 as const) : (2 as const) }))
    ])
  ]
})

interface Working {
  primaryMuscles: readonly Muscle[]
  /** Left out by an app or a server from before the parts. */
  muscleParts?: readonly MusclePart[]
}

/** Whether the exercise is for this place: a muscle that only assists does not make it one. */
export function isForPlace(exercise: Working, place: MusclePlace): boolean {
  const group = (MUSCLE_GROUPS as Partial<Record<MusclePlace, readonly Muscle[]>>)[place]
  if (group) return exercise.primaryMuscles.some((muscle) => group.includes(muscle))
  if (exercise.primaryMuscles.includes(place as Muscle)) return true
  return exercise.primaryMuscles.some((muscle) => partsAtWork(exercise, muscle).includes(place as MusclePart))
}

/** The parts of one of its muscles that an exercise loads most, from the top; none when nobody said. */
export const partsAtWork = (exercise: { muscleParts?: readonly MusclePart[] }, muscle: Muscle): MusclePart[] => partsOfMuscle(muscle).filter((part) => exercise.muscleParts?.includes(part))

/** The given parts without those of muscles that are not among these, each once and in one order. */
export const partsWithin = (parts: readonly MusclePart[], muscles: readonly Muscle[]): MusclePart[] => MUSCLE_PARTS.filter((part) => parts.includes(part) && muscles.some((muscle) => partsOfMuscle(muscle).includes(part)))
