import { MAX_PICKED, type Offer, type Price, normaliseText } from '@baseline/shared'
import { type ShelfCard, plainNameOf } from '~/utils/products'

/** What can be done with a card, on the products page and on the page of one product. */
export function useProductActions() {
  const { t } = useI18n()
  const toast = useToast()
  const offers = useOffersStore()
  const shopping = useShoppingStore()
  const meals = useMealsStore()
  const { isPaidToday } = useCardText()

  const toBuy = computed(() => new Set(shopping.items.filter(item => !item.done).map(item => normaliseText(item.name))))
  const isOnList = (card: ShelfCard) => toBuy.value.has(normaliseText(card.listed))
  /** The button stays where it is, with the focus on it: only pressing it again does nothing. */
  async function addToList(card: ShelfCard) {
    if (!isOnList(card)) await shopping.add(card.listed, card.category)
  }

  function pick(card: ShelfCard) {
    if (!meals.toggle(card)) toast.add({ title: t('mealCreator.full', { n: MAX_PICKED }), color: 'neutral', icon: 'i-lucide-chef-hat' })
  }

  async function removeAll(list: readonly Offer[]) {
    try {
      for (const { id } of list) await offers.remove(id)
    } catch (error) {
      toast.add({ title: t(problemMessageKey(error)), color: 'error' })
    }
  }
  const remove = (offer: Offer) => removeAll([offer])
  /** A thing whose offers are over leaves the products with all of them: the server keeps it while its last one is there. */
  const forget = ({ offer, more }: ShelfCard) => removeAll([offer!, ...more.map(other => other.offer)])

  /** How it is sold: as the shop says, else as its last offer did. */
  const packOf = ({ product, offer }: ShelfCard) => product ?? (offer ? { amount: offer.amount, unit: offer.unit, loose: false } : undefined)

  /** What the price form has to know of the thing. */
  const pricedAs = (card: ShelfCard) => ({ item: { name: card.priced, foodId: null, measure: null }, product: plainNameOf(card), chain: card.chain, pack: packOf(card) })
  /** What the price form is opened with: the price typed in today, or nothing. */
  const entryOf = (card: ShelfCard): Price | null => (isPaidToday(card) ? card.paid : null)

  return { isOnList, addToList, pick, remove, forget, pricedAs, entryOf }
}
