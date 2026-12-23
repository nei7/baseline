/** The assistant: consent and budget, conversations, decisions on what it proposed, and summaries. */
import { createHash } from 'node:crypto'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import type { BetaContentBlock, BetaContentBlockParam, BetaMessage, BetaMessageParam, BetaToolResultBlockParam, MessageCreateParamsNonStreaming } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import Anthropic from '@anthropic-ai/sdk'
import {
  type AssistantAction,
  type AssistantAllow,
  type AssistantAsk,
  type AssistantEvent,
  type AssistantMessage,
  type AssistantSettingsInput,
  type AssistantState,
  type AssistantSummary,
  type AssistantWeekly,
  type Conversation,
  type ConversationView,
  DEFAULT_ALLOW,
  type ErrorCode,
  type LocalDate,
  type STOPPED_REASONS,
  type SummaryKind,
  type SummaryText,
  SummaryTextSchema,
  WEEKLY_TIME,
  type WantedFood,
  type WeekList,
  type WeekReview,
  addDays,
  addToShopping,
  isoWeekday,
  mentionsSelfHarm,
  newId,
  normaliseText,
  startOfIsoWeek
} from '@baseline/shared'
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm'
import { getProfile } from '../account/service'
import { config } from '../config'
import { derivedId } from '../db/catalog-id'
import { type Tx, db } from '../db/client'
import { assistantActions, assistantConversations, assistantMessages, assistantSettings, assistantSummaries, assistantUsage } from '../db/schema'
import { saveHabit } from '../habits/service'
import { ApiError } from '../http/errors'
import { saveRecipe } from '../nutrition/recipes'
import { saveEntry } from '../nutrition/service'
import { savePlannerItem } from '../planner/service'
import { listShopping, saveShoppingItem } from '../shopping/service'
import { listPrograms, saveExercise, saveProgram } from '../training/service'
import { FALLBACK, claude, hasClaude } from './claude'
import { assertReady, getSettings } from './consent'
import { hasFacts, readPeriod } from './facts'
import { CHAT_INSTRUCTIONS, SUMMARY_INSTRUCTIONS } from './prompt'
import { TOOL_DEFINITIONS, type ToolAnswer, runTool } from './tools'
import { failureOf, modelProblem, recordUsage, spentThisMonth } from './usage'
import { writeWeek } from './week'

type ConversationRow = typeof assistantConversations.$inferSelect
type MessageRow = typeof assistantMessages.$inferSelect
type ActionRow = typeof assistantActions.$inferSelect
type Stopped = (typeof STOPPED_REASONS)[number]

// ---- consent and budget -----------------------------------------------------------------------

export async function getState(userId: string, now: Date = new Date()): Promise<AssistantState> {
  const [{ enabled, allow, row }, spent] = await Promise.all([getSettings(userId), spentThisMonth(userId, now)])
  const available = hasClaude()
  return {
    available,
    enabled,
    allow,
    model: available ? config.assistant.chatModel : null,
    spentUsd: Math.round(spent / 10_000) / 100,
    budgetUsd: config.assistant.monthlyBudgetUsd,
    weekly: { on: row?.weeklyOn ?? false, time: row?.weeklyTime ?? WEEKLY_TIME }
  }
}

export async function saveSettings(userId: string, input: AssistantSettingsInput): Promise<AssistantState> {
  // An app from before a switch existed does not send it: the switch stays where it was.
  const before = (await getSettings(userId)).row?.allow
  const kept = (part: 'body' | 'screen' | 'coding'): boolean => input.allow[part] ?? before?.[part] ?? false
  const values = { enabled: input.enabled, allow: { ...input.allow, body: kept('body'), screen: kept('screen'), coding: kept('coding') } }
  await db.insert(assistantSettings).values({ userId, ...values }).onConflictDoUpdate({ target: assistantSettings.userId, set: values })
  return getState(userId)
}

/**
 * Whether the review of the week is written by itself, and from which hour of Monday. Apart from
 * the consent: an app that knows nothing of it never switches it off. Without the consent it
 * stays quiet all the same.
 */
export async function saveWeekly(userId: string, { on, time }: AssistantWeekly): Promise<AssistantState> {
  // Somebody who was never asked has no row yet; this one says what the screen showed them: nothing agreed to.
  await db
    .insert(assistantSettings)
    .values({ userId, enabled: false, allow: DEFAULT_ALLOW, weeklyOn: on, weeklyTime: time })
    .onConflictDoUpdate({ target: assistantSettings.userId, set: { weeklyOn: on, weeklyTime: time, weeklyTries: 0, weeklyProblem: null } })
  return getState(userId)
}

// ---- conversations ----------------------------------------------------------------------------

const EFFORT = 'medium'
/** Room for the model's reasoning as well as the answer. */
const MAX_TOKENS = 16_000
/** How many times one question may go back to the tools. */
const MAX_LOOKUPS = 8
/** An answer that has been running for longer than this was cut off by a restart. */
const STALE_MINUTES = 10

/** What every request of a conversation begins with. It must not change while the conversation goes on. */
const REQUEST = {
  ...FALLBACK,
  betas: [...FALLBACK.betas],
  model: config.assistant.chatModel,
  max_tokens: MAX_TOKENS,
  output_config: { effort: EFFORT },
  // The instructions and tools are cached on their own, the growing conversation behind them.
  system: [{ type: 'text', text: CHAT_INSTRUCTIONS, cache_control: { type: 'ephemeral' } }],
  cache_control: { type: 'ephemeral' },
  tools: TOOL_DEFINITIONS
} satisfies Omit<MessageCreateParamsNonStreaming, 'messages'>

/** The fingerprint of all that: a conversation from before a change cannot go on after it. */
export const RULES = createHash('sha256').update(JSON.stringify(REQUEST)).digest('hex').slice(0, 16)

const isRunning = (row: ConversationRow, now: Date): boolean => row.runningSince !== null && now.getTime() - row.runningSince.getTime() < STALE_MINUTES * 60_000

const toConversation = (row: ConversationRow): Conversation => ({
  id: row.id,
  title: row.title,
  open: row.rules === RULES,
  createdAt: row.createdAt.toISOString(),
  lastMessageAt: row.lastMessageAt.toISOString()
})

const toAction = (row: ActionRow): AssistantAction => ({
  id: row.id,
  proposal: row.proposal,
  status: row.status as AssistantAction['status'],
  createdAt: row.createdAt.toISOString(),
  decidedAt: row.decidedAt?.toISOString() ?? null
})

const textsOf = (content: unknown[]): string[] =>
  content.flatMap((block) => (typeof block === 'object' && block !== null && 'type' in block && block.type === 'text' && 'text' in block && typeof block.text === 'string' && block.text.trim() !== '' ? [block.text.trim()] : []))

const STOPS: Record<string, Stopped> = { refusal: 'refusal', max_tokens: 'length', model_context_window_exceeded: 'length', tool_use: 'length', schema_enforcement_failed: 'length' }

/** Stops after which what came is not an answer: declined, or cut off where the input of a tool did not fit its schema. */
const BROKEN_STOPS = new Set<string | null>(['refusal', 'schema_enforcement_failed'])

/** The rows of one question and its answer, as the person sees them. */
function toMessages(rows: MessageRow[], actions: ActionRow[]): AssistantMessage[] {
  const question = rows.find((row) => row.kind === 'question')
  if (!question) return []
  // The question is the last text; before it stands the note from the app.
  const text = textsOf(question.content).at(-1) ?? ''
  const asked: AssistantMessage = { id: question.id, role: 'user', text, actions: [], crisis: question.crisis, stopped: null, createdAt: question.createdAt.toISOString() }
  const answer = rows.find((row) => row.kind === 'answer')
  if (!answer) return [asked]
  return [
    asked,
    {
      id: answer.id,
      role: 'assistant',
      text: rows.filter((row) => row.kind === 'lookup' || row.kind === 'answer').flatMap((row) => textsOf(row.content)).join('\n\n'),
      actions: actions.filter((action) => action.turnId === question.turnId).map(toAction),
      crisis: rows.some((row) => row.kind !== 'question' && row.crisis),
      stopped: answer.stopReason ? (STOPS[answer.stopReason] ?? null) : null,
      createdAt: answer.createdAt.toISOString()
    }
  ]
}

const loadMessages = (userId: string, conversationId: string): Promise<MessageRow[]> =>
  db
    .select()
    .from(assistantMessages)
    .where(and(eq(assistantMessages.conversationId, conversationId), eq(assistantMessages.userId, userId)))
    .orderBy(asc(assistantMessages.seq))

const loadActions = (userId: string, conversationId: string): Promise<ActionRow[]> =>
  db
    .select()
    .from(assistantActions)
    .where(and(eq(assistantActions.conversationId, conversationId), eq(assistantActions.userId, userId)))
    .orderBy(asc(assistantActions.createdAt), asc(assistantActions.id))

function byTurn(rows: MessageRow[]): MessageRow[][] {
  const turns = new Map<string, MessageRow[]>()
  for (const row of rows) turns.set(row.turnId, [...(turns.get(row.turnId) ?? []), row])
  return [...turns.values()]
}

export async function listConversations(userId: string): Promise<Conversation[]> {
  const rows = await db.select().from(assistantConversations).where(eq(assistantConversations.userId, userId)).orderBy(desc(assistantConversations.lastMessageAt)).limit(50)
  return rows.map(toConversation)
}

async function ownConversation(userId: string, id: string): Promise<ConversationRow> {
  const [row] = await db
    .select()
    .from(assistantConversations)
    .where(and(eq(assistantConversations.id, id), eq(assistantConversations.userId, userId)))
  if (!row) throw new ApiError(404, 'not_found', 'No conversation with this id.')
  return row
}

export async function getConversation(userId: string, id: string, now: Date = new Date()): Promise<ConversationView> {
  const row = await ownConversation(userId, id)
  const [messages, actions] = await Promise.all([loadMessages(userId, id), loadActions(userId, id)])
  return { conversation: toConversation(row), messages: byTurn(messages).flatMap((turn) => toMessages(turn, actions)), running: isRunning(row, now) }
}

/** Removes a conversation and every word of it. What was accepted from it stays in the app. */
export async function removeConversation(userId: string, id: string): Promise<void> {
  await db.delete(assistantConversations).where(and(eq(assistantConversations.id, id), eq(assistantConversations.userId, userId)))
}

/**
 * The conversation as the model gets it. A question it declined is left out together with
 * everything looked up for it: repeated, it would be declined again and again.
 */
function toHistory(rows: MessageRow[]): BetaMessageParam[] {
  const declined = new Set(rows.filter((row) => row.stopReason === 'refusal').map((row) => row.turnId))
  return rows
    .filter((row) => row.content.length > 0 && !declined.has(row.turnId))
    .map((row) => ({ role: row.kind === 'question' || row.kind === 'results' ? 'user' : 'assistant', content: row.content as BetaContentBlockParam[] }))
}

/**
 * An answer as it has to be sent back. When another model stepped in half way, the reasoning and
 * the tool calls of the first one are left behind; its text and the mark of the switch stay.
 */
export function sendable(content: BetaContentBlock[]): BetaContentBlock[] {
  const switched = content.findLastIndex((block) => block.type === 'fallback')
  return content.filter((block, index) => index >= switched || block.type === 'text' || block.type === 'fallback')
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** What a proposal was, for the note to the model. */
function wordsFor(proposal: AssistantAction['proposal']): string {
  switch (proposal.kind) {
    case 'plan': return 'items for the plan you proposed'
    case 'meal': return 'a meal you proposed'
    case 'habit': return `the habit "${proposal.habit.name}"`
    case 'shopping': return 'items for the shopping list you proposed'
    case 'exercise': return `the exercise "${proposal.exercise.name}"`
    case 'program': return `the training plan "${proposal.program.name}"`
    case 'recipe': return `the recipe "${proposal.recipe.name}"`
  }
}

/** The note from the app in front of a question: what changes from day to day, and what was decided. */
async function noteFor(userId: string, date: LocalDate, decided: ActionRow[], now: Date): Promise<string> {
  const profile = await getProfile(userId)
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: profile?.timeZone ?? 'Europe/Warsaw' }).format(now)
  const lines = [`Today is ${WEEKDAYS[isoWeekday(date) - 1]}, ${date}. It is ${time}.`]
  for (const action of decided) {
    const what = wordsFor(action.proposal)
    lines.push(action.status === 'accepted' ? `The person accepted ${what}; it is in the app now.` : `The person rejected ${what}.`)
  }
  return `<app>\n${lines.join('\n')}\n</app>`
}

const titleOf = (text: string): string => {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length <= 60 ? line : `${line.slice(0, 59).trimEnd()}…`
}

export interface Turn {
  userId: string
  conversationId: string
  ask: AssistantAsk
  allow: AssistantAllow
  /** The answer, when this question was answered before: the request is a repeat. */
  answered: AssistantMessage | null
}

/**
 * Takes a question in: everything that can go wrong before the model is asked goes wrong here,
 * as an ordinary error. Afterwards the question is stored and the conversation is held for
 * `answer`, which lets it go. The same question sent again is not asked twice.
 */
export async function ask(userId: string, conversationId: string, input: AssistantAsk, now: Date = new Date()): Promise<Turn> {
  const allow = await assertReady(userId, now)
  const stale = new Date(now.getTime() - STALE_MINUTES * 60_000)
  return db.transaction(async (tx) => {
    await tx.insert(assistantConversations).values({ id: conversationId, userId, title: titleOf(input.text), rules: RULES, lastMessageAt: now }).onConflictDoNothing()
    const [conversation] = await tx
      .select()
      .from(assistantConversations)
      .where(and(eq(assistantConversations.id, conversationId), eq(assistantConversations.userId, userId)))
      .for('update')
    if (!conversation) throw new ApiError(404, 'not_found', 'No conversation with this id.')

    const rows = await tx.select().from(assistantMessages).where(eq(assistantMessages.conversationId, conversationId)).orderBy(asc(assistantMessages.seq))
    const turn = rows.filter((row) => row.turnId === input.id)
    const base = { userId, conversationId, ask: input, allow }
    if (turn.some((row) => row.kind === 'answer')) {
      const actions = await tx.select().from(assistantActions).where(eq(assistantActions.turnId, input.id))
      return { ...base, answered: toMessages(turn, actions).at(-1) ?? null }
    }

    if (conversation.rules !== RULES) throw new ApiError(409, 'conflict', 'This conversation began under older rules. Start a new one.')
    const [held] = await tx
      .update(assistantConversations)
      .set({ runningSince: now, lastMessageAt: now })
      .where(and(eq(assistantConversations.id, conversationId), or(isNull(assistantConversations.runningSince), lt(assistantConversations.runningSince, stale))))
      .returning({ id: assistantConversations.id })
    if (!held) throw new ApiError(409, 'conflict', 'The previous answer is still being written.')

    if (turn.length === 0) {
      // Any other id is a question of its own; one that exists elsewhere belongs to somebody else's conversation.
      const decided = await tx
        .update(assistantActions)
        .set({ reportedAt: now })
        .where(and(eq(assistantActions.conversationId, conversationId), isNotNull(assistantActions.decidedAt), isNull(assistantActions.reportedAt)))
        .returning()
      const content = [
        { type: 'text', text: await noteFor(userId, input.date, decided, now) },
        { type: 'text', text: input.text }
      ]
      const [stored] = await tx
        .insert(assistantMessages)
        .values({ id: input.id, userId, conversationId, seq: rows.length, turnId: input.id, kind: 'question', content, crisis: mentionsSelfHarm(input.text) })
        .onConflictDoNothing({ target: assistantMessages.id })
        .returning({ id: assistantMessages.id })
      if (!stored) throw new ApiError(409, 'conflict', 'This message id is already in use.')
    }
    return { ...base, answered: null }
  })
}

type NewRow = Pick<typeof assistantMessages.$inferInsert, 'kind' | 'content' | 'stopReason' | 'crisis'>

/** Adds what the model said, what it looked up and what it proposed, all together or not at all. */
async function append({ userId, conversationId, ask: { id: turnId } }: Turn, rows: NewRow[], proposals: { id: string, proposal: AssistantAction['proposal'] }[] = []): Promise<{ messages: MessageRow[], actions: ActionRow[] }> {
  return db.transaction(async (tx: Tx) => {
    const [last] = await tx.select({ seq: sql<number>`coalesce(max(${assistantMessages.seq}), -1)::int` }).from(assistantMessages).where(eq(assistantMessages.conversationId, conversationId))
    const first = (last?.seq ?? -1) + 1
    const messages = await tx.insert(assistantMessages).values(rows.map((row, index) => ({ id: newId(), userId, conversationId, turnId, seq: first + index, ...row }))).returning()
    const actions =
      proposals.length > 0
        ? await tx.insert(assistantActions).values(proposals.map((proposal) => ({ ...proposal, userId, conversationId, turnId, status: 'pending' }))).onConflictDoNothing().returning()
        : []
    return { messages, actions }
  })
}

const LAST_LOOKUP = 'This was the last lookup for this question. Answer now with what you have.'

/**
 * Writes the answer to a question taken in by `ask`, telling `emit` about every piece of it. It
 * runs to its end whether or not anybody still listens, so an answer is there when the person
 * comes back. Never throws: the last event says how it ended.
 */
export async function answer(turn: Turn, emit: (event: AssistantEvent) => void): Promise<void> {
  if (turn.answered) return emit({ type: 'done', message: turn.answered })
  const { userId, conversationId, ask: question } = turn
  try {
    // Said out loud, the danger comes first and waits for nobody: not for the model either.
    let crisis = mentionsSelfHarm(question.text)
    if (crisis) emit({ type: 'crisis' })

    let wrote = false
    for (let round = 0; ; round++) {
      const history = toHistory(await loadMessages(userId, conversationId))
      const stream = claude().beta.messages.stream({ ...REQUEST, messages: history })
      stream.on('streamEvent', (event) => {
        if (event.type === 'content_block_start' && event.content_block.type === 'text' && wrote) emit({ type: 'text', text: '\n\n' })
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          wrote = true
          emit({ type: 'text', text: event.delta.text })
        }
      })
      const message = await stream.finalMessage()
      await recordUsage(userId, 'chat', message)

      const content = sendable(message.content)
      const calls = content.filter((block) => block.type === 'tool_use')
      if (message.stop_reason !== 'tool_use' || calls.length === 0 || round >= MAX_LOOKUPS) {
        // Only an answer that is whole can be sent back later: not one that was declined or cut
        // off, and not one that ends in a tool call nobody will answer.
        const whole = !BROKEN_STOPS.has(message.stop_reason) && calls.length === 0 && textsOf(content).length > 0
        await append(turn, [{ kind: 'answer', content: whole ? content : [], stopReason: message.stop_reason, crisis }])
        break
      }

      const results: BetaToolResultBlockParam[] = []
      const proposals: { id: string, proposal: AssistantAction['proposal'] }[] = []
      for (const call of calls) {
        emit({ type: 'tool', name: call.name })
        const result: ToolAnswer = await runTool({ userId, today: question.date, allow: turn.allow }, call.name, call.input)
        if (result.crisis && !crisis) emit({ type: 'crisis' })
        crisis ||= result.crisis === true
        if (result.proposal) proposals.push({ id: derivedId(`assistant-action:${conversationId}:${call.id}`), proposal: result.proposal })
        results.push({ type: 'tool_result', tool_use_id: call.id, content: result.content, ...(result.isError ? { is_error: true } : {}) })
      }
      const followUp = round === MAX_LOOKUPS - 1 ? [...results, { type: 'text', text: LAST_LOOKUP }] : results
      const { actions } = await append(turn, [{ kind: 'lookup', content, stopReason: message.stop_reason }, { kind: 'results', content: followUp }], proposals)
      for (const action of actions) emit({ type: 'action', action: toAction(action) })
    }

    const rows = (await loadMessages(userId, conversationId)).filter((row) => row.turnId === question.id)
    const done = toMessages(rows, await loadActions(userId, conversationId)).at(-1)
    if (!done || done.role !== 'assistant') throw new Error('The answer was not stored.')
    await release(conversationId)
    emit({ type: 'done', message: done })
  } catch (error) {
    await release(conversationId).catch(() => undefined)
    emit({ type: 'failed', code: failureOf(error) })
  }
}

const release = (conversationId: string) => db.update(assistantConversations).set({ runningSince: null, lastMessageAt: new Date() }).where(eq(assistantConversations.id, conversationId))

// ---- decisions --------------------------------------------------------------------------------

/** Puts an accepted proposal into the app. `part` gives the ids: the same ones every time. */
export async function carryOut(userId: string, proposal: AssistantAction['proposal'], part: (index: number | string) => string, today: LocalDate, now: Date): Promise<void> {
  switch (proposal.kind) {
    case 'plan':
      for (const [index, item] of proposal.items.entries()) await savePlannerItem(userId, part(index), item, now)
      return
    case 'habit':
      await saveHabit(userId, part(0), { ...proposal.habit, templateId: null, auto: null, time: null, archived: false, effectiveFrom: today }, now)
      return
    case 'meal':
      for (const [index, food] of proposal.foods.entries()) {
        const { date, meal } = proposal
        const { foodId, grams, name, kcal, proteinG, fatG, carbsG } = food
        await saveEntry(userId, part(index), foodId !== null && grams !== null ? { kind: 'food', date, meal, foodId, grams } : { kind: 'quick', date, meal, name, kcal, proteinG, fatG, carbsG })
      }
      return
    case 'exercise':
      await saveExercise(userId, part(0), proposal.exercise)
      return
    case 'program': {
      const id = part(0)
      const { name, note, days } = proposal.program
      // The plan somebody trains by is never replaced for them: the new one waits on the list.
      const active = !(await listPrograms(userId)).some((program) => program.active && program.id !== id)
      await saveProgram(userId, id, {
        name,
        note,
        active,
        days: days.map((day, dayIndex) => ({
          id: part(`day:${dayIndex}`),
          name: day.name,
          weekdays: day.weekdays,
          exercises: day.exercises.map(({ name: _name, tracking: _tracking, ...exercise }, index) => ({ id: part(`day:${dayIndex}:${index}`), ...exercise }))
        }))
      })
      return
    }
    case 'recipe': {
      const { name, ingredients, steps, minutes, servings } = proposal.recipe
      await saveRecipe(userId, part(0), { name, ingredients: ingredients.map(({ foodId, grams, measure }) => ({ foodId, grams, measure })), steps, minutes, cookedG: null, servings })
      return
    }
    case 'shopping': {
      // Foods join what is already on the list, as a recipe's ingredients do; a thing named only
      // by its name is added when nothing open on the list is called the same.
      const list = await listShopping(userId)
      let next = 0
      const makeId = () => part(next++)
      const wanted: WantedFood[] = []
      const named = new Set(list.filter((item) => !item.done).map((item) => normaliseText(item.name)))
      const rows: { id: string, name: string, foodId: string | null, category: WantedFood['category'], grams: number | null, measure: WantedFood['measure'], done: boolean }[] = []
      for (const item of proposal.items) {
        if (item.foodId !== null && item.grams !== null) wanted.push({ foodId: item.foodId, name: item.name, category: item.category, grams: item.grams, measure: item.measure })
        else if (!named.has(normaliseText(item.name))) {
          named.add(normaliseText(item.name))
          rows.push({ id: makeId(), name: item.name, foodId: item.foodId, category: item.category, grams: item.grams, measure: item.measure, done: false })
        }
      }
      for (const { id, name, foodId, category, grams, measure, done } of [...addToShopping(list, wanted, makeId), ...rows]) await saveShoppingItem(userId, id, { name, foodId, category, grams, measure, done })
    }
  }
}

/**
 * Accepts or rejects a proposal. Accepting carries it out through the same services as any other
 * change. The decision is taken first, so a request that arrives twice carries nothing out twice
 * (the shopping list adds amounts up); if carrying it out fails, the proposal waits again. A
 * decision once made stays; changing one's mind happens in the app, on the thing itself.
 */
export async function decideAction(userId: string, id: string, accept: boolean, today: LocalDate, now: Date = new Date()): Promise<AssistantAction> {
  const mine = and(eq(assistantActions.id, id), eq(assistantActions.userId, userId))
  const [decided] = await db
    .update(assistantActions)
    .set({ status: accept ? 'accepted' : 'rejected', decidedAt: now })
    .where(and(mine, eq(assistantActions.status, 'pending')))
    .returning()
  if (!decided) {
    const [action] = await db.select().from(assistantActions).where(mine)
    if (!action) throw new ApiError(404, 'not_found', 'No proposal with this id.')
    return toAction(action)
  }
  if (accept) {
    try {
      await carryOut(userId, decided.proposal, (index) => derivedId(`assistant-part:${id}:${index}`), today, now)
    } catch (error) {
      await db.update(assistantActions).set({ status: 'pending', decidedAt: null }).where(mine)
      throw error
    }
  }
  return toAction(decided)
}

// ---- summaries --------------------------------------------------------------------------------

const periodStart = (kind: SummaryKind, date: LocalDate): LocalDate => (kind === 'day' ? date : startOfIsoWeek(date))

type SummaryRow = typeof assistantSummaries.$inferSelect

// A summary from before nights and steps were counted has neither.
const toSummary = (row: SummaryRow): AssistantSummary => ({ kind: row.kind as SummaryKind, ...row.text, facts: { ...row.facts, sleep: row.facts.sleep ?? null, steps: row.facts.steps ?? null }, createdAt: row.updatedAt.toISOString() })

const toWeek = (row: SummaryRow & { detail: NonNullable<SummaryRow['detail']> }): WeekReview => ({
  monday: row.periodStart,
  ...row.detail.text,
  facts: row.detail.facts,
  crisis: row.detail.crisis,
  createdAt: row.updatedAt.toISOString()
})

const weeksOf = (userId: string) => and(eq(assistantSummaries.userId, userId), eq(assistantSummaries.kind, 'week'), isNotNull(assistantSummaries.detail))

/** The weeks that have a review, newest first. */
export async function listWeeks(userId: string): Promise<WeekList> {
  const rows = await db.select().from(assistantSummaries).where(weeksOf(userId)).orderBy(desc(assistantSummaries.periodStart)).limit(104)
  return { items: rows.map((row) => ({ monday: row.periodStart, headline: row.detail!.text.headline, createdAt: row.updatedAt.toISOString() })) }
}

/** The review of the week a day belongs to. */
export async function getWeek(userId: string, date: LocalDate): Promise<WeekReview> {
  const [row] = await db
    .select()
    .from(assistantSummaries)
    .where(and(weeksOf(userId), eq(assistantSummaries.periodStart, startOfIsoWeek(date))))
  if (!row?.detail) throw new ApiError(404, 'not_found', 'No review of this week.')
  return toWeek({ ...row, detail: row.detail })
}

/** The words of a summary in an answer that ended by itself; null when they are not what was asked for. */
function summaryIn(message: BetaMessage): SummaryText | null {
  try {
    return SummaryTextSchema.parse(JSON.parse(message.content.map((block) => (block.type === 'text' ? block.text : '')).join('')))
  } catch {
    return null
  }
}

/** The summaries already written for a day and for its week. */
export async function getSummaries(userId: string, date: LocalDate): Promise<{ day: AssistantSummary | null, week: AssistantSummary | null }> {
  const rows = await db
    .select()
    .from(assistantSummaries)
    .where(and(eq(assistantSummaries.userId, userId), inArray(assistantSummaries.periodStart, [date, startOfIsoWeek(date)])))
  const of = (kind: SummaryKind) => rows.find((row) => row.kind === kind && row.periodStart === periodStart(kind, date))
  const [day, week] = [of('day'), of('week')]
  return { day: day ? toSummary(day) : null, week: week ? toSummary(week) : null }
}

/**
 * Writes the summary of a day, or of its week up to that day, in place of an earlier one. The
 * numbers are counted here and kept next to the words; the model only puts them into sentences.
 */
export async function writeSummary(userId: string, kind: SummaryKind, date: LocalDate, now: Date = new Date()): Promise<AssistantSummary> {
  // The summary of a week is the short form of its review: both are written at once, from one answer.
  if (kind === 'week') return toSummary(await writeWeek(userId, date, now))
  const allow = await assertReady(userId, now)
  const period = await readPeriod(userId, date, date, allow)
  if (!hasFacts(period.facts)) throw new ApiError(409, 'conflict', 'There is nothing to write about yet.')

  const data = {
    period: kind,
    today: date,
    facts: period.facts,
    habits: period.habits.map(({ habit, kept, expected }) => ({ name: habit.name, kept, expected })),
    tasksDone: period.plan.filter((item) => item.doneDate !== null).map((item) => item.title).slice(0, 30),
    workouts: period.workouts.filter((workout) => workout.finishedAt !== null).map(({ date: on, name, sets }) => ({ date: on, name, sets })),
    food: period.diary,
    checkins: period.checkins.map(({ date: on, mood, energy, stress, sleepHours, note }) => ({ date: on, mood, energy, stress, sleepHours, note })),
    journal: period.journal.map(({ date: on, kind: entry, body, answers }) => ({ date: on, kind: entry, text: [body, ...Object.values(answers)].filter(Boolean).join('\n').slice(0, 800) }))
  }

  // `parse` would throw on an answer that was cut short, before its cost is written down.
  let message: BetaMessage
  try {
    message = await claude().beta.messages.create({
      ...FALLBACK,
      betas: [...FALLBACK.betas],
      model: config.assistant.summaryModel,
      max_tokens: MAX_TOKENS,
      output_config: { effort: 'low', format: betaZodOutputFormat(SummaryTextSchema) },
      system: SUMMARY_INSTRUCTIONS,
      messages: [{ role: 'user', content: JSON.stringify(data) }]
    })
  } catch (error) {
    throw modelProblem(error)
  }
  await recordUsage(userId, 'summary', message)
  const written = message.stop_reason === 'end_turn' ? summaryIn(message) : null
  if (!written) {
    console.warn(`[assistant] the model wrote no summary (${message.stop_reason ?? 'no reason given'})`)
    throw new ApiError(503, 'unavailable', 'The model did not write a summary.')
  }

  const { headline, good, noticed, suggestions } = written
  // The instructions ask for a few; the card has room for a few.
  const text = { headline, good: good.slice(0, 3), noticed: noticed.slice(0, 3), suggestions: suggestions.slice(0, 3) }
  const values = { text, facts: period.facts }
  const [row] = await db
    .insert(assistantSummaries)
    .values({ userId, kind, periodStart: date, ...values })
    .onConflictDoUpdate({ target: [assistantSummaries.userId, assistantSummaries.kind, assistantSummaries.periodStart], set: values })
    .returning()
  if (!row) throw new ApiError(500, 'internal_error', 'The summary was not saved.')
  return toSummary(row)
}
