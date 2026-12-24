import { TRY_DAYS, addDays } from '@baseline/shared'
import { useQuery } from '@pinia/colada'

/**
 * The apps and the projects a condition of a rule can be narrowed to: those most in front on the
 * days a rule is tried on. Asked only where a rule has something to pick among, or names to say.
 * They are a convenience: without an answer the lists are empty, and a rule is still made and
 * said, with the ids of apps in place of their names.
 */
export function useRuleChoices(wanted: () => boolean) {
  const api = useApi()
  const today = useTodayStore()

  const { data } = useQuery({
    key: () => ['rule-choices', today.currentDate()],
    query: () => {
      const to = today.currentDate()
      return unwrap(api.GET('/api/v1/time', { params: { query: { from: addDays(to, 1 - TRY_DAYS), to } } }))
    },
    enabled: wanted
  })

  const apps = computed(() => (data.value?.apps ?? []).map(app => ({ id: app.id, name: app.name })))
  const projects = computed(() => (data.value?.projects ?? []).map(project => project.name))
  /** The names of apps by their ids, for a rule said in words. */
  const appNames = computed<Record<string, string>>(() => Object.fromEntries(apps.value.map(app => [app.id, app.name])))

  return { apps, projects, appNames }
}
