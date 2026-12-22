import { type Substance, type SubstanceKind, normaliseText } from '@baseline/shared'

/** "E471", "E 472e": the label gave the number alone. */
const isNumber = (name: string) => /^e[\s-]?\d{3,4}/i.test(name)

/** A thing out of a list of ingredients in words. */
export function useSubstanceText() {
  const { t } = useI18n()

  const nameOf = ({ name, additive }: Substance) => (additive && isNumber(name) ? additive.number : capitalised(name))

  /** The other name of an additive: the number where the label has the word, the word where it has the number. */
  const alsoOf = ({ name, additive }: Substance) => (additive ? (isNumber(name) ? additive.name : additive.number) : null)

  /**
   * What it is there for or what kind of thing it is, unless its name says so ("witamina C"), or it
   * stands under a thing of the same kind.
   */
  function tagOf({ name, role, kind }: Substance, under: SubstanceKind | null = null): string | null {
    const tag = role !== null ? roleOfOne(role) : kind !== null && kind !== under ? t(`productInside.kinds.${kind}`) : null
    return tag && !normaliseText(name).includes(normaliseText(tag).split(' ')[0]!.slice(0, 6)) ? tag : null
  }

  return { nameOf, alsoOf, tagOf }
}
