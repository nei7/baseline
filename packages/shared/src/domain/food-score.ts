/**
 * How good a food is for health, from 1 to 100, by Food Compass 2.0 (Barrett and others, Nature
 * Food 2024, doi:10.1038/s43016-024-01053-3, CC BY 4.0): the words for it that the server and the
 * screens share. It is counted on the server (apps/api/src/nutrition/food-score.ts), which has the
 * tables for it.
 */

/** What moves the score, up and then down. */
export const SCORE_REASONS = [
  'fibre', 'protein', 'vitamins', 'minerals', 'unsaturated', 'omega3', 'fermented', 'simple',
  'fruit', 'vegetables', 'legumes', 'wholeGrain', 'nuts', 'seafood', 'yoghurt', 'plantOil',
  'saturated', 'fewFibre', 'salt', 'sugar', 'refined', 'meat', 'nitrites', 'additives', 'processed', 'fried'
] as const
export type ScoreReason = (typeof SCORE_REASONS)[number]

/** The three of the paper: food to be encouraged, to be eaten in moderation, and to be kept small. */
export const SCORE_BANDS = ['often', 'moderate', 'seldom'] as const
export type ScoreBand = (typeof SCORE_BANDS)[number]

/** The lowest score of each band. */
export const BAND_FROM: Record<ScoreBand, number> = { often: 70, moderate: 31, seldom: 1 }

export const scoreBand = (value: number): ScoreBand => SCORE_BANDS.find((band) => value >= BAND_FROM[band]) ?? 'seldom'

/** What a score was counted from: the label and the ingredients; the ingredients, with values that are an estimate; or only the scores of products called alike. */
export const SCORE_BASES = ['counted', 'estimated', 'alike'] as const
export type ScoreBasis = (typeof SCORE_BASES)[number]
