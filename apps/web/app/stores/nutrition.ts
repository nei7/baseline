import {
  type DiaryEntry,
  type DiaryEntryInput,
  type Food,
  type FoodInput,
  type LocalDate,
  type MealPlanItem,
  type MealSlot,
  type NutritionDay,
  type NutritionTargets,
  type NutritionTargetsInput,
  addDays,
  newId,
  normaliseText,
  portionOf,
  sumMacros
} from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'

const RECENT_KEY = 'nutrition:recent'
const dayKey = (date: LocalDate) => `nutrition:day:${date}`

/**
 * The meal diary. An entry is shown at once, with its numbers worked out on the device by the
 * same rules as on the server, kept on the device and sent through the outbox; the server's
 * version of the day replaces the local one when everything was sent.
 *
 * Searching needs the server. Without a connection the search offers what was eaten lately,
 * which is what most meals are made of.
 */
export const useNutritionStore = defineStore('nutrition', () => {
  const session = useSessionStore()
  const today = useTodayStore()
  const outbox = useOutbox()
  const api = useApi()

  const day = ref<NutritionDay | null>(null)
  /** Foods logged lately, kept for the search without a connection. */
  const recent = ref<Food[]>([])
  const loading = ref(false)
  const errorKey = ref<string | null>(null)
  const failed = ref(0)

  let changes = 0

  const db = () => {
    const userId = session.me?.user.id
    return userId ? localDb(userId) : null
  }

  async function keepDay() {
    const local = db()
    if (local && day.value) await writeCached(local, dayKey(day.value.date), day.value)
  }

  /** Loads a day: from the server when it answers, otherwise the copy on the device. */
  async function load(date: LocalDate = today.currentDate()) {
    if (day.value?.date !== date) day.value = null
    loading.value = day.value === null
    errorKey.value = null
    try {
      if (!(await outbox.flush())) throw new ApiProblem('network', 0)
      const asked = changes
      const fresh = await unwrap(api.GET('/api/v1/nutrition/days/{date}', { params: { path: { date } } }))
      // Something was logged while the answer was on its way: it is already out of date.
      if (asked !== changes || outbox.pending.value > 0) return
      day.value = fresh
      await keepDay()
    } catch (error) {
      const local = db()
      const stored = day.value ?? (local ? await readCached<NutritionDay>(local, dayKey(date)) : null)
      if (stored) day.value = stored
      else errorKey.value = problemMessageKey(error)
    } finally {
      loading.value = false
    }
  }

  async function loadRecent() {
    const local = db()
    try {
      recent.value = (await unwrap(api.GET('/api/v1/foods', { params: { query: { q: '' } } }))).items
      if (local) await writeCached(local, RECENT_KEY, recent.value)
    } catch {
      if (recent.value.length === 0 && local) recent.value = (await readCached<Food[]>(local, RECENT_KEY)) ?? []
    }
  }

  /**
   * Foods for what was typed, or those eaten lately when nothing is. Without a connection: those, narrowed by the words.
   * @param withShops whether also what only shops sell.
   */
  async function search(query: string, withShops: boolean, signal: AbortSignal): Promise<{ items: Food[], offline: boolean }> {
    try {
      return { items: (await unwrap(api.GET('/api/v1/foods', { params: { query: { q: query.slice(0, 80), shops: withShops ? 'true' : 'false' } }, signal }))).items, offline: false }
    } catch {
      const words = normaliseText(query).split(/\s+/).filter(Boolean)
      return { items: recent.value.filter(food => words.every(word => normaliseText(`${food.namePl ?? ''} ${food.name} ${food.brand ?? ''}`).includes(word))), offline: true }
    }
  }

  function withEntries(entries: DiaryEntry[]) {
    if (!day.value) return
    day.value = { ...day.value, entries, totals: sumMacros(entries) }
  }

  /** Shows a change at once, stores it, sends it, and takes the server's day when it is through. */
  async function send(op: { method: 'PUT' | 'DELETE', path: string, key: string, body?: unknown }) {
    changes++
    const date = day.value?.date
    try {
      const sent = outbox.change(op)
      await keepDay()
      if ((await sent) && date) await load(date)
    } catch (error) {
      console.error('[nutrition] a change could not be stored', error)
      failed.value++
    }
  }

  /** Logs an amount of a food. */
  async function logFood(food: Food, grams: number, meal: MealSlot) {
    if (!day.value) return
    const id = newId()
    const now = new Date().toISOString()
    const entry: DiaryEntry = {
      id,
      date: day.value.date,
      meal,
      kind: 'food',
      foodId: food.id,
      name: food.namePl ?? food.name,
      grams,
      ...portionOf(food, grams),
      createdAt: now,
      updatedAt: now
    }
    withEntries([...day.value.entries, entry])
    // Eaten now: first among the foods offered next time, with this amount.
    recent.value = [{ ...food, lastGrams: grams }, ...recent.value.filter(other => other.id !== food.id)].slice(0, 30)
    const local = db()
    if (local) await writeCached(local, RECENT_KEY, recent.value)
    const body: DiaryEntryInput = { kind: 'food', date: entry.date, meal, foodId: food.id, grams }
    await send({ method: 'PUT', path: `/api/v1/diary/${id}`, key: `diary:${id}`, body })
  }

  /** Changes how much of a food an entry has. */
  async function changeGrams(id: string, grams: number) {
    if (!day.value) return
    const entry = day.value.entries.find(other => other.id === id)
    if (!entry || entry.kind !== 'food' || !entry.foodId || !entry.grams) return
    // The entry's own numbers are scaled for now; the server answers with the food's.
    const changed: DiaryEntry = { ...entry, grams, ...portionOf(entry, (grams / entry.grams) * 100), updatedAt: new Date().toISOString() }
    withEntries(day.value.entries.map(other => (other.id === id ? changed : other)))
    const body: DiaryEntryInput = { kind: 'food', date: entry.date, meal: entry.meal, foodId: entry.foodId, grams }
    await send({ method: 'PUT', path: `/api/v1/diary/${id}`, key: `diary:${id}`, body })
  }

  /** Logs numbers typed in directly, without a food. */
  async function logQuick(input: { name: string, kcal: number, proteinG: number | null, fatG: number | null, carbsG: number | null }, meal: MealSlot) {
    if (!day.value) return
    const id = newId()
    const now = new Date().toISOString()
    const entry: DiaryEntry = {
      id,
      date: day.value.date,
      meal,
      kind: 'quick',
      foodId: null,
      name: input.name,
      grams: null,
      kcal: input.kcal,
      proteinG: input.proteinG ?? 0,
      fatG: input.fatG ?? 0,
      carbsG: input.carbsG ?? 0,
      fiberG: null,
      sugarsG: null,
      satFatG: null,
      saltG: null,
      createdAt: now,
      updatedAt: now
    }
    withEntries([...day.value.entries, entry])
    const body: DiaryEntryInput = { kind: 'quick', date: entry.date, meal, ...input }
    await send({ method: 'PUT', path: `/api/v1/diary/${id}`, key: `diary:${id}`, body })
  }

  /** Puts the same things into a meal as on the day before. Answers with how many there were. */
  async function copyFromDayBefore(meal: MealSlot): Promise<number> {
    if (!day.value) return 0
    const { date } = day.value
    const before = await unwrap(api.GET('/api/v1/nutrition/days/{date}', { params: { path: { date: addDays(date, -1) } } }))
    const same = before.entries.filter(entry => entry.meal === meal)
    if (day.value?.date !== date || same.length === 0) return same.length
    const now = new Date().toISOString()
    const copies = same.map((entry): DiaryEntry => ({ ...entry, id: newId(), date, createdAt: now, updatedAt: now }))
    withEntries([...day.value.entries, ...copies])
    for (const { id, foodId, grams, name, kcal, proteinG, fatG, carbsG } of copies) {
      // A food that is gone since is copied by its numbers.
      const body: DiaryEntryInput = foodId !== null && grams !== null ? { kind: 'food', date, meal, foodId, grams } : { kind: 'quick', date, meal, name, kcal, proteinG, fatG, carbsG }
      await send({ method: 'PUT', path: `/api/v1/diary/${id}`, key: `diary:${id}`, body })
    }
    return same.length
  }

  /** Puts what was planned into a day of the diary: what is in it by the plan, until the server answers with the food's own numbers. */
  async function logPlanned(date: LocalDate, planned: readonly MealPlanItem[]) {
    const now = new Date().toISOString()
    const entries = planned.map(({ meal, foodId, name, grams, macros }): DiaryEntry => ({ id: newId(), date, meal, kind: 'food', foodId, name, grams, ...macros, createdAt: now, updatedAt: now }))
    if (day.value?.date === date) {
      withEntries([...day.value.entries, ...entries])
    } else {
      // Another day than the one that is open: its copy on the device gets them too, so that it opens whole without a connection.
      const local = db()
      const stored = local ? await readCached<NutritionDay>(local, dayKey(date)) : null
      if (local && stored) await writeCached(local, dayKey(date), { ...stored, entries: [...stored.entries, ...entries], totals: sumMacros([...stored.entries, ...entries]) })
    }
    for (const { id, meal, foodId, grams } of entries) {
      const body: DiaryEntryInput = { kind: 'food', date, meal, foodId: foodId!, grams: grams! }
      await send({ method: 'PUT', path: `/api/v1/diary/${id}`, key: `diary:${id}`, body })
    }
  }

  async function removeEntry(id: string) {
    if (!day.value) return
    withEntries(day.value.entries.filter(entry => entry.id !== id))
    await send({ method: 'DELETE', path: `/api/v1/diary/${id}`, key: `diary:${id}` })
  }

  const fetchFood = (id: string): Promise<Food> => unwrap(api.GET('/api/v1/foods/{id}', { params: { path: { id } } }))

  // The person's own products and the targets are set rarely and need a connection.

  async function saveFood(id: string, input: FoodInput): Promise<Food> {
    return unwrap(api.PUT('/api/v1/foods/{id}', { params: { path: { id } }, body: input }))
  }

  async function saveTargets(input: Omit<NutritionTargetsInput, 'effectiveFrom'>): Promise<NutritionTargets> {
    const saved = await unwrap(api.PUT('/api/v1/nutrition/targets', { body: { ...input, effectiveFrom: today.currentDate() } }))
    if (day.value && day.value.date >= saved.effectiveFrom) {
      day.value = { ...day.value, targets: saved }
      await keepDay()
    }
    return saved
  }

  function reset() {
    day.value = null
    recent.value = []
    errorKey.value = null
  }

  return { day, recent, loading, errorKey, failed, load, loadRecent, search, logFood, logQuick, copyFromDayBefore, logPlanned, changeGrams, removeEntry, fetchFood, saveFood, saveTargets, reset }
})
