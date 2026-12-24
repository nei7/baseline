/**
 * The sources behind the numbers of the target calculator. Each was checked at its source on the
 * date below (see CLAUDE.md). What the calculator uses beyond them is convention, and the app
 * says so next to the result.
 */
import { REFERENCE_SOURCE } from '../domain/nutrients'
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

/*
 * What stands under the vitamins and minerals of a product or a dish. The four studies were looked up
 * at Crossref on 2026-12-24, and what is said of them is from their abstracts, read on that day.
 */

/** A review of what heat does to vitamins: the least lasting are vitamin C, folate (40 % kept, for it goes into the water), thiamin (20 to 80 %) and retinol. */
export const LESKOVA_2006: Source = {
  citation: 'Lešková E. i in. (2006). Vitamin losses: Retention during heat treatment and continual changes expressed by mathematical models. Journal of Food Composition and Analysis 19(4):252–276.',
  url: 'https://doi.org/10.1016/j.jfca.2005.04.014'
}

/** Boiling left 49 % of the folate of spinach and 44 % of that of broccoli. Steaming took none that could be told. */
export const MCKILLOP_2002: Source = {
  citation: 'McKillop D.J. i in. (2002). The effect of different cooking methods on folate retention in various foods that are amongst the major contributors to folate intake in the UK diet. British Journal of Nutrition 88(6):681–688.',
  url: 'https://doi.org/10.1079/bjn2002733'
}

/** Wheat of North America grows on soil rich in selenium and has much of it, that of the United Kingdom grows on poor soil and has little. */
export const BROADLEY_2006: Source = {
  citation: 'Broadley M.R. i in. (2006). Biofortification of UK food crops with selenium. Proceedings of the Nutrition Society 65(2):169–181.',
  url: 'https://doi.org/10.1079/PNS2006490'
}

/** The same of Irish flour and bread, which were measured. */
export const MURPHY_2001: Source = {
  citation: 'Murphy J., Cashman K.D. (2001). Selenium content of a range of Irish foods. Food Chemistry 74(4):493–498.',
  url: 'https://doi.org/10.1016/S0308-8146(01)00169-8'
}

/** In the order in which the screen speaks of them. */
export const NUTRIENTS_INSIDE_SOURCES: Source[] = [FOOD_DATA_SOURCE, LESKOVA_2006, MCKILLOP_2002, REFERENCE_SOURCE, BROADLEY_2006, MURPHY_2001]

/** Where the products behind barcodes come from. Its terms ask to be named with a link, and the licence too. */
export const OPEN_FOOD_FACTS_SOURCE: Source = {
  citation: 'Open Food Facts, otwarta baza produktów tworzona przez wolontariuszy. Licencja Open Database License (ODbL).',
  url: 'https://world.openfoodfacts.org/'
}
