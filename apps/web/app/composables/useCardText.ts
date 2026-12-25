import { type Aisle, DELIVERERS, type LocalDate, type PriceSource } from '@baseline/shared'
import { type ShelfCard, delivererOf } from '~/utils/products'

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

/** A price outside an offer, as far as it matters whose it is. */
interface AskedPrice {
  source: PriceSource
  seenOn: LocalDate
  /** Its last day, where one was named. */
  until?: LocalDate | null
  /** The one shop that asks for it. */
  shop?: string | null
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

  /** Whose a price is, and of which day. Who delivers asks mostly more than the shop, so where they do, it is the price of a delivery. */
  function askedText(chain: string, { source, seenOn, until = null, shop = null }: AskedPrice): string {
    const date = until === null ? dayText(seenOn) : t('offers.until', { to: dayText(until) })
    const deliverer = DELIVERERS.find(one => one === source)
    if (deliverer) return t(`costs.line.${delivererOf({ chain, price: { source } }) ? 'delivered' : 'asShop'}`, { who: t(`products.deliverers.${deliverer}`), date })
    return source === 'site' && shop !== null ? t('costs.line.siteOfShop', { shop, date }) : t(`costs.line.${source}`, { date })
  }

  /** Where a price outside an offer comes from. */
  function originText({ chain, price }: Pick<ShelfCard, 'chain' | 'price'>): string | null {
    if (!price || price.source === 'offer') return null
    const { source, seenOn, until, shop } = price
    // The price before an offer that is not over is of no day.
    if (seenOn === null) return t('products.outsideOffer')
    return askedText(chain, { source: source === 'before' ? 'leaflet' : source, seenOn, until, shop })
  }

  /** A price typed in today is put right. An older one stays in the history, and the next is a new one. */
  const isPaidToday = ({ paid }: ShelfCard) => paid?.seenOn === today.currentDate()

  return { isProduct, priceOf, sizeOf, askedText, originText, isPaidToday }
}
