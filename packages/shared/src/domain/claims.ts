/**
 * What a food is high or low in, by the conditions under which a label in the European Union may
 * say so: Regulation (EC) No 1924/2006, Annex "Nutrition claims and conditions applying to them"
 * (read as adopted, on legislation.gov.uk, on 2026-12-20). They are definitions of words on a
 * label, not advice and not findings about health: the app shows them so that a person can look
 * for what they have chosen to look for, and says nothing about which is better.
 *
 * A value that is not known says nothing: a product whose label gives no sugars is not "low in
 * sugar". Pure functions: web only for now, like offers.ts, so there is no version in Dart yet.
 */
import type { Macros } from './nutrition'

export const CLAIMS = ['high_protein', 'source_of_fibre', 'low_sugar', 'low_fat', 'low_salt', 'low_energy'] as const
export type Claim = (typeof CLAIMS)[number]

/** The energy of a gram of protein, by which its share of the energy is counted (Regulation (EU) No 1169/2011, Annex XIV). */
const KCAL_PER_G_PROTEIN = 4
/** Sodium times this is salt (Regulation (EU) No 1169/2011, Annex I). The annex gives 0.12 g of sodium "or the equivalent value for salt". */
const SALT_PER_SODIUM = 2.5

/** Per 100 g; per 100 ml where it is a drink. */
const UP_TO = {
  sugar: { solid: 5, liquid: 2.5 },
  fat: { solid: 3, liquid: 1.5 },
  kcal: { solid: 40, liquid: 20 },
  salt: 0.12 * SALT_PER_SODIUM
}

/**
 * The claims a label could make for a food with these values per 100 g (per 100 ml for a drink).
 * HIGH PROTEIN: at least 20% of the energy from protein. SOURCE OF FIBRE: at least 3 g per 100 g,
 * or 1.5 g per 100 kcal. LOW SUGAR, LOW FAT, LOW SODIUM/SALT and LOW ENERGY: no more than the
 * amounts above.
 */
export function claimsOf(per100: Pick<Macros, 'kcal' | 'proteinG' | 'fatG' | 'fiberG' | 'sugarsG' | 'saltG'>, liquid: boolean): Claim[] {
  const { kcal, proteinG, fatG, fiberG, sugarsG, saltG } = per100
  const state = liquid ? 'liquid' : 'solid'
  const holds: Record<Claim, boolean> = {
    high_protein: kcal > 0 && proteinG * KCAL_PER_G_PROTEIN >= 0.2 * kcal,
    source_of_fibre: fiberG !== null && (fiberG >= 3 || (kcal > 0 && (fiberG * 100) / kcal >= 1.5)),
    low_sugar: sugarsG !== null && sugarsG <= UP_TO.sugar[state],
    low_fat: fatG <= UP_TO.fat[state],
    low_salt: saltG !== null && saltG <= UP_TO.salt,
    low_energy: kcal <= UP_TO.kcal[state]
  }
  return CLAIMS.filter((claim) => holds[claim])
}
