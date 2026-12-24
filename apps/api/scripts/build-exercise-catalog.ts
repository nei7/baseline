/**
 * Builds data/exercise-catalog.json, the exercises every person starts with, from two sources:
 *
 *  - the open "free-exercise-db" list (https://github.com/yuhonas/free-exercise-db, The Unlicense)
 *  - data/exercise-own.json, the exercises written for this app, which the open list lacks
 *
 *   pnpm --filter @baseline/api catalog:exercises
 *
 * rebuilds it from what is here: the rows of the open list are taken from the catalogue as it is,
 * and only the Polish names and our own exercises are read again. To take the open list anew:
 *
 *   curl -L -o /tmp/exercises.json https://raw.githubusercontent.com/yuhonas/free-exercise-db/v1.1.0/dist/exercises.json
 *   pnpm --filter @baseline/api catalog:exercises /tmp/exercises.json
 *
 * Taken from the open list: names, equipment, muscles and the kind of exercise. Left out: the
 * pictures, whose origin is unclear, and the instructions, which are in English only.
 * Added here: Polish names for the common exercises (data/exercise-names-pl.json), how a set is
 * tracked, an id that depends only on the source and the key, so building again gives the same ids,
 * a few corrections of rows that are plainly wrong (CORRECTIONS), and which part of a muscle an
 * exercise loads most (muscle-parts.ts).
 *
 * Our own exercises say all of it themselves and always have a Polish name. Their keys are lowercase
 * words joined by "-", which the open list never uses, so the two cannot meet.
 *
 * The result is committed. The server writes it to the database when it starts (src/training/catalog.ts).
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { EQUIPMENT, EXERCISE_CATEGORIES, type Equipment, type ExerciseCategory, MUSCLES, type Muscle, type MusclePart, TRACKING, type Tracking } from '@baseline/shared'
import { EXCEPTION_NAMES, partsOfExercise } from './muscle-parts'

const SOURCE = 'free-exercise-db'
const VERSION = '1.1.0'
const OWN = 'baseline'

/** The namespace of catalogue ids. Changing it would change every id. */
const NAMESPACE = '6f0c1e9a-5b7d-4c2e-9a41-3d8e2b7f1c50'

interface Upstream {
  id: string
  name: string
  force: string | null
  mechanic: string | null
  equipment: string | null
  category: string
  primaryMuscles: string[]
  secondaryMuscles: string[]
}

interface Entry {
  id: string
  source: string
  key: string
  name: string
  namePl: string | null
  category: ExerciseCategory
  equipment: Equipment
  mechanic: 'compound' | 'isolation' | null
  tracking: Tracking
  primaryMuscles: Muscle[]
  secondaryMuscles: Muscle[]
}

/** A row with the parts of its muscles, worked out last, from everything else. */
type Whole = Entry & { muscleParts: MusclePart[] }

/** UUID version 5 (RFC 9562): the SHA-1 of a namespace and a name. */
function uuidV5(name: string): string {
  const namespace = Buffer.from(NAMESPACE.replaceAll('-', ''), 'hex')
  const bytes = createHash('sha1').update(namespace).update(name, 'utf8').digest().subarray(0, 16)
  bytes[6] = (bytes[6]! & 0x0f) | 0x50
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const EQUIPMENT_NAMES: Record<string, Equipment> = {
  'body only': 'bodyweight',
  barbell: 'barbell',
  dumbbell: 'dumbbell',
  cable: 'cable',
  machine: 'machine',
  kettlebells: 'kettlebell',
  bands: 'bands',
  'medicine ball': 'medicine_ball',
  'exercise ball': 'exercise_ball',
  'foam roll': 'foam_roll',
  'e-z curl bar': 'ez_bar',
  other: 'other'
}

const CATEGORY_NAMES: Record<string, ExerciseCategory> = {
  strength: 'strength',
  powerlifting: 'powerlifting',
  'olympic weightlifting': 'olympic',
  strongman: 'strongman',
  plyometrics: 'plyometrics',
  stretching: 'stretching',
  cardio: 'cardio'
}

function known<T extends string>(value: unknown, allowed: readonly T[], what: string, key: string): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) throw new Error(`${key}: unknown ${what} "${String(value)}"`)
  return value as T
}

const muscle = (name: string, key: string): Muscle => known(name.replaceAll(' ', '_'), MUSCLES, 'muscle', key)

/** Holds and stretches are timed; the rest is counted in reps, with a load or with the body. */
function trackingOf(row: Upstream, category: ExerciseCategory, equipment: Equipment): Tracking {
  if (row.force === 'static' || category === 'stretching' || category === 'cardio') return 'duration'
  return equipment === 'bodyweight' ? 'bodyweight_reps' : 'weight_reps'
}

const data = resolve(import.meta.dirname, '../data')
const read = <T>(file: string): T => JSON.parse(readFileSync(resolve(data, file), 'utf8')) as T
const namesPl = read<Record<string, string>>('exercise-names-pl.json')

/** The open list as its own file gives it. */
function fromUpstream(path: string): Entry[] {
  return (JSON.parse(readFileSync(path, 'utf8')) as Upstream[]).map((row) => {
    const category = CATEGORY_NAMES[row.category]
    const equipment = EQUIPMENT_NAMES[row.equipment ?? 'other']
    if (!category || !equipment) throw new Error(`${row.id}: unknown category "${row.category}" or equipment "${row.equipment}"`)
    const primaryMuscles = row.primaryMuscles.map((name) => muscle(name, row.id))
    return {
      id: uuidV5(`${SOURCE}:${row.id}`),
      source: SOURCE,
      key: row.id,
      name: row.name.trim(),
      namePl: null,
      category: known(category, EXERCISE_CATEGORIES, 'category', row.id),
      equipment: known(equipment, EQUIPMENT, 'equipment', row.id),
      mechanic: row.mechanic === 'compound' || row.mechanic === 'isolation' ? row.mechanic : null,
      tracking: trackingOf(row, category, equipment),
      primaryMuscles,
      secondaryMuscles: row.secondaryMuscles.map((name) => muscle(name, row.id)).filter((name) => !primaryMuscles.includes(name))
    }
  })
}

/** The open list as the catalogue already has it: between builds these rows change only in the Polish name and in what CORRECTIONS says. */
function fromCatalogue(): Entry[] {
  const rows = read<{ exercises: (Omit<Entry, 'source'> & { source?: string })[] }>('exercise-catalog.json').exercises
  return rows
    .filter((row) => (row.source ?? SOURCE) === SOURCE)
    .map(({ id, key, name, category, equipment, mechanic, tracking, primaryMuscles, secondaryMuscles }) => ({ id, source: SOURCE, key, name, namePl: null, category, equipment, mechanic, tracking, primaryMuscles, secondaryMuscles }))
}

/** Our own exercises: each says everything itself. */
function own(): Entry[] {
  return read<Record<string, unknown>[]>('exercise-own.json').map((row) => {
    const key = String(row.key)
    if (!/^[a-z0-9]+(-[a-z0-9]+)+$/.test(key)) throw new Error(`exercise-own.json: the key "${key}" is not lowercase words joined by "-"`)
    const text = (field: string): string => {
      const value = row[field]
      if (typeof value !== 'string' || value.trim() !== value || value === '') throw new Error(`${key}: "${field}" is missing or has spaces around it`)
      return value
    }
    const muscles = (field: string): Muscle[] => {
      const value = row[field]
      if (!Array.isArray(value)) throw new Error(`${key}: "${field}" is not a list`)
      return value.map((name) => known(name, MUSCLES, 'muscle', key))
    }
    const primaryMuscles = muscles('primaryMuscles')
    const secondaryMuscles = muscles('secondaryMuscles')
    if (primaryMuscles.length === 0) throw new Error(`${key}: no primary muscle`)
    if (new Set([...primaryMuscles, ...secondaryMuscles]).size !== primaryMuscles.length + secondaryMuscles.length) throw new Error(`${key}: a muscle is listed twice`)
    const equipment = known(row.equipment, EQUIPMENT, 'equipment', key)
    const tracking = known(row.tracking, TRACKING, 'tracking', key)
    if (equipment === 'bodyweight' && tracking === 'weight_reps') throw new Error(`${key}: an exercise done with the body is not logged with a load alone`)
    return {
      id: uuidV5(`${OWN}:${key}`),
      source: OWN,
      key,
      name: text('name'),
      namePl: text('namePl'),
      category: known(row.category, EXERCISE_CATEGORIES, 'category', key),
      equipment,
      mechanic: row.mechanic === null ? null : known(row.mechanic, ['compound', 'isolation'] as const, 'mechanic', key),
      tracking,
      primaryMuscles,
      secondaryMuscles
    }
  })
}

/**
 * Rows of the open list that say something the exercise plainly is not. Only the kind, the equipment
 * and the muscles: how a set is tracked stays as it was, because logged sets would lose their meaning.
 */
const CORRECTIONS: Record<string, Partial<Pick<Entry, 'category' | 'equipment' | 'primaryMuscles' | 'secondaryMuscles'>>> = {
  // The leg is pulled in against the cable. The list says quadriceps and has no adductors at all.
  Cable_Hip_Adduction: { primaryMuscles: ['adductors'], secondaryMuscles: [] },
  // A plate held in both hands, not a barbell.
  Car_Drivers: { equipment: 'other' },
  // The name says which bar.
  'Close-Grip_EZ_Bar_Curl': { equipment: 'ez_bar' },
  Decline_EZ_Bar_Triceps_Extension: { equipment: 'ez_bar' },
  // A jump from both legs. The list puts the hamstrings first and the quadriceps among the helpers.
  Front_Box_Jump: { primaryMuscles: ['quadriceps'], secondaryMuscles: ['abductors', 'adductors', 'calves', 'glutes', 'hamstrings'] },
  // The list has the lats alone, for a throw that bends the whole trunk.
  Overhead_Slam: { secondaryMuscles: ['abdominals', 'shoulders'] },
  // A band around the ankles.
  Seated_Band_Hamstring_Curl: { equipment: 'bands' },
  // Filed under stretching, though what the list itself says to do in them is work for the muscles. How
  // a set is tracked stays: people have sets of these in seconds.
  Lower_Back_Curl: { category: 'strength' },
  Scissor_Kick: { category: 'strength' },
  Sit_Squats: { category: 'strength' },
  Stomach_Vacuum: { category: 'strength' },
  Superman: { category: 'strength' },
  Toe_Touchers: { category: 'strength' },
  // Jumps, under stretching and strength.
  Freehand_Jump_Squat: { category: 'plyometrics' },
  Frog_Hops: { category: 'plyometrics' },
  Split_Squats: { category: 'plyometrics' },
  Weighted_Jump_Squat: { category: 'plyometrics' },
  // Palms pressed together, with nothing thrown and nobody jumping.
  Isometric_Chest_Squeezes: { category: 'strength' }
}

const input = process.argv[2]
const open = (input ? fromUpstream(input) : fromCatalogue()).map((row) => ({ ...row, ...CORRECTIONS[row.key], namePl: namesPl[row.key] ?? null }))

const corrected = Object.keys(CORRECTIONS).filter((key) => !open.some((row) => row.key === key))
if (corrected.length > 0) throw new Error(`a correction is for an exercise the source does not have: ${corrected.join(', ')}`)

const keys = new Set(open.map((row) => row.key))
const strangers = Object.keys(namesPl).filter((key) => !keys.has(key))
if (strangers.length > 0) throw new Error(`exercise-names-pl.json names exercises the source does not have: ${strangers.join(', ')}`)

const exercises: Whole[] = [...open, ...own()].map((row) => ({ ...row, muscleParts: partsOfExercise(row) })).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))

const excepted = EXCEPTION_NAMES.filter((name) => !exercises.some((exercise) => exercise.name === name))
if (excepted.length > 0) throw new Error(`muscle-parts.ts has exceptions for exercises that are not there: ${excepted.join(', ')}`)

// A person picks an exercise by its name: two with one name could not be told apart.
const fold = (name: string): string => name.toLowerCase().replace(/\s+/g, ' ')
for (const field of ['name', 'namePl'] as const) {
  const names = exercises.map((exercise) => exercise[field]).filter((name) => name !== null).map(fold)
  const repeated = names.filter((name, index) => names.indexOf(name) !== index)
  if (repeated.length > 0) throw new Error(`two exercises share the ${field === 'name' ? 'English' : 'Polish'} name: ${[...new Set(repeated)].join(', ')}`)
}
if (new Set(exercises.map((exercise) => exercise.key)).size !== exercises.length) throw new Error('two exercises got the same key')
if (new Set(exercises.map((exercise) => exercise.id)).size !== exercises.length) throw new Error('two exercises got the same id')

// One exercise per line: a change of a source shows up as a readable diff.
const lines = exercises.map((exercise) => `    ${JSON.stringify(exercise)}`).join(',\n')
const header = {
  sources: [
    { source: SOURCE, version: VERSION, license: 'Unlicense', url: 'https://github.com/yuhonas/free-exercise-db' },
    { source: OWN, note: 'Written for this app: data/exercise-own.json.' }
  ]
}
writeFileSync(resolve(data, 'exercise-catalog.json'), `{\n  "meta": ${JSON.stringify(header)},\n  "exercises": [\n${lines}\n  ]\n}\n`)

const tracked = (tracking: Tracking) => exercises.filter((exercise) => exercise.tracking === tracking).length
const from = (source: string) => exercises.filter((exercise) => exercise.source === source).length
console.log(`${exercises.length} exercises: ${from(SOURCE)} from the open list, ${from(OWN)} of our own (${exercises.filter((exercise) => exercise.namePl).length} with a Polish name)`)
console.log(`with a load: ${tracked('weight_reps')}, with the body: ${tracked('bodyweight_reps')}, timed: ${tracked('duration')}`)
