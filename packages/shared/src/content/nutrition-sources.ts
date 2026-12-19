/**
 * The sources behind the numbers of the target calculator. Each was checked at its source on the
 * date below (see CLAUDE.md). What the calculator uses beyond them is convention, and the app
 * says so next to the result.
 */
import type { Source } from './habit-library'

export const NUTRITION_SOURCES_VERIFIED_ON = '2026-12-16'

/** The equation for resting energy expenditure: derived from 498 healthy adults aged 19 to 78. */
export const MIFFLIN_1990: Source = {
  citation: 'Mifflin M.D., St Jeor S.T., Hill L.A., Scott B.J., Daugherty S.A., Koh Y.O. (1990). A new predictive equation for resting energy expenditure in healthy individuals. American Journal of Clinical Nutrition 51(2):241–247.',
  url: 'https://doi.org/10.1093/ajcn/51.2.241'
}

/**
 * How well the equation does for one person: a systematic review of validation studies. Its
 * abstract says the equation predicted resting metabolic rate within 10% of the measured value
 * in more people than any other equation, and that noteworthy errors remain for individuals.
 */
export const FRANKENFIELD_2005: Source = {
  citation: 'Frankenfield D., Roth-Yousey L., Compher C. (2005). Comparison of predictive equations for resting metabolic rate in healthy nonobese and obese adults: a systematic review. Journal of the American Dietetic Association 105(5):775–789.',
  url: 'https://doi.org/10.1016/j.jada.2005.02.005'
}

/** Where the generic foods and their values come from. USDA asks to be named. */
export const FOOD_DATA_SOURCE: Source = {
  citation: 'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central (Foundation Foods, SR Legacy). Domena publiczna, CC0 1.0.',
  url: 'https://fdc.nal.usda.gov/'
}

/** Where the products behind barcodes come from. Its terms ask to be named with a link, and the licence too. */
export const OPEN_FOOD_FACTS_SOURCE: Source = {
  citation: 'Open Food Facts, otwarta baza produktów tworzona przez wolontariuszy. Licencja Open Database License (ODbL).',
  url: 'https://world.openfoodfacts.org/'
}
