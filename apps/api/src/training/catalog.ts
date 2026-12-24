/**
 * The exercise catalogue: data/exercise-catalog.json written to the `exercises` table. Runs with
 * the migrations, so every start of the server (and of the tests) has the catalogue of its own
 * version of the code. Rows are matched by id, which depends only on the exercise's source and
 * key, so running it again changes nothing, and a new version of the file updates what differs.
 *
 * The file has two sources: the open list `free-exercise-db` and `baseline`, the exercises
 * written for this app (scripts/build-exercise-catalog.ts).
 *
 * Nothing is ever deleted here: an exercise that disappears from the file stays, because plans
 * and workouts may point at it.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { sql } from 'drizzle-orm'
import type { Tx } from '../db/client'
import { exercises } from '../db/schema'

export interface CatalogExercise {
  id: string
  /** `free-exercise-db` or `baseline`. */
  source: string
  key: string
  name: string
  namePl: string | null
  category: string
  equipment: string
  mechanic: string | null
  tracking: string
  primaryMuscles: string[]
  secondaryMuscles: string[]
  muscleParts: string[]
}

export interface ExerciseCatalog {
  meta: { sources: { source: string, version?: string, license?: string, url?: string, note?: string }[] }
  exercises: CatalogExercise[]
}

let loaded: ExerciseCatalog | undefined

export function exerciseCatalog(): ExerciseCatalog {
  loaded ??= JSON.parse(readFileSync(resolve(import.meta.dirname, '../../data/exercise-catalog.json'), 'utf8')) as ExerciseCatalog
  return loaded
}

const CHUNK = 250

export async function seedExerciseCatalog(tx: Tx): Promise<void> {
  const { exercises: all } = exerciseCatalog()
  for (let start = 0; start < all.length; start += CHUNK) {
    const rows = all.slice(start, start + CHUNK).map((exercise) => ({
      id: exercise.id,
      userId: null,
      source: exercise.source,
      sourceKey: exercise.key,
      name: exercise.name,
      namePl: exercise.namePl,
      category: exercise.category,
      equipment: exercise.equipment,
      mechanic: exercise.mechanic,
      tracking: exercise.tracking,
      primaryMuscles: exercise.primaryMuscles,
      secondaryMuscles: exercise.secondaryMuscles,
      muscleParts: exercise.muscleParts
    }))
    await tx
      .insert(exercises)
      .values(rows)
      .onConflictDoUpdate({
        target: exercises.id,
        set: {
          sourceKey: sql`excluded.source_key`,
          name: sql`excluded.name`,
          namePl: sql`excluded.name_pl`,
          category: sql`excluded.category`,
          equipment: sql`excluded.equipment`,
          mechanic: sql`excluded.mechanic`,
          tracking: sql`excluded.tracking`,
          primaryMuscles: sql`excluded.primary_muscles`,
          secondaryMuscles: sql`excluded.secondary_muscles`,
          muscleParts: sql`excluded.muscle_parts`
        },
        // Rows that are already right are left alone, so their updated_at keeps meaning something.
        setWhere: sql`(${exercises.sourceKey}, ${exercises.name}, ${exercises.namePl}, ${exercises.category}, ${exercises.equipment}, ${exercises.mechanic}, ${exercises.tracking}, ${exercises.primaryMuscles}, ${exercises.secondaryMuscles}, ${exercises.muscleParts})
          is distinct from (excluded.source_key, excluded.name, excluded.name_pl, excluded.category, excluded.equipment, excluded.mechanic, excluded.tracking, excluded.primary_muscles, excluded.secondary_muscles, excluded.muscle_parts)`
      })
  }
}
