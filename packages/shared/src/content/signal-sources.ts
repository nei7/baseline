/**
 * What is known about the pulse from a wrist, about telling stress by it, and about working out a
 * load from it. Checked at Europe PMC, Crossref, PubMed and PMC on the date below. Of Siepe and van de
 * Ven only the abstracts could be read, and of Zhang, Bent, Achten and Nes only the abstracts were.
 *
 * They are why the app shows when the body was stirred up and gives no score of stress: what a watch
 * called stress mostly did not go with what people said, and even a pulse corrected for movement told
 * mental stress from effort only now and then. No study was found of how well this strap counts steps,
 * and the app says so. Of strength training there is the review of Zhang et al., of wrist sensors of
 * fifteen brands taken together.
 *
 * The second half is what the load of a day stands on (domain/load.ts) and where it is weak: the
 * weight of a minute was made for one training session, and a wrist reads strength training too low.
 */
import type { Source } from './habit-library'

export const SIGNAL_SOURCES_VERIFIED_ON = '2026-12-22'

/** 781 students with a watch for three months: "measures of stress did not overlap for most individuals". */
export const SIEPE_2025: Source = {
  citation: 'Siepe B.S., Tutunji R., Rieble C.L., Proppert R.K.K., Fried E.I. (2025). Associations between ecological momentary assessment and passive sensor data in a large student sample. Journal of Psychopathology and Clinical Science 134(8):912–925.',
  url: 'https://doi.org/10.1037/abn0001013'
}

/**
 * 197 people in a laboratory. The pulse beyond what movement and posture explain told mental stress
 * from effort better than the pulse alone, and still to a limited degree (recall 0.32, precision 0.31).
 */
export const VAN_DE_VEN_2025: Source = {
  citation: 'van de Ven S.R.B., Gevonden M.J., Noordzij M.L., de Geus E.J.C. (2025). Accelerometer-based heart rate adjustment for ambulatory stress research. Psychophysiology 62(1):e14721.',
  url: 'https://doi.org/10.1111/psyp.14721'
}

/**
 * 28 healthy, active young adults, WHOOP 4.0 on the wrist against a chest strap. Off by 2.9% at rest, 5.6%
 * on a bicycle, 6.0% on a treadmill and 17.2% in burpees. Strength training was not a part of it.
 */
export const MOGHADDAM_2026: Source = {
  citation: 'Moghaddam M., Collins J.P., Gardner C.E., Rabel M.C. (2026). Impact of Anatomical Placement on the Accuracy of Wearable Heart Rate Monitors During Rest and Various Exercise Intensities. Sensors 26(1):176.',
  url: 'https://doi.org/10.3390/s26010176'
}

// ---- the load ---------------------------------------------------------------------------------

/**
 * 44 studies of wrist sensors of 15 brands against an ECG or a chest strap. The mean difference was
 * −0.4 beats a minute in sleep, 0 at rest, −0.5 from walking to running on a treadmill, −4.6 on a
 * bicycle and −7.3 (−10.5 to −4.1) in resistance training, where it grew by 3 beats for every 10
 * beats of heart rate.
 */
export const ZHANG_2020: Source = {
  citation: 'Zhang Y., Weaver R.G., Armstrong B., Burkart S., Zhang S., Beets M.W. (2020). Validity of Wrist-Worn photoplethysmography devices to measure heart rate: A systematic review and meta-analysis. Journal of Sports Sciences 38(17):2021–2034.',
  url: 'https://doi.org/10.1080/02640414.2020.1767348'
}

/** The absolute error of wrist sensors during activity was on average 30% higher than at rest, and devices differed from one another. */
export const BENT_2020: Source = {
  citation: 'Bent B., Goldstein B.A., Kibbe W.A., Dunn J.P. (2020). Investigating sources of inaccuracy in wearable optical heart rate sensors. NPJ Digital Medicine 3:18.',
  url: 'https://doi.org/10.1038/s41746-020-0226-6'
}

/** A review: dehydration and the temperature around "can have a profound effect" on how the heart rate goes with effort. */
export const ACHTEN_2003: Source = {
  citation: 'Achten J., Jeukendrup A.E. (2003). Heart rate monitoring: applications and limitations. Sports Medicine 33(7):517–538.',
  url: 'https://doi.org/10.2165/00007256-200333070-00004'
}

/** 3320 healthy men and women at a verified maximal effort: 211 − 0.64 × age, with a standard error of 10.8 beats a minute. */
export const NES_2013: Source = {
  citation: 'Nes B.M., Janszky I., Wisløff U., Støylen A., Karlsen T. (2013). Age-predicted maximal heart rate in healthy subjects: The HUNT fitness study. Scandinavian Journal of Medicine & Science in Sports 23(6):697–704.',
  url: 'https://doi.org/10.1111/j.1600-0838.2012.01445.x'
}

/**
 * What a minute weighs as the pulse nears the highest one: e^(b·x), with b of 1.92 for men and 1.67 for
 * women. Made for one training session, after the way lactate rises with effort. A whole day is the
 * use this app makes of it, and nobody has studied that.
 */
export const BANISTER_1992: Source = {
  citation: 'Banister E.W., Morton R.H., Fitz-Clarke J. (1992). Dose/response effects of exercise modeled from training: physical and biochemical measures. The Annals of Physiological Anthropology 11(3):345–356.',
  url: 'https://doi.org/10.2114/ahs1983.11.345'
}

/** The position stand of the ACSM. Its table 5 has the zones of effort as shares of the heart-rate reserve. */
export const GARBER_2011: Source = {
  citation: 'Garber C.E., Blissmer B., Deschenes M.R., Franklin B.A., Lamonte M.J., Lee I.M., Nieman D.C., Swain D.P. (2011). American College of Sports Medicine position stand. Quantity and quality of exercise for developing and maintaining cardiorespiratory, musculoskeletal, and neuromotor fitness in apparently healthy adults: guidance for prescribing exercise. Medicine & Science in Sports & Exercise 43(7):1334–1359.',
  url: 'https://doi.org/10.1249/MSS.0b013e318213fefb'
}

/**
 * The recommendations of the INTERLIVE network for the pulse from consumer wearables: the pulse of the
 * night as the resting one (the lowest mean of two hours of it), and ten hours awake for a day to count.
 */
export const SCHUMANN_2025: Source = {
  citation: 'Schumann M., Feuerbacher J.F., Heinrich L., Olvera-Rojas M., Sclafani A., Brønd J.C., Grøntved A., Caulfield B., Ekelund U., Bloch W., Cheng S., Sardinha L.B., Ortega F.B. (2025). Using Free-Living Heart Rate Data as an Objective Method to Assess Physical Activity: A Scoping Review and Recommendations by the INTERLIVE-Network Targeting Consumer Wearables. Sports Medicine 55(2):275–300.',
  url: 'https://doi.org/10.1007/s40279-024-02159-1'
}

/** What stands behind the load, in the order the screen speaks of them. */
export const LOAD_SOURCES: readonly Source[] = [ZHANG_2020, BENT_2020, ACHTEN_2003, BANISTER_1992, GARBER_2011, SCHUMANN_2025, NES_2013]
