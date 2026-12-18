import { type Night, addDays } from '@baseline/shared'

/** How far back the nights go: two months of a chart, with the usual range of every night in its second half. */
const NIGHTS_DAYS = 60

/**
 * Nights measured by a strap or a watch. They come from the phone of the person, so this app only
 * shows them, and it keeps no copy: without a connection there is nothing to show.
 */
export const useNightsStore = defineStore('nights', () => {
  const today = useTodayStore()
  const api = useApi()

  /** Oldest first. */
  const nights = ref<Night[]>([])
  const loaded = ref(false)
  const errorKey = ref<string | null>(null)

  async function load() {
    errorKey.value = null
    try {
      const to = today.currentDate()
      nights.value = (await unwrap(api.GET('/api/v1/nights', { params: { query: { from: addDays(to, -NIGHTS_DAYS), to } } }))).items
      loaded.value = true
    } catch (error) {
      if (!loaded.value) errorKey.value = problemMessageKey(error)
    }
  }

  /** The night that ended on a day, when there is one. */
  const nightOf = (date: string): Night | null => nights.value.find(night => night.date === date) ?? null

  function reset() {
    nights.value = []
    loaded.value = false
    errorKey.value = null
  }

  return { nights, loaded, errorKey, load, nightOf, reset }
})
