import type { DishScore, DishToScore, MealSlot, ReadyRecipe, Recipe, RecipeInput } from '@baseline/shared'
import { deleteCached, localDb, readCached, writeCached } from '~/offline/db'

const OWN_KEY = 'recipes:own'
const READY_KEY = 'recipes:ready'
const recipeKey = (id: string) => `recipe:${id}`

/**
 * Recipes: the person's own and the ones that come with the app. Both lists, and every recipe
 * that was opened, stay on the device: a kitchen is where the connection is worst. Changing a
 * recipe needs the server, which works out what the dish contains.
 */
export const useRecipesStore = defineStore('recipes', () => {
  const session = useSessionStore()
  const api = useApi()

  const own = ref<Recipe[] | null>(null)
  const ready = ref<ReadyRecipe[] | null>(null)
  const errorKey = ref<string | null>(null)
  /** How the ready-made ones were narrowed down, kept for coming back from one of them. */
  const filters = reactive({ query: '', meal: null as MealSlot | null, quick: false, meatless: false, onOffer: false, rated: false })

  /** Recipes being written and not saved yet, by the page they are written on. Only while the app is open: they are not health data to keep, nor worth finding a month later. */
  const drafts = new Map<string, RecipeDraft>()

  const db = () => {
    const userId = session.me?.user.id
    return userId ? localDb(userId) : null
  }

  async function keep(key: string, value: unknown) {
    const local = db()
    if (local) await writeCached(local, key, value)
  }

  async function stored<T>(key: string): Promise<T | null> {
    const local = db()
    return local ? readCached<T>(local, key) : null
  }

  /** Both lists: from the server when it answers, otherwise the copies on the device. */
  async function load() {
    errorKey.value = null
    try {
      const [mine, readyMade] = await Promise.all([unwrap(api.GET('/api/v1/recipes')), unwrap(api.GET('/api/v1/recipes/ready'))])
      own.value = mine.items
      ready.value = readyMade.items
      await Promise.all([keep(OWN_KEY, mine.items), keep(READY_KEY, readyMade.items)])
    } catch (error) {
      own.value ??= await stored<Recipe[]>(OWN_KEY)
      ready.value ??= await stored<ReadyRecipe[]>(READY_KEY)
      if (!own.value && !ready.value) errorKey.value = problemMessageKey(error)
    }
  }

  /** One recipe with its steps. Throws when neither the server nor the device has it. */
  async function open(id: string): Promise<Recipe> {
    try {
      const recipe = await unwrap(api.GET('/api/v1/recipes/{id}', { params: { path: { id } } }))
      await keep(recipeKey(id), recipe)
      return recipe
    } catch (error) {
      // Gone on the server is gone; only a missing connection is made up for by the copy.
      if (error instanceof ApiProblem && error.code === 'not_found') throw error
      const copy = (await stored<Recipe>(recipeKey(id))) ?? own.value?.find(recipe => recipe.id === id) ?? (await stored<Recipe[]>(OWN_KEY))?.find(recipe => recipe.id === id)
      if (!copy) throw error
      return copy
    }
  }

  async function save(id: string, input: RecipeInput): Promise<Recipe> {
    const saved = await unwrap(api.PUT('/api/v1/recipes/{id}', { params: { path: { id } }, body: input }))
    await keep(recipeKey(id), saved)
    if (own.value) {
      own.value = [...own.value.filter(recipe => recipe.id !== id), saved].sort((a, b) => a.name.localeCompare(b.name, 'pl'))
      await keep(OWN_KEY, own.value)
    }
    return saved
  }

  /** How a dish of these would score, before it is saved. Only the server can tell; nothing is kept. */
  const score = async (ingredients: DishToScore['ingredients']): Promise<DishScore | null> => (await unwrap(api.POST('/api/v1/recipes/score', { body: { ingredients } }))).score

  /** The dish is a food of the person's own, and is removed as one. */
  async function remove(id: string) {
    await unwrap(api.DELETE('/api/v1/foods/{id}', { params: { path: { id } } }))
    if (own.value) own.value = own.value.filter(recipe => recipe.id !== id)
    const local = db()
    if (local) await deleteCached(local, recipeKey(id))
  }

  function reset() {
    own.value = null
    ready.value = null
    errorKey.value = null
    drafts.clear()
    Object.assign(filters, { query: '', meal: null, quick: false, meatless: false, onOffer: false, rated: false })
  }

  return { own, ready, errorKey, filters, drafts, load, open, save, score, remove, reset }
})
