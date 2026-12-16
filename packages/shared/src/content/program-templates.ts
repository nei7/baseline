/**
 * Ready-made training plans to start from. They are ordinary, widely used layouts (full body,
 * upper/lower, push/pull/legs) with moderate volume, not prescriptions: every number can be
 * changed after the plan is added.
 *
 * Exercises are named by their key in the exercise catalogue (apps/api/data/exercise-catalog.json);
 * a test of the API checks that every key exists there.
 */
import type { ProgressionType } from '../domain/training'
import type { Localised } from './habit-library'

export interface TemplateExercise {
  /** Key of the exercise in the catalogue. */
  exercise: string
  sets: number
  repMin: number
  repMax: number
  restSec: number
  progression: ProgressionType
  incrementKg: number
}

export interface TemplateDay {
  name: Localised
  /** ISO weekdays (1 = Monday) suggested for the day. */
  weekdays: number[]
  exercises: TemplateExercise[]
}

export interface ProgramTemplate {
  key: string
  name: Localised
  /** One sentence on who it suits. */
  summary: Localised
  daysPerWeek: number
  days: TemplateDay[]
}

/** Reps left before failure the templates aim for: hard, but not to failure. */
export const TEMPLATE_TARGET_RIR = 2

const main = (exercise: string, sets: number, repMin: number, repMax: number, incrementKg = 2.5): TemplateExercise => ({
  exercise,
  sets,
  repMin,
  repMax,
  restSec: 180,
  progression: 'double',
  incrementKg
})

const accessory = (exercise: string, sets: number, repMin: number, repMax: number, incrementKg = 2.5): TemplateExercise => ({
  exercise,
  sets,
  repMin,
  repMax,
  restSec: 90,
  progression: 'double',
  incrementKg
})

/** Done with the body alone: more reps first, load only when the top of the range is reached. */
const bodyweight = (exercise: string, sets: number, repMin: number, repMax: number): TemplateExercise => ({
  exercise,
  sets,
  repMin,
  repMax,
  restSec: 120,
  progression: 'double',
  incrementKg: 2.5
})

export const PROGRAM_TEMPLATES: ProgramTemplate[] = [
  {
    key: 'full-body-3',
    name: { pl: 'Całe ciało 3× w tygodniu' },
    summary: { pl: 'Dwa treningi na zmianę, trzy dni w tygodniu. Dobry początek i dobry powrót po przerwie.' },
    daysPerWeek: 3,
    days: [
      {
        name: { pl: 'Trening A' },
        weekdays: [],
        exercises: [
          main('Barbell_Squat', 3, 5, 8),
          main('Barbell_Bench_Press_-_Medium_Grip', 3, 5, 8),
          main('Bent_Over_Barbell_Row', 3, 6, 10),
          accessory('Side_Lateral_Raise', 2, 10, 15, 1),
          accessory('Triceps_Pushdown', 2, 10, 15),
          accessory('Plank', 3, 30, 60)
        ]
      },
      {
        name: { pl: 'Trening B' },
        weekdays: [],
        exercises: [
          main('Romanian_Deadlift', 3, 6, 10),
          main('Standing_Military_Press', 3, 5, 8),
          main('Wide-Grip_Lat_Pulldown', 3, 8, 12),
          accessory('Leg_Press', 3, 8, 12, 5),
          accessory('Barbell_Curl', 2, 8, 12),
          accessory('Hanging_Leg_Raise', 3, 8, 15)
        ]
      }
    ]
  },
  {
    key: 'upper-lower-4',
    name: { pl: 'Góra / dół 4× w tygodniu' },
    summary: { pl: 'Dwa dni na górę i dwa na dół. Każda partia pracuje dwa razy w tygodniu.' },
    daysPerWeek: 4,
    days: [
      {
        name: { pl: 'Góra A' },
        weekdays: [1],
        exercises: [
          main('Barbell_Bench_Press_-_Medium_Grip', 4, 5, 8),
          main('Bent_Over_Barbell_Row', 4, 6, 10),
          accessory('Dumbbell_Shoulder_Press', 3, 8, 12, 2),
          accessory('Wide-Grip_Lat_Pulldown', 3, 8, 12),
          accessory('Triceps_Pushdown', 3, 10, 15),
          accessory('Barbell_Curl', 3, 8, 12)
        ]
      },
      {
        name: { pl: 'Dół A' },
        weekdays: [2],
        exercises: [
          main('Barbell_Squat', 4, 5, 8),
          main('Romanian_Deadlift', 3, 6, 10),
          accessory('Leg_Press', 3, 10, 15, 5),
          accessory('Lying_Leg_Curls', 3, 10, 15),
          accessory('Standing_Calf_Raises', 3, 10, 15, 5),
          accessory('Plank', 3, 30, 60)
        ]
      },
      {
        name: { pl: 'Góra B' },
        weekdays: [4],
        exercises: [
          main('Standing_Military_Press', 4, 5, 8),
          bodyweight('Pullups', 4, 5, 10),
          accessory('Incline_Dumbbell_Press', 3, 8, 12, 2),
          accessory('Seated_Cable_Rows', 3, 8, 12),
          accessory('Side_Lateral_Raise', 3, 10, 15, 1),
          accessory('Face_Pull', 3, 12, 15)
        ]
      },
      {
        name: { pl: 'Dół B' },
        weekdays: [5],
        exercises: [
          main('Barbell_Deadlift', 3, 3, 6, 5),
          accessory('Front_Barbell_Squat', 3, 6, 10),
          accessory('Dumbbell_Lunges', 3, 8, 12, 2),
          accessory('Leg_Extensions', 3, 10, 15),
          accessory('Seated_Calf_Raise', 3, 10, 15, 5),
          accessory('Hanging_Leg_Raise', 3, 8, 15)
        ]
      }
    ]
  },
  {
    key: 'push-pull-legs',
    name: { pl: 'Push / pull / nogi' },
    summary: { pl: 'Pchanie, ciągnięcie i nogi na zmianę. Trzy dni w tygodniu albo sześć, gdy powtarzasz cykl.' },
    daysPerWeek: 3,
    days: [
      {
        name: { pl: 'Push' },
        weekdays: [],
        exercises: [
          main('Barbell_Bench_Press_-_Medium_Grip', 4, 5, 8),
          main('Standing_Military_Press', 3, 6, 10),
          accessory('Incline_Dumbbell_Press', 3, 8, 12, 2),
          accessory('Side_Lateral_Raise', 3, 10, 15, 1),
          accessory('Triceps_Pushdown', 3, 10, 15),
          accessory('Standing_Dumbbell_Triceps_Extension', 2, 10, 15, 2)
        ]
      },
      {
        name: { pl: 'Pull' },
        weekdays: [],
        exercises: [
          main('Barbell_Deadlift', 3, 3, 6, 5),
          bodyweight('Pullups', 3, 5, 10),
          main('Bent_Over_Barbell_Row', 3, 6, 10),
          accessory('Face_Pull', 3, 12, 15),
          accessory('Barbell_Curl', 3, 8, 12),
          accessory('Hammer_Curls', 2, 10, 15, 2)
        ]
      },
      {
        name: { pl: 'Nogi' },
        weekdays: [],
        exercises: [
          main('Barbell_Squat', 4, 5, 8),
          main('Romanian_Deadlift', 3, 6, 10),
          accessory('Leg_Press', 3, 10, 15, 5),
          accessory('Lying_Leg_Curls', 3, 10, 15),
          accessory('Standing_Calf_Raises', 4, 10, 15, 5),
          accessory('Hanging_Leg_Raise', 3, 8, 15)
        ]
      }
    ]
  }
]

export const findProgramTemplate = (key: string): ProgramTemplate | undefined => PROGRAM_TEMPLATES.find((template) => template.key === key)
