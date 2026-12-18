import type { HabitInput } from '@baseline/shared'
import { useQuery, useQueryCache } from '@pinia/colada'

export const HABITS_KEY = ['habits']

/** Every habit of the person, archived ones included. */
export function useHabitList() {
  const api = useApi()
  return useQuery({
    key: HABITS_KEY,
    query: () => unwrap(api.GET('/api/v1/habits')).then(list => list.items)
  })
}

/**
 * Creating, changing and removing habits. Unlike ticking one off, these need a connection:
 * they are rare, and a habit that exists only on one device would be a puzzle later.
 */
export function useHabitActions() {
  const api = useApi()
  const cache = useQueryCache()
  const today = useTodayStore()

  async function refresh() {
    await cache.invalidateQueries({ key: HABITS_KEY })
    await today.load()
  }

  async function save(id: string, habit: Omit<HabitInput, 'effectiveFrom'>) {
    // The fields with a default in the contract are required in the generated type; say them out loud.
    const body = { ...habit, archived: habit.archived ?? false, auto: habit.auto ?? null, time: habit.time ?? null, effectiveFrom: today.currentDate() }
    const saved = await unwrap(api.PUT('/api/v1/habits/{id}', { params: { path: { id } }, body }))
    await refresh()
    return saved
  }

  async function remove(id: string) {
    await unwrap(api.DELETE('/api/v1/habits/{id}', { params: { path: { id } } }))
    await refresh()
  }

  return { save, remove }
}
