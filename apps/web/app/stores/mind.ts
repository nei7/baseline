import { type Checkin, type JournalEntry, type JournalEntryInput, addDays } from '@baseline/shared'
import { deleteCached, localDb } from '~/offline/db'

/** How far back the journal and the check-ins of the overview go. */
const OVERVIEW_DAYS = 60

/**
 * The journal, and the mood of the last weeks.
 *
 * Writing happens where a person is, with or without a connection, so journal entries go through
 * the outbox like habits do. Nothing of the journal is kept on the device beyond the changes
 * still waiting to be sent.
 */
export const useMindStore = defineStore('mind', () => {
  const session = useSessionStore()
  const today = useTodayStore()
  const outbox = useOutbox()
  const api = useApi()

  const entries = ref<JournalEntry[]>([])
  const checkins = ref<Checkin[]>([])
  const loaded = ref(false)
  const errorKey = ref<string | null>(null)
  const failed = ref(0)

  let changes = 0

  /** The app once kept a safety plan here. The part is gone, and its copy goes from the device too. */
  function forgetPlan() {
    const userId = session.me?.user.id
    if (userId) void deleteCached(localDb(userId), 'mind:safety-plan')
  }

  async function load() {
    errorKey.value = null
    forgetPlan()
    try {
      if (!(await outbox.flush())) throw new ApiProblem('network', 0)
      const asked = changes
      const to = today.currentDate()
      const from = addDays(to, -OVERVIEW_DAYS)
      const [journal, moods] = await Promise.all([
        unwrap(api.GET('/api/v1/journal', { params: { query: { from, to } } })),
        unwrap(api.GET('/api/v1/checkins', { params: { query: { from, to } } }))
      ])
      // Something was written here while the answers were on their way: they are out of date.
      if (asked !== changes || outbox.pending.value > 0) return
      entries.value = journal.items
      checkins.value = moods.items
      loaded.value = true
    } catch (error) {
      if (!loaded.value) errorKey.value = problemMessageKey(error)
    }
  }

  /** An entry of the journal by id: from what is on the screen, otherwise from the server. */
  async function fetchEntry(id: string): Promise<JournalEntry> {
    return entries.value.find(entry => entry.id === id) ?? (await unwrap(api.GET('/api/v1/journal/{id}', { params: { path: { id } } })))
  }

  const newestFirst = (a: JournalEntry, b: JournalEntry) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt.localeCompare(a.createdAt))

  /** Keeps an entry: shown at once, sent when there is a connection. */
  async function saveEntry(id: string, input: JournalEntryInput): Promise<boolean> {
    changes++
    const now = new Date().toISOString()
    const existing = entries.value.find(entry => entry.id === id)
    const entry: JournalEntry = { id, ...input, createdAt: existing?.createdAt ?? now, updatedAt: now }
    entries.value = [...entries.value.filter(other => other.id !== id), entry].sort(newestFirst)
    try {
      return await outbox.change({ method: 'PUT', path: `/api/v1/journal/${id}`, key: `journal:${id}`, body: input })
    } catch (error) {
      console.error('[mind] an entry could not be stored', error)
      failed.value++
      return false
    }
  }

  async function removeEntry(id: string): Promise<void> {
    changes++
    entries.value = entries.value.filter(entry => entry.id !== id)
    try {
      await outbox.change({ method: 'DELETE', path: `/api/v1/journal/${id}`, key: `journal:${id}` })
    } catch (error) {
      console.error('[mind] a removal could not be stored', error)
      failed.value++
    }
  }

  function reset() {
    entries.value = []
    checkins.value = []
    loaded.value = false
    errorKey.value = null
  }

  return { entries, checkins, loaded, errorKey, failed, load, fetchEntry, saveEntry, removeEntry, reset }
})
