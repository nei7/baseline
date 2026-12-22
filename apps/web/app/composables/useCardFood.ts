import { type Food, type FoodInput, newId } from '@baseline/shared'

/** A thing from a shop or a leaflet as a food to eat or cook with: the one it is, or one made from its label. */
export function useCardFood() {
  const { t } = useI18n()
  const nutrition = useNutritionStore()
  const offers = useOffersStore()

  /** The food of the app it is; null when there is none yet, and its label has to be typed in. */
  async function foodOf(card: ShelfCard): Promise<Food | null> {
    const id = foodIdOf(card)
    if (id === null) return null
    try {
      const food = await nutrition.fetchFood(id)
      return food.archived ? null : food
    } catch (error) {
      if (error instanceof ApiProblem && error.code === 'not_found') return null
      const known = foodOfProduct(card)
      if (!known) throw error
      return known
    }
  }

  /** Saves what the person typed in from the label, and says that the offer is about it, so that it is one thing from now on. */
  async function saveFor(card: ShelfCard | null, input: FoodInput): Promise<Food> {
    const food = await nutrition.saveFood(newId(), input)
    // A product of the shop says itself what it is. Without this note the food is there all the same.
    if (card?.offer && !card.product) await offers.chooseProduct(card.offer.id, { barcode: null, foodId: food.id }).catch(() => undefined)
    return food
  }

  /** What to do with the values the form starts with. */
  const checkText = ({ facts, factsFrom }: ShelfCard) => t(facts === null ? 'nutrition.custom.check.none' : factsFrom === 'alike' ? 'nutrition.custom.check.alike' : 'nutrition.custom.check.label')

  return { foodOf, saveFor, checkText }
}
