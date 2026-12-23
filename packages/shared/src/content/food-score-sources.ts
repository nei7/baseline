/**
 * Where the score of a food comes from, and how much it is worth. Checked at Crossref and in the
 * papers themselves on the date below. What is known of it is from watching people, not from an
 * experiment, so by the grades of habit-library.ts the evidence is weak: C. The screen says so, and
 * that ours is counted from a label, not in a laboratory.
 */
import type { EvidenceGrade, Source } from './habit-library'

export const FOOD_SCORE_SOURCES_VERIFIED_ON = '2026-12-21'
export const FOOD_SCORE_EVIDENCE: EvidenceGrade = 'C'

/**
 * Food Compass 2.0, under CC BY 4.0. It weighs what 100 kcal of a food bring. Its authors would have
 * food from 70 points up encouraged, from 31 to 69 eaten in moderation, and up to 30 kept small. Of
 * 47,099 adults in the United States those whose diet scored 10.8 points higher (one standard
 * deviation) had a lower risk of dying of any cause (hazard ratio 0.92, 0.88 to 0.95).
 *
 * It rates mixed dishes too. How it takes them, by the energy of their ingredients, is in table 10 of
 * its supplement, read on 2026-12-23; what of that the app does is in dish-score.ts of the API.
 */
export const BARRETT_2024: Source = {
  citation: 'Barrett E.M., Shi P., Blumberg J.B., O’Hearn M., Micha R., Mozaffarian D. (2024). Food Compass 2.0 is an improved nutrient profiling system to characterize healthfulness of foods and beverages. Nature Food 5(11):911–915.',
  url: 'https://doi.org/10.1038/s43016-024-01053-3'
}

/** NOVA: which ingredients and additives mark a food as ultra-processed. */
export const MONTEIRO_2019: Source = {
  citation: 'Monteiro C.A. i in. (2019). Ultra-processed foods: what they are and how to identify them. Public Health Nutrition 22(5):936–941.',
  url: 'https://doi.org/10.1017/S1368980018003762'
}
