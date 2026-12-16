import {
  type Checkin,
  type JournalEntry,
  type JournalEntryInput,
  type QuestionnaireId,
  type QuestionnaireResponse,
  type QuestionnaireResponseInput,
  type SafetyPlan,
  type SafetyPlanInput,
  addDays
} from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'

const PLAN_KEY = 'mind:safety-plan'
/** How far back the journal and the check-ins of the overview go. */
const OVERVIEW_DAYS = 60

/**
 * The journal, the questionnaires, the mood of the last weeks and the safety plan.
 *
 * Writing happens where a person is, with or without a connection, so journal entries go through
 * the outbox like habits do. Nothing of the journal is kept on the device beyond the changes
 * still waiting to be sent. The one thing kept on purpose is the safety plan: it has to open in
 * the worst moment, whatever the connection.
 */
export const useMindStore = defineStore('mind', () => {
  const session = useSessionStore()
  const today = useTodayStore()
  const outbox = useOutbox()
  const api = useApi()

  const entries = ref<JournalEntry[]>([])
  const checkins = ref<Checkin[]>([])
  const responses = ref<Record<QuestionnaireId, QuestionnaireResponse[]>>({ phq9: [], gad7: [] })
  /** undefined: not known yet. null: the person has not written one. */
  const plan = ref<SafetyPlan | null | undefined>(undefined)
  const loaded = ref(false)
  const errorKey = ref<string | null>(null)
  const failed = ref(0)

  let changes = 0

  const db = () => {
    const userId = session.me?.user.id
    return userId ? localDb(userId) : null
  }

  async function keepPlan() {
    const local = db()
    if (local && plan.value !== undefined) await writeCached(local, PLAN_KEY, { plan: plan.value })
  }

  /** The safety plan as this device last saw it, for a moment without a connection. */
  async function restorePlan() {
    const local = db()
    if (plan.value !== undefined || !local) return
    const stored = await readCached<{ plan: SafetyPlan | null }>(local, PLAN_KEY)
    if (stored) plan.value = stored.plan
  }

  async function loadPlan() {
    await restorePlan()
    try {
      plan.value = (await unwrap(api.GET('/api/v1/safety-plan'))).plan
      await keepPlan()
    } catch {
      // The copy on the device, if there is one, stays on the screen.
    }
  }

  async function load() {
    errorKey.value = null
    void loadPlan()
    try {
      if (!(await outbox.flush())) throw new ApiProblem('network', 0)
      const asked = changes
      const to = today.currentDate()
      const from = addDays(to, -OVERVIEW_DAYS)
      const answersTo = (questionnaire: QuestionnaireId) => unwrap(api.GET('/api/v1/questionnaires/{questionnaire}/responses', { params: { path: { questionnaire } } }))
      const [journal, moods, phq9, gad7] = await Promise.all([
        unwrap(api.GET('/api/v1/journal', { params: { query: { from, to } } })),
        unwrap(api.GET('/api/v1/checkins', { params: { query: { from, to } } })),
        answersTo('phq9'),
        answersTo('gad7')
      ])
      // Something was written here while the answers were on their way: they are out of date.
      if (asked !== changes || outbox.pending.value > 0) return
      entries.value = journal.items
      checkins.value = moods.items
      responses.value = { phq9: phq9.items, gad7: gad7.items }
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

  // Questionnaires and the safety plan need a connection: the server works out the score, and a
  // plan that exists on one device only would be missing when it is needed on another.

  async function saveResponse(questionnaire: QuestionnaireId, input: QuestionnaireResponseInput) {
    const date = today.currentDate()
    const saved = await unwrap(api.PUT('/api/v1/questionnaires/{questionnaire}/responses/{date}', { params: { path: { questionnaire, date } }, body: input }))
    responses.value[questionnaire] = [...responses.value[questionnaire].filter(other => other.date !== date), saved.response].sort((a, b) => (a.date < b.date ? -1 : 1))
    return saved
  }

  async function removeResponse(questionnaire: QuestionnaireId, date: string) {
    await unwrap(api.DELETE('/api/v1/questionnaires/{questionnaire}/responses/{date}', { params: { path: { questionnaire, date } } }))
    responses.value[questionnaire] = responses.value[questionnaire].filter(other => other.date !== date)
  }

  async function savePlan(input: SafetyPlanInput) {
    const saved = await unwrap(api.PUT('/api/v1/safety-plan', { params: { query: { date: today.currentDate() } }, body: input }))
    plan.value = saved.plan
    await keepPlan()
    return saved
  }

  function reset() {
    entries.value = []
    checkins.value = []
    responses.value = { phq9: [], gad7: [] }
    plan.value = undefined
    loaded.value = false
    errorKey.value = null
  }

  return { entries, checkins, responses, plan, loaded, errorKey, failed, load, loadPlan, fetchEntry, saveEntry, removeEntry, saveResponse, removeResponse, savePlan, reset }
})
