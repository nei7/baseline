import { isProblem } from '@baseline/api-client'
import {
  type AssistantAction,
  type AssistantEvent,
  type AssistantMessage,
  type AssistantSettingsInput,
  type AssistantState,
  type AssistantSummary,
  type AssistantWeekly,
  type Conversation,
  type ConversationView,
  type LocalDate,
  type SummaryKind,
  type WeekList,
  type WeekReview,
  mentionsSelfHarm,
  newId,
  startOfIsoWeek
} from '@baseline/shared'

/** The answer being written: what has arrived of it so far. */
export interface Writing {
  text: string
  /** The tool the assistant is looking something up with, until words come again. */
  tool: string | null
  actions: AssistantAction[]
  crisis: boolean
}

/** How often to look whether an answer that is being written elsewhere is ready. */
const POLL_MS = 3000

/**
 * The assistant. Conversations live on the server only and need a connection: nothing said here
 * is kept on the device.
 */
export const useAssistantStore = defineStore('assistant', () => {
  const api = useApi()
  const today = useTodayStore()

  /** null until the server has said whether there is an assistant at all. */
  const state = ref<AssistantState | null>(null)
  const conversations = ref<Conversation[]>([])
  const summaries = ref<Record<SummaryKind, AssistantSummary | null>>({ day: null, week: null })
  /** The weeks that have a review, newest first. */
  const weeks = ref<WeekList['items']>([])

  const conversation = ref<Conversation | null>(null)
  const messages = ref<AssistantMessage[]>([])
  const writing = ref<Writing | null>(null)
  /** Why the last answer did not come. */
  const failure = ref<string | null>(null)

  /** Which conversation is on the screen: answers to an earlier one must not land in a later one. */
  let shown = ''
  let poll: ReturnType<typeof setTimeout> | undefined

  const ready = computed(() => state.value !== null && state.value.available && state.value.enabled)
  /** The last question is still without an answer, and nobody is writing one. */
  const unanswered = computed(() => writing.value === null && messages.value.at(-1)?.role === 'user')

  async function loadState() {
    try {
      state.value = await unwrap(api.GET('/api/v1/assistant'))
    } catch {
      // What was known stays; the screens of the assistant say themselves when there is no connection.
    }
  }

  async function saveSettings(input: AssistantSettingsInput) {
    state.value = await unwrap(api.PUT('/api/v1/assistant/settings', { body: input }))
  }

  /** Whether the review of the week is written by itself on Monday, and from which hour. */
  async function saveWeekly(weekly: AssistantWeekly) {
    state.value = await unwrap(api.PUT('/api/v1/assistant/weekly', { body: weekly }))
  }

  /** The front page: earlier conversations, the summaries of today and this week, and the weeks reviewed before. */
  async function loadFront() {
    const [list, written] = await Promise.all([
      unwrap(api.GET('/api/v1/assistant/conversations')),
      unwrap(api.GET('/api/v1/assistant/summaries', { params: { query: { date: today.currentDate() } } })),
      loadWeeks(),
      loadState()
    ])
    conversations.value = list.items
    summaries.value = written
  }

  async function loadWeeks() {
    weeks.value = (await unwrap(api.GET('/api/v1/assistant/weeks'))).items
  }

  /** The review of the week a day belongs to; null when nobody wrote one. */
  async function loadWeek(date: LocalDate): Promise<WeekReview | null> {
    try {
      return await unwrap(api.GET('/api/v1/assistant/weeks/{date}', { params: { path: { date } } }))
    } catch (error) {
      if (error instanceof ApiProblem && error.code === 'not_found') return null
      throw error
    }
  }

  /**
   * Has the review of a week written, in place of an earlier one, and answers with it. `to` is the
   * last day it counts: today in the week that goes on, the Sunday of one that is over.
   */
  async function writeWeek(to: LocalDate): Promise<WeekReview | null> {
    const short = await unwrap(api.PUT('/api/v1/assistant/summaries/{kind}/{date}', { params: { path: { kind: 'week', date: to } } }))
    // The card of this week on the front page is the short form of the same review.
    if (startOfIsoWeek(to) === startOfIsoWeek(today.currentDate())) summaries.value.week = short
    void loadState()
    void loadWeeks().catch(() => undefined)
    return loadWeek(to)
  }

  function show(view: ConversationView) {
    conversation.value = view.conversation
    messages.value = view.messages
    clearTimeout(poll)
    if (view.running) {
      // Written by a request that lost its listener: wait for it here.
      writing.value = { text: '', tool: null, actions: [], crisis: false }
      poll = setTimeout(() => void open(view.conversation.id).catch(() => undefined), POLL_MS)
    } else {
      writing.value = null
    }
  }

  /** Puts a conversation on the screen. */
  async function open(id: string) {
    if (shown !== id) {
      shown = id
      conversation.value = null
      messages.value = []
      writing.value = null
      failure.value = null
    }
    const view = await unwrap(api.GET('/api/v1/assistant/conversations/{id}', { params: { path: { id } } }))
    if (shown === id) show(view)
  }

  function leave() {
    clearTimeout(poll)
  }

  /** An empty conversation; it comes to be on the server with its first question. */
  function begin(): string {
    clearTimeout(poll)
    shown = newId()
    conversation.value = null
    messages.value = []
    writing.value = null
    failure.value = null
    return shown
  }

  async function stream(conversationId: string, question: Pick<AssistantMessage, 'id' | 'text'>) {
    const response = await fetch(`/api/v1/assistant/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: question.id, text: question.text, date: today.currentDate() })
    }).catch(() => {
      throw new ApiProblem('network', 0)
    })
    if (!response.ok || !response.body) {
      const problem: unknown = await response.json().catch(() => null)
      throw isProblem(problem) ? new ApiProblem(problem.code, problem.status) : new ApiProblem('unknown', response.status)
    }
    for await (const data of readEvents(response.body)) {
      const event = JSON.parse(data) as AssistantEvent
      if (event.type === 'failed') throw new ApiProblem(event.code, 0)
      if (shown !== conversationId) {
        if (event.type === 'done') return
        continue
      }
      if (event.type === 'done') {
        messages.value = [...messages.value, event.message]
        writing.value = null
        return
      }
      const draft = writing.value
      if (!draft) continue
      if (event.type === 'text') Object.assign(draft, { text: draft.text + event.text, tool: null })
      else if (event.type === 'tool') draft.tool = event.name
      else if (event.type === 'action') draft.actions.push(event.action)
      else draft.crisis = true
    }
    // The connection ended before the answer did.
    throw new ApiProblem('network', 0)
  }

  async function answerTo(conversationId: string, question: Pick<AssistantMessage, 'id' | 'text'>) {
    failure.value = null
    writing.value = { text: '', tool: null, actions: [], crisis: false }
    try {
      await stream(conversationId, question)
      void loadState()
      // The first answer: the conversation now exists and has a title.
      if (conversation.value === null && shown === conversationId) await open(conversationId).catch(() => undefined)
    } catch (error) {
      if (shown !== conversationId) return
      // The server writes to the end even when the line breaks: look whether it still does, or is done.
      const lost = error instanceof ApiProblem && (error.code === 'network' || error.code === 'conflict')
      if (lost && (await open(conversationId).then(() => writing.value !== null || messages.value.at(-1)?.role === 'assistant', () => false))) return
      if (shown !== conversationId) return
      writing.value = null
      failure.value = problemMessageKey(error)
    }
  }

  /** Asks a question in the conversation on the screen. */
  async function ask(text: string) {
    const conversationId = shown
    const question: AssistantMessage = { id: newId(), role: 'user', text, actions: [], crisis: mentionsSelfHarm(text), stopped: null, createdAt: new Date().toISOString() }
    messages.value = [...messages.value, question]
    await answerTo(conversationId, question)
  }

  /** Asks the last question again. The server goes on where it stopped and never answers twice. */
  async function retry() {
    const question = messages.value.at(-1)
    if (question?.role === 'user') await answerTo(shown, question)
  }

  /** Accepts or rejects a proposal, and lets the rest of the app see what it changed. */
  async function decide(action: AssistantAction, accept: boolean) {
    const decided = await unwrap(api.PUT('/api/v1/assistant/actions/{id}/decision', { params: { path: { id: action.id } }, body: { accept, date: today.currentDate() } }))
    const replaced = (actions: AssistantAction[]) => actions.map(other => (other.id === decided.id ? decided : other))
    messages.value = messages.value.map(message => ({ ...message, actions: replaced(message.actions) }))
    if (writing.value) writing.value.actions = replaced(writing.value.actions)
    if (decided.status === 'accepted') {
      const { kind } = decided.proposal
      if (kind === 'plan') void usePlannerStore().load()
      else if (kind === 'habit') void today.load()
      else if (kind === 'meal') void useNutritionStore().load(today.currentDate())
      else if (kind === 'recipe') void useRecipesStore().load()
      else void useTrainingStore().reload()
    }
  }

  async function removeConversation(id: string) {
    await unwrap(api.DELETE('/api/v1/assistant/conversations/{id}', { params: { path: { id } } }))
    conversations.value = conversations.value.filter(other => other.id !== id)
    if (shown === id) begin()
  }

  async function writeSummary(kind: SummaryKind) {
    summaries.value[kind] = await unwrap(api.PUT('/api/v1/assistant/summaries/{kind}/{date}', { params: { path: { kind, date: today.currentDate() } } }))
    void loadState()
    if (kind === 'week') void loadWeeks().catch(() => undefined)
  }

  function reset() {
    begin()
    state.value = null
    conversations.value = []
    summaries.value = { day: null, week: null }
    weeks.value = []
  }

  return {
    state,
    ready,
    conversations,
    summaries,
    weeks,
    conversation,
    messages,
    writing,
    failure,
    unanswered,
    loadState,
    saveSettings,
    saveWeekly,
    loadFront,
    loadWeeks,
    loadWeek,
    writeWeek,
    open,
    leave,
    begin,
    ask,
    retry,
    decide,
    removeConversation,
    writeSummary,
    reset
  }
})
