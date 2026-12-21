import { MAX_PICKED, type RecipeIdea, newId } from '@baseline/shared'
import { localDb, readCached, writeCached } from '~/offline/db'
import type { Picked, ShelfCard } from '~/utils/products'

const PICKED_KEY = 'meals:picked'
const IDEAS_KEY = 'meals:ideas'
/** How many composed recipes are kept; the oldest go first. */
const MOST_IDEAS = 12

/** A composed recipe, with the id it gets when it is saved: saving it twice makes one. */
export interface MealIdea {
  id: string
  recipe: RecipeIdea
}

/**
 * What a person picked to cook from, and the new recipes composed out of it. Both stay on the
 * device: people come back to them from other screens, and composing costs money.
 */
export const useMealsStore = defineStore('meals', () => {
  const session = useSessionStore()
  const api = useApi()

  const picked = ref<Picked[]>([])
  const ideas = ref<MealIdea[]>([])
  const composing = ref(false)
  let loaded = false

  const pickedIds = computed(() => new Set(picked.value.map(thing => thing.id)))

  const db = () => {
    const userId = session.me?.user.id
    return userId ? localDb(userId) : null
  }

  async function load() {
    const local = db()
    if (loaded || !local) return
    loaded = true
    const [things, recipes] = await Promise.all([readCached<Picked[]>(local, PICKED_KEY), readCached<MealIdea[]>(local, IDEAS_KEY)])
    // Something may have been picked while the device was answering.
    if (things && picked.value.length === 0) picked.value = things
    if (recipes && ideas.value.length === 0) ideas.value = recipes
  }

  async function keepPicked(things: Picked[]) {
    picked.value = things
    const local = db()
    if (local) await writeCached(local, PICKED_KEY, things)
  }

  async function keepIdeas(recipes: MealIdea[]) {
    ideas.value = recipes
    const local = db()
    if (local) await writeCached(local, IDEAS_KEY, recipes)
  }

  /** Picks a card, or takes it back. false when there is no room for more. */
  function toggle(card: ShelfCard): boolean {
    if (pickedIds.value.has(card.id)) void remove(card.id)
    else if (picked.value.length >= MAX_PICKED) return false
    else void keepPicked([...picked.value, pickOf(card)])
    return true
  }

  const remove = (id: string) => keepPicked(picked.value.filter(thing => thing.id !== id))
  const clear = () => keepPicked([])

  /** Has the model compose recipes out of what was picked, others than those here. Answers with how many came. */
  async function compose(servings: number): Promise<number> {
    const userId = session.me?.user.id
    composing.value = true
    try {
      const { items } = await unwrap(
        api.POST('/api/v1/recipes/ideas', { body: { products: picked.value.map(({ name, foodId }) => ({ name, foodId })), servings, without: ideas.value.map(({ recipe }) => recipe.name) } })
      )
      // It takes a while: by now somebody else may be logged in.
      if (session.me?.user.id === userId) await keepIdeas([...items.map(recipe => ({ id: newId(), recipe })), ...ideas.value].slice(0, MOST_IDEAS))
      return items.length
    } finally {
      composing.value = false
    }
  }

  const dropIdea = (id: string) => keepIdeas(ideas.value.filter(idea => idea.id !== id))

  function reset() {
    picked.value = []
    ideas.value = []
    loaded = false
  }

  return { picked, pickedIds, ideas, composing, load, toggle, remove, clear, compose, dropIdea, reset }
})
