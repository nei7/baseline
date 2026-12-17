import { type GoalInput, type ProgressOverview, newId } from '@baseline/shared'

/** The progress screen: the year, achievements, the challenges of the week and goals. Needs a connection. */
export const useProgressStore = defineStore('progress', () => {
  const api = useApi()
  const today = useTodayStore()

  const overview = ref<ProgressOverview | null>(null)
  const errorKey = ref<string | null>(null)

  async function load() {
    errorKey.value = null
    try {
      overview.value = await unwrap(api.GET('/api/v1/progress/overview', { params: { query: { date: today.currentDate() } } }))
    } catch (error) {
      if (!overview.value) errorKey.value = problemMessageKey(error)
    }
  }

  async function saveGoal(id: string | null, goal: Omit<GoalInput, 'date'>) {
    await unwrap(api.PUT('/api/v1/goals/{id}', { params: { path: { id: id ?? newId() } }, body: { ...goal, date: today.currentDate() } }))
    await load()
  }

  async function removeGoal(id: string) {
    await unwrap(api.DELETE('/api/v1/goals/{id}', { params: { path: { id } } }))
    await load()
  }

  function reset() {
    overview.value = null
    errorKey.value = null
  }

  return { overview, errorKey, load, saveGoal, removeGoal, reset }
})
