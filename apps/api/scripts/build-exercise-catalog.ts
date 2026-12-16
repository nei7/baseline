/**
 * Builds data/exercise-catalog.json, the exercises every person starts with, from the open
 * "free-exercise-db" list (https://github.com/yuhonas/free-exercise-db, The Unlicense).
 *
 *   curl -L -o /tmp/exercises.json https://raw.githubusercontent.com/yuhonas/free-exercise-db/v1.1.0/dist/exercises.json
 *   pnpm --filter @baseline/api catalog:exercises /tmp/exercises.json
 *
 * Taken from the source: names, equipment, muscles and the kind of exercise. Left out: the
 * pictures, whose origin is unclear, and the instructions, which are in English only.
 * Added here: Polish names for the common exercises (data/exercise-names-pl.json), how a set is
 * tracked, and an id that depends only on the key, so building again gives the same ids.
 *
 * The result is committed. The server writes it to the database when it starts (src/training/catalog.ts).
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { EQUIPMENT, EXERCISE_CATEGORIES, type Equipment, type ExerciseCategory, MUSCLES, type Muscle, type Tracking } from '@baseline/shared'

const SOURCE = 'free-exercise-db'
const VERSION = '1.1.0'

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

function known<T extends string>(value: string, allowed: readonly T[], what: string, key: string): T {
  if (!(allowed as readonly string[]).includes(value)) throw new Error(`${key}: unknown ${what} "${value}"`)
  return value as T
}

const muscle = (name: string, key: string): Muscle => known(name.replaceAll(' ', '_'), MUSCLES, 'muscle', key)

/** Holds and stretches are timed; the rest is counted in reps, with a load or with the body. */
function trackingOf(row: Upstream, category: ExerciseCategory, equipment: Equipment): Tracking {
  if (row.force === 'static' || category === 'stretching' || category === 'cardio') return 'duration'
  return equipment === 'bodyweight' ? 'bodyweight_reps' : 'weight_reps'
}

const input = process.argv[2]
if (!input) {
  console.error('usage: build-exercise-catalog.ts <path to dist/exercises.json of free-exercise-db>')
  process.exit(2)
}

const data = resolve(import.meta.dirname, '../data')
const upstream = JSON.parse(readFileSync(input, 'utf8')) as Upstream[]
const namesPl = JSON.parse(readFileSync(resolve(data, 'exercise-names-pl.json'), 'utf8')) as Record<string, string>

const keys = new Set(upstream.map((row) => row.id))
const strangers = Object.keys(namesPl).filter((key) => !keys.has(key))
if (strangers.length > 0) throw new Error(`exercise-names-pl.json names exercises the source does not have: ${strangers.join(', ')}`)
const polish = Object.values(namesPl)
const repeated = polish.filter((name, index) => polish.indexOf(name) !== index)
if (repeated.length > 0) throw new Error(`exercise-names-pl.json gives the same name to two exercises: ${repeated.join(', ')}`)

const exercises = upstream
  .map((row) => {
    const category = CATEGORY_NAMES[row.category]
    const equipment = EQUIPMENT_NAMES[row.equipment ?? 'other']
    if (!category || !equipment) throw new Error(`${row.id}: unknown category "${row.category}" or equipment "${row.equipment}"`)
    const primaryMuscles = row.primaryMuscles.map((name) => muscle(name, row.id))
    return {
      id: uuidV5(`${SOURCE}:${row.id}`),
      key: row.id,
      name: row.name.trim(),
      namePl: namesPl[row.id] ?? null,
      category: known(category, EXERCISE_CATEGORIES, 'category', row.id),
      equipment: known(equipment, EQUIPMENT, 'equipment', row.id),
      mechanic: row.mechanic === 'compound' || row.mechanic === 'isolation' ? row.mechanic : null,
      tracking: trackingOf(row, category, equipment),
      primaryMuscles,
      secondaryMuscles: row.secondaryMuscles.map((name) => muscle(name, row.id)).filter((name) => !primaryMuscles.includes(name))
    }
  })
  .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))

if (new Set(exercises.map((exercise) => exercise.id)).size !== exercises.length) throw new Error('two exercises got the same id')

// One exercise per line: a change of the source shows up as a readable diff.
const lines = exercises.map((exercise) => `    ${JSON.stringify(exercise)}`).join(',\n')
const header = { source: SOURCE, version: VERSION, license: 'Unlicense', url: 'https://github.com/yuhonas/free-exercise-db' }
writeFileSync(resolve(data, 'exercise-catalog.json'), `{\n  "meta": ${JSON.stringify(header)},\n  "exercises": [\n${lines}\n  ]\n}\n`)

const tracked = (tracking: Tracking) => exercises.filter((exercise) => exercise.tracking === tracking).length
console.log(`${exercises.length} exercises (${exercises.filter((exercise) => exercise.namePl).length} with a Polish name)`)
console.log(`with a load: ${tracked('weight_reps')}, with the body: ${tracked('bodyweight_reps')}, timed: ${tracked('duration')}`)
