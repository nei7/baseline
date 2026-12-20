import { type LocalDate, type Offer, type OfferDraft, unitPrice } from '@baseline/shared'

type Amounts = Pick<OfferDraft, 'priceGr' | 'amount' | 'unit'>

/** Offers in words: `4,99 zł (9,98 zł/kg)`, `do 23.12`. */
export function useOfferText() {
  const { t, d } = useI18n()

  const dayText = (date: LocalDate) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'numeric', timeZone: 'UTC' })

  function amountText({ amount, unit }: Pick<Amounts, 'amount' | 'unit'>): string | null {
    if (amount === null || unit === null) return null
    const shown = shownAmount(amount, unit)
    return t('offers.amount', { n: formatDecimal(shown.count), unit: t(`offers.units.${shown.unit}`) })
  }

  /** The price, and what it comes to per kilogram, litre or piece when that is something else. null for a condition alone. */
  function priceText(offer: Amounts): string | null {
    if (offer.priceGr === null) return null
    const price = formatPrice(offer.priceGr)
    const per = unitPrice(offer)
    if (!per) return price
    const perUnit = t(`offers.per.${per.per}`, { price: formatPrice(per.gr) })
    return per.gr === offer.priceGr ? perUnit : `${price} (${perUnit})`
  }

  /** Everything about the price in one line: `5,99 zł (29,95 zł/kg) · 200 g · z aplikacją`. */
  function offerText(offer: Amounts & Pick<OfferDraft, 'condition'>): string {
    // "2,49 zł/kg" has said already that it is for a kilogram.
    const amount = unitPrice(offer)?.gr === offer.priceGr ? null : amountText(offer)
    return [priceText(offer), amount, offer.condition].filter(Boolean).join(' · ')
  }

  /** Until when an offer holds, or the days it will hold when it has not begun. */
  const datesText = ({ validFrom, validTo }: Pick<Offer, 'validFrom' | 'validTo'>, whole = false) =>
    whole ? t('offers.fromTo', { from: dayText(validFrom), to: dayText(validTo) }) : t('offers.until', { to: dayText(validTo) })

  return { priceText, offerText, datesText }
}
