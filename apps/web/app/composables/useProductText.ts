import { type Claim, type ProductFacts, claimsOf } from '@baseline/shared'

type Facts = Pick<ProductFacts, 'per100' | 'liquid'>

/** A product in words: what 100 g (100 ml of a drink) of it has, and what its label could say of it in the EU. */
export function useProductText() {
  const { t } = useI18n()

  const values = ({ per100, liquid }: Facts) => ({
    kcal: formatDecimal(per100.kcal, 0),
    protein: formatDecimal(per100.proteinG, 1),
    fat: formatDecimal(per100.fatG, 1),
    carbs: formatDecimal(per100.carbsG, 1),
    per: t(liquid ? 'claims.per100ml' : 'claims.per100g')
  })

  /** `W 100 g: 98 kcal, białko 11 g, tłuszcz 4,5 g, węglowodany 3,5 g`. */
  const valuesText = (facts: Facts) => t('claims.values', values(facts))

  /** `98 kcal, białko 11 g w 100 g`: for a row of a list. */
  const shortText = (facts: Facts) => t('claims.short', values(facts))

  const claimsFor = ({ per100, liquid }: Facts): Claim[] => claimsOf(per100, liquid)

  return { valuesText, shortText, claimsFor }
}
