/**
 * Vitamins and minerals against reference values for adults.
 *
 * The values are those of the European Food Safety Authority: Dietary reference values for
 * nutrients, Summary report, EFSA supporting publication 2017:e15121 (doi:10.2903/sp.efsa.2017.e15121),
 * tables 5, 7, 9 and 11, read on 2026-12-17. They describe what is enough for practically all
 * healthy people, not what one person needs, and an intake below them is not a deficiency: that
 * only a doctor can tell, from blood and not from a diary.
 */
import type { NutrientKey } from './nutrition'

export type ReferenceKey = Exclude<NutrientKey, 'na' | 'b3' | 'chol' | 'mufa' | 'pufa' | 'caffeine' | 'alcohol' | 'water'>

/**
 * In the order of the screen. Two are left out on purpose: niacin, because EFSA counts what the
 * body makes from tryptophan and foods list only the rest, and sodium, which is about not having
 * too much.
 */
export const REFERENCE_KEYS = ['vit_a', 'vit_c', 'vit_d', 'vit_e', 'vit_k', 'b1', 'b2', 'b5', 'b6', 'folate', 'b12', 'ca', 'fe', 'mg', 'p', 'k', 'zn', 'cu', 'mn', 'se'] as const satisfies readonly ReferenceKey[]

/**
 * The ones said of a single product or dish. Selenium is left out: grain has as much of it as the soil
 * it grew in, and USDA, whose tables the app counts from, measured grain of soil far richer in it than
 * that of Europe (Broadley and others 2006, doi:10.1079/PNS2006490; Murphy and Cashman 2001,
 * doi:10.1016/S0308-8146(01)00169-8; both looked up on 2026-12-24). Bread would seem to have several
 * times what it does.
 */
export const KEYS_INSIDE = REFERENCE_KEYS.filter((key) => key !== 'se')

export interface ReferencePerson {
  sex: 'female' | 'male' | null
  ageYears: number | null
  /** Average energy a day: the need for thiamin grows with it. */
  kcal: number
}

const KJ_PER_KCAL = 4.184
/** EFSA gives iron for women before and after the menopause; the app knows only the age and takes the middle of the usual range. */
const MENOPAUSE_AGE = 51

/** What is enough for a day. Where women and men differ and the sex is not known, the higher of the two. */
export function referenceFor(key: ReferenceKey, { sex, ageYears, kcal }: ReferencePerson): number {
  const by = (women: number, men: number) => (sex === 'female' ? women : sex === 'male' ? men : Math.max(women, men))
  switch (key) {
    case 'vit_a': return by(650, 750)
    case 'vit_c': return by(95, 110)
    case 'vit_d': return 15
    case 'vit_e': return by(11, 13)
    case 'vit_k': return 70
    // 0.1 mg for each megajoule eaten.
    case 'b1': return Math.round((0.1 * kcal * KJ_PER_KCAL) / 10) / 100
    case 'b2': return 1.6
    case 'b5': return 5
    case 'b6': return by(1.6, 1.7)
    case 'folate': return 330
    case 'b12': return 4
    case 'ca': return ageYears !== null && ageYears < 25 ? 1000 : 950
    case 'fe': return sex === 'male' || (ageYears !== null && ageYears >= MENOPAUSE_AGE) ? 11 : 16
    case 'mg': return by(300, 350)
    case 'p': return 550
    case 'k': return 3500
    // At a phytate intake of 600 mg a day, the second of the four levels EFSA gives.
    case 'zn': return by(9.3, 11.7)
    case 'cu': return by(1.3, 1.6)
    case 'mn': return 3
    case 'se': return 70
  }
}

export const REFERENCE_SOURCE = {
  citation: 'EFSA (European Food Safety Authority) (2017). Dietary reference values for nutrients: Summary report. EFSA supporting publication 2017:e15121.',
  url: 'https://doi.org/10.2903/sp.efsa.2017.e15121'
} as const

/** Below this share of what is enough for a day a product or a dish has next to nothing of it: a convention, as fine as an estimate deserves. */
export const TRACE_SHARE = 0.03
/** Rows of a group shown before the rest is asked for. For one or two more it is not worth asking. */
const FIRST_ROWS = 5

export interface NutrientGroup {
  key: 'vitamins' | 'minerals'
  /** The most of a day first. */
  rows: { key: ReferenceKey, amount: number, share: number }[]
  /** How many of the rows to show at first. */
  first: number
  /** Next to nothing of these, or nothing. */
  traces: ReferenceKey[]
  added: ReferenceKey[]
  unknown: ReferenceKey[]
}

/** REFERENCE_KEYS has the vitamins first. */
const isVitamin = (key: ReferenceKey) => REFERENCE_KEYS.indexOf(key) < REFERENCE_KEYS.indexOf('ca')

/** The vitamins and minerals in a product or a dish as a screen shows them. */
export function nutrientGroups({ nutrients, added, unknown }: { nutrients: readonly { key: ReferenceKey, amount: number, reference: number }[], added: readonly ReferenceKey[], unknown: readonly ReferenceKey[] }): NutrientGroup[] {
  const all = nutrients.map(({ key, amount, reference }) => ({ key, amount, share: amount / reference }))
  return (['vitamins', 'minerals'] as const).map((key) => {
    const isOfIt = (one: ReferenceKey) => isVitamin(one) === (key === 'vitamins')
    const own = all.filter((row) => isOfIt(row.key))
    const rows = own.filter(({ share }) => share >= TRACE_SHARE).sort((a, b) => b.share - a.share || REFERENCE_KEYS.indexOf(a.key) - REFERENCE_KEYS.indexOf(b.key))
    return {
      key,
      rows,
      first: rows.length <= FIRST_ROWS + 2 ? rows.length : FIRST_ROWS,
      traces: own.filter(({ share }) => share < TRACE_SHARE).map((row) => row.key),
      added: added.filter(isOfIt),
      unknown: unknown.filter(isOfIt)
    }
  })
}

/** Below this share of the reference the screen says where to find more of it. */
export const LOW_SHARE = 0.7
/** With less than this share of the energy coming from foods whose nutrients are known, the report says little. */
export const FAIR_COVERAGE = 0.7
