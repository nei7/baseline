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

export const NIGHT_SOURCES_VERIFIED_ON = '2026-12-22'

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

/**
 * How the Android app finds a night of the strap it reads by itself: from how long the wrist keeps
 * its angle (apps/mobile/lib/domain/strap_sleep.dart). Against polysomnography in 22 healthy good
 * sleepers the length of the night was off by 37.7 minutes on average, either way. Here it only
 * says from when to when the night was; sleep and its stages within it come from a network of our
 * own, see below. It steps in for that network when the pulse was lost.
 */
export const VAN_HEES_2018: Source = {
  citation: 'van Hees V.T., Sabia S., Jones S.E., Wood A.R., Anderson K.N., Kivimäki M., Frayling T.M., Pack A.I., Bucan M., Trenell M.I., Mazzotti D.R., Gehrman P.R., Singh-Manoux B.A., Weedon M.N. (2018). Estimating sleep parameters using an accelerometer without sleep diary. Scientific Reports 8:12975.',
  url: 'https://doi.org/10.1038/s41598-018-31266-z'
}

/** The rule for being asleep within it: the angle of the arm does not change by more than 5° for 5 minutes or longer. */
export const VAN_HEES_2015: Source = {
  citation: 'van Hees V.T., Sabia S., Anderson K.N., Denton S.J., Oliver J., Catt M., Abell J.G., Kivimäki M., Trenell M.I., Singh-Manoux A. (2015). A Novel, Open Access Method to Assess Sleep Duration Using a Wrist-Worn Accelerometer. PLoS ONE 10(11):e0142533.',
  url: 'https://doi.org/10.1371/journal.pone.0142533'
}

/**
 * On whose nights the network that tells the stages (research/sleep-stages) was tried, after it had
 * learnt from other people in other laboratories: healthy adults who slept with electrodes. In the
 * first of these studies with an ECG, in the other two with a sensor on the wrist as well.
 */
export const GUILLOT_2020: Source = {
  citation: 'Guillot A., Sauvet F., During E.H., Thorey V. (2020). Dreem Open Datasets: Multi-Scored Sleep Datasets to Compare Human and Automated Sleep Staging. IEEE Transactions on Neural Systems and Rehabilitation Engineering 28(9):1955–1965.',
  url: 'https://doi.org/10.1109/TNSRE.2020.3011181'
}

export const WALCH_2019: Source = {
  citation: 'Walch O., Huang Y., Forger D., Goldstein C. (2019). Sleep stage prediction with raw acceleration and photoplethysmography heart rate data derived from a consumer wearable device. Sleep 42(12):zsz180.',
  url: 'https://doi.org/10.1093/sleep/zsz180'
}

export const DJANIAN_2026: Source = {
  citation: 'Djanian S., Nielsen T.D., Nielsen S.H., Bruun A. (2026). Towards real-time sleep stage classification: a deep learning approach leveraging PPG and ECG. Physiological Measurement 47(4):045007.',
  url: 'https://doi.org/10.1088/1361-6579/ae5458'
}

/** 44 studies, 21,438 healthy people: heart rate variability differs a lot from person to person. */
export const NUNAN_2010: Source = {
  citation: 'Nunan D., Sandercock G.R.H., Brodie D.A. (2010). A quantitative systematic review of normal values for short-term heart rate variability in healthy adults. Pacing and Clinical Electrophysiology 33(11):1407–1417.',
  url: 'https://doi.org/10.1111/j.1540-8159.2010.02841.x'
}

/**
 * What of a night says something about how good the sleep was. A panel of experts reviewed 277
 * studies and voted three times: for otherwise healthy people they agreed on the time it takes to
 * fall asleep, the number of awakenings longer than 5 minutes, the time awake after falling asleep
 * and sleep efficiency. About the stages of sleep and about naps there was "less or no consensus",
 * which is why a stage has no goal here. Their sleep efficiency is sleep as a share of the time in
 * bed. Ours is a share of the time from falling asleep to waking up, because nothing tells us when
 * the person went to bed, so the screen does not call it that.
 */
export const OHAYON_2017: Source = {
  citation: "Ohayon M., Wickwire E.M., Hirshkowitz M., Albert S.M., Avidan A., Daly F.J., Dauvilliers Y., Ferri R., Fung C., Gozal D., Hazen N., Krystal A., Lichstein K., Mallampalli M., Plazzi G., Rawding R., Scheer F.A., Somers V., Vitiello M.V. (2017). National Sleep Foundation's sleep quality recommendations: first report. Sleep Health 3(1):6–19.",
  url: 'https://doi.org/10.1016/j.sleh.2016.11.006'
}

/**
 * How many nights it takes to know a person. 10,412 normal sleepers wore a WHOOP for a year. Their
 * mean was reliable (r > .80) from 2 to 7 nights: 7 for the time asleep, 3 for falling asleep, 4 for
 * waking, 5 for the time awake in the night. How much their nights differ from one another took 41
 * to 65 nights, and from 7 to 14 it was poor (r .50 to .67). So a mean of a week is sound, and a
 * usual range from four weeks is rough. Three of the authors are paid by WHOOP (full text).
 */
export const LEOTA_2026: Source = {
  citation: 'Leota J., Messman B.A., Le F., Jasinski S., Capodilupo E.R., Facer-Childs E.R., Wiley J.F. (2026). How many nights are needed? The short-term stability of intraindividual variability in sleep parameters derived from accelerometry data in a cohort of normal sleepers. Sleep 49(6):zsag040.',
  url: 'https://doi.org/10.1093/sleep/zsag040'
}

/**
 * Why the hours of sleep are shown night by night. A panel of experts reviewed 63 publications and
 * agreed by vote that regular times of falling asleep and waking are important for health, safety
 * and performance. A consensus of experts and no experiment, and it gives no number to aim at. Since
 * 23 December 2026 how alike a night lies to the nights before is a part of its score (score-sources.ts),
 * and how much of the score it is, is a choice of this app.
 */
export const SLETTEN_2023: Source = {
  citation: 'Sletten T.L., Weaver M.D., Foster R.G., Gozal D., Klerman E.B., Rajaratnam S.M.W., Roenneberg T., Takahashi J.S., Turek F.W., Vitiello M.V., Young M.W., Czeisler C.A. (2023). The importance of sleep regularity: a consensus statement of the National Sleep Foundation sleep timing and variability panel. Sleep Health 9(6):801–820.',
  url: 'https://doi.org/10.1016/j.sleh.2023.07.016'
}

/** What stands behind the nights the Android app works out by itself, in the order they are shown. */
export const OWN_NIGHT_SOURCES: readonly Source[] = [VAN_HEES_2018, VAN_HEES_2015, GUILLOT_2020, WALCH_2019, DJANIAN_2026]
