import { type Claim, type FoodScore, type ProductFacts, type ValuesFrom, claimsOf, scoreBand } from '@baseline/shared'

type Facts = Pick<ProductFacts, 'per100' | 'liquid'>

/** A product in words: what 100 g (100 ml of a drink) of it has, what its label could say of it in the EU, and how it scores. */
export function useProductText() {
  const { t } = useI18n()

  const perText = ({ liquid }: Pick<Facts, 'liquid'>) => t(liquid ? 'claims.per100ml' : 'claims.per100g')

  const values = ({ per100, liquid }: Facts) => ({
    kcal: formatDecimal(per100.kcal, 0),
    protein: formatDecimal(per100.proteinG, 1),
    fat: formatDecimal(per100.fatG, 1),
    carbs: formatDecimal(per100.carbsG, 1),
    per: perText({ liquid })
  })

  /** `W 100 g: 98 kcal, białko 11 g, tłuszcz 4,5 g, węglowodany 3,5 g`. */
  const valuesText = (facts: Facts) => t('claims.values', values(facts))

  /** `98 kcal, białko 11 g w 100 g`: for a row of a list. An estimate says that it is one. */
  const shortText = (facts: Facts, from: ValuesFrom | null = null) => {
    const text = t('claims.short', values(facts))
    return from === 'alike' ? t('claims.about', { values: text }) : text
  }

  const claimsFor = ({ per100, liquid }: Facts): Claim[] => claimsOf(per100, liquid)

  /** `62 na 100, z umiarem`; `ok. 62 na 100` where the values or the ingredients are an estimate. */
  const scoreText = ({ value, basis }: Pick<FoodScore, 'value' | 'basis'>) => t(basis === 'counted' ? 'foodScore.value' : 'foodScore.about', { n: value })
  const bandText = ({ value }: Pick<FoodScore, 'value'>) => t(`foodScore.bands.${scoreBand(value)}`)

  return { perText, valuesText, shortText, claimsFor, scoreText, bandText }
}
