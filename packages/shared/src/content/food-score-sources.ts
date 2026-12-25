/**
 * Where the score of a food comes from, and how much it is worth. Checked at Crossref and in the
 * papers themselves on the dates below. What is known of it is from watching people, not from an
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

/**
 * The same for a whole diet: the middle of the scores of the foods, weighed by energy. 47,999 adults in
 * the United States, by the first version of the score: 35.5 on average, 99.5 in 100 of them below 70, and a lower risk
 * of dying of any cause with a diet that scored 10.9 points higher (hazard ratio 0.93, 0.89 to 0.96).
 * Read in Europe PMC (PMC9681774) on 2026-12-25. What a meal plan scores is counted so.
 */
export const OHEARN_2022: Source = {
  citation: 'O’Hearn M., Erndt-Marino J., Gerber S. i in. (2022). Validation of Food Compass with a healthy diet, cardiometabolic health, and mortality among U.S. adults, 1999–2018. Nature Communications 13:7066.',
  url: 'https://doi.org/10.1038/s41467-022-34195-8'
}

/** NOVA: which ingredients and additives mark a food as ultra-processed. */
export const MONTEIRO_2019: Source = {
  citation: 'Monteiro C.A. i in. (2019). Ultra-processed foods: what they are and how to identify them. Public Health Nutrition 22(5):936–941.',
  url: 'https://doi.org/10.1017/S1368980018003762'
}

/*
 * Why white rice, light groats and pasta lose no points here for refined grain, though the authors of
 * the score take about 15 for it: the owner's decision of 2026-12-24, after a reading of the four
 * studies below on that day. All of them watched people, so they are as weak as the rest. Nobody has
 * studied semolina, couscous or light groats by themselves: they are counted like the rice.
 */

/** Of heart disease, cancer and death there was "little evidence of an association with refined grains, white rice, total rice, or total grains". */
export const AUNE_2016: Source = {
  citation: 'Aune D. i in. (2016). Whole grain consumption and risk of cardiovascular disease, cancer, and all cause and cause specific mortality: systematic review and dose-response meta-analysis of prospective studies. BMJ 353:i2716.',
  url: 'https://doi.org/10.1136/bmj.i2716'
}

/**
 * 137,130 people in 21 countries, for 9.5 years. White rice went with nothing, also from 450 g of it a
 * day (hazard ratio 0.97, 0.86 to 1.08). Refined grain, which there is white bread, pasta, breakfast
 * cereals, crackers and cakes together, went with more deaths from 350 g a day (1.27, 1.11 to 1.46).
 */
export const SWAMINATHAN_2021: Source = {
  citation: 'Swaminathan S. i in. (2021). Associations of cereal grains intake with cardiovascular disease and mortality across 21 countries in Prospective Urban and Rural Epidemiology study: prospective cohort study. BMJ 372:m4948.',
  url: 'https://doi.org/10.1136/bmj.m4948'
}

/** 84,555 women after menopause. Those who ate the most pasta had no more heart disease than those who ate the least (0.89, 0.83 to 0.96), and as much diabetes (1.02, 0.96 to 1.07). */
export const HUANG_2021: Source = {
  citation: 'Huang M. i in. (2021). Pasta meal intake in relation to risks of type 2 diabetes and atherosclerotic cardiovascular disease in postmenopausal women: findings from the Women’s Health Initiative. BMJ Nutrition, Prevention & Health 4(1):195–205.',
  url: 'https://doi.org/10.1136/bmjnph-2020-000198'
}

/** The other side of it: type 2 diabetes was more common in those who ate the most white rice (1.55, 1.20 to 2.01) in China and Japan, where people had three to four servings a day, and not in the West (1.12, 0.94 to 1.33). */
export const HU_2012: Source = {
  citation: 'Hu E.A., Pan A., Malik V., Sun Q. (2012). White rice consumption and risk of type 2 diabetes: meta-analysis and systematic review. BMJ 344:e1454.',
  url: 'https://doi.org/10.1136/bmj.e1454'
}

/** Those of a meal plan. */
export const PLAN_SCORE_SOURCES: Source[] = [OHEARN_2022, BARRETT_2024, MONTEIRO_2019]

/** In the order in which the screen of a food or a dish speaks of them. */
export const FOOD_SCORE_SOURCES: Source[] = [BARRETT_2024, MONTEIRO_2019, AUNE_2016, SWAMINATHAN_2021, HUANG_2021, HU_2012]
