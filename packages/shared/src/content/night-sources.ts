/**
 * What is known about nights measured by consumer devices. Checked at PubMed and Europe PMC on
 * the date below.
 *
 * In both studies of devices healthy adults slept in a laboratory with the devices and with
 * electrodes, the reference method. Telling that somebody sleeps went well, telling that they lie
 * awake much worse, and telling the stages of sleep apart badly: 50 to 65% agreement in the first
 * study, "inconsistent" in the second. The authors of the first one say that their research group
 * is supported by the maker of one of the devices. Neither study tested the app a night here comes
 * from, which may work the stages out in its own way.
 */
import type { Source } from './habit-library'

export const NIGHT_SOURCES_VERIFIED_ON = '2026-12-18'

/** 53 healthy adults, one night, six devices against polysomnography. */
export const MILLER_2022: Source = {
  citation: 'Miller D.J., Sargent C., Roach G.D. (2022). A Validation of Six Wearable Devices for Estimating Sleep, Heart Rate and Heart Rate Variability in Healthy Adults. Sensors 22(16):6317.',
  url: 'https://doi.org/10.3390/s22166317'
}

/** 34 healthy young adults, three nights, seven devices against polysomnography. */
export const CHINOY_2021: Source = {
  citation: 'Chinoy E.D., Cuellar J.A., Huwa K.E., Jameson J.T., Watson C.H., Bessman S.C., Hirsch D.A., Cooper A.D., Drummond S.P.A., Markwald R.R. (2021). Performance of seven consumer sleep-tracking devices compared with polysomnography. Sleep 44(5):zsaa291.',
  url: 'https://doi.org/10.1093/sleep/zsaa291'
}

/** 44 studies, 21,438 healthy people: heart rate variability differs a lot from person to person. */
export const NUNAN_2010: Source = {
  citation: 'Nunan D., Sandercock G.R.H., Brodie D.A. (2010). A quantitative systematic review of normal values for short-term heart rate variability in healthy adults. Pacing and Clinical Electrophysiology 33(11):1407–1417.',
  url: 'https://doi.org/10.1111/j.1540-8159.2010.02841.x'
}
