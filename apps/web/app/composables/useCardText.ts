import type { Aisle } from '@baseline/shared'
import type { CardPrice, ShelfCard } from '~/utils/products'

export const AISLE_ICONS: Record<Aisle, string> = {
  produce: 'i-lucide-carrot',
  bakery: 'i-lucide-croissant',
  dairy: 'i-lucide-milk',
  meat: 'i-lucide-beef',
  fish: 'i-lucide-fish',
  dry: 'i-lucide-wheat',
  canned: 'i-lucide-soup',
  seasoning: 'i-lucide-leaf',
  sweets: 'i-lucide-candy',
  drinks: 'i-lucide-cup-soda',
  frozen: 'i-lucide-snowflake',
  other: 'i-lucide-package'
}

/** A card in words: what it costs and where that price is from, and how much there is. */
export function useCardText() {
  const { t } = useI18n()
  const today = useTodayStore()
  const { amountText, priceParts, dayText } = useOfferText()

  /** Without an offer that holds or begins later, a card stands for the product. */
  const isProduct = ({ offer, ended }: ShelfCard) => offer === null || ended

  const priceOf = ({ price }: ShelfCard) => (price ? priceParts(price) : null)

  /** How much there is, unless the name or the price ("3,99 zł/kg") has said it. */
  function sizeOf(card: ShelfCard): string | null {
    const { price, product, name } = card
    if (product?.loose && !price) return t('products.loose')
    const isPriced = price !== null && price.amount !== null
    if (isPriced && priceOf(card)?.perUnit === null) return null
    const { amount, unit } = isPriced ? price : (product ?? { amount: null, unit: null })
    return amount === null || unit === null || nameSaysSize(name, amount, unit) ? null : amountText({ amount, unit })
  }

  /** Where a price outside an offer comes from. */
  function originText(price: CardPrice | null): string | null {
    if (!price || price.source === 'offer') return null
    if (price.source === 'before') return price.seenOn ? t('costs.line.leaflet', { date: dayText(price.seenOn) }) : t('products.outsideOffer')
    if (price.until) return t('costs.line.siteUntil', { date: dayText(price.until) })
    return t(`costs.line.${price.source}`, { date: dayText(price.seenOn!) })
  }

  /** A price typed in today is put right. An older one stays in the history, and the next is a new one. */
  const isPaidToday = ({ paid }: ShelfCard) => paid?.seenOn === today.currentDate()

  return { isProduct, priceOf, sizeOf, originText, isPaidToday }
}
