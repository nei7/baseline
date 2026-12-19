/**
 * What is known about the pulse from a wrist, and about telling stress by it. Checked at Europe PMC,
 * Crossref and PMC on the date below; of the first two only the abstracts could be read.
 *
 * They are why the app shows when the body was stirred up and gives no score of stress: what a watch
 * called stress mostly did not go with what people said, and even a pulse corrected for movement told
 * mental stress from effort only now and then. No study was found of how well this strap counts steps,
 * or of any WHOOP in strength training, and the app says so.
 */
import type { Source } from './habit-library'

export const SIGNAL_SOURCES_VERIFIED_ON = '2026-12-19'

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
