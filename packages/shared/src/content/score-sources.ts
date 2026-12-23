/**
 * What the scores of a night, of the recovery after it, of the load and of the stress of the body
 * stand on (domain/scores.ts, domain/load.ts), and where they stand on nothing. Checked on the date
 * below: every DOI at doi.org and Crossref, the words in the full text where it could be read. Of
 * Plews and of Doherty only the abstracts could be read, and of Hirshkowitz the table in a copy of the
 * published paper. The pages of WHOOP for people refused a program; only its pages for developers
 * were read.
 *
 * The formulas are ours. No maker of a wearable publishes theirs (Doherty 2025), so nothing here is
 * the score of any of them, and none of ours has been compared with how people feel or do. What the
 * papers give is which things belong in such a number and how to look at them: the hours of sleep
 * next to what adults are advised, the night next to the nights before on the clock, the variability
 * of the heart next to the person's own. The weights of the parts, the edges of the bands and the
 * scales 0 to 21 and 0 to 3 are choices of this app, and the screens say so.
 *
 * Three limits the screens have to keep saying. The advice on hours is for adults up to 64, and for
 * people of 65 and over it is 7 to 8. Those who watch the variability of athletes read means of several
 * days, not one night, and found no proof that any threshold matters (Buchheit 2014). And steering
 * training by it made little difference (Manresa-Rocamora 2021).
 *
 * Of what a watch calls stress, see signal-sources.ts: it mostly does not go with what people say.
 */
import type { Source } from './habit-library'
import { LEOTA_2026, NUNAN_2010, OHAYON_2017, SLETTEN_2023 } from './night-sources'
import { BANISTER_1992, SIEPE_2025, VAN_DE_VEN_2025, ZHANG_2020 } from './signal-sources'

export const SCORE_SOURCES_VERIFIED_ON = '2026-12-23'

// ---- the night --------------------------------------------------------------------------------

/**
 * Fifteen experts, a vote by the RAND method: "Adults should sleep 7 or more hours per night on a
 * regular basis to promote optimal health." For ages 18 to 60. It sets no upper end: more than 9
 * hours may suit young adults, people catching up on sleep and people who are ill.
 */
export const WATSON_2015: Source = {
  citation:
    'Watson N.F., Badr M.S., Belenky G., Bliwise D.L., Buxton O.M., Buysse D., Dinges D.F., Gangwisch J., Grandner M.A., Kushida C., Malhotra R.K., Martin J.L., Patel S.R., Quan S., Tasali E. (2015). Recommended Amount of Sleep for a Healthy Adult: A Joint Consensus Statement of the American Academy of Sleep Medicine and Sleep Research Society. Sleep 38(6):843–844.',
  url: 'https://doi.org/10.5665/sleep.4716'
}

/**
 * A panel of eighteen, for healthy people: 7 to 9 hours for ages 18 to 25 and 26 to 64, and 7 to 8
 * from 65 on. Six hours "may be appropriate" for some adults, and so may ten. The eight hours a night
 * is measured against when the person set no aim are the middle of 7 to 9, and that choice is ours.
 */
export const HIRSHKOWITZ_2015: Source = {
  citation:
    "Hirshkowitz M., Whiton K., Albert S.M., Alessi C., Bruni O., DonCarlos L., Hazen N., Herman J., Katz E.S., Kheirandish-Gozal L., Neubauer D.N., O'Donnell A.E., Ohayon M., Peever J., Rawding R., Sachdeva R.C., Setters B., Vitiello M.V., Ware J.C., Adams Hillard P.J. (2015). National Sleep Foundation's sleep time duration recommendations: methodology and results summary. Sleep Health 1(1):40–43.",
  url: 'https://doi.org/10.1016/j.sleh.2014.12.010'
}

/**
 * Where the scale of regularity is from. The Sleep Regularity Index is the chance of being in the
 * same state, asleep or awake, at two moments a day apart, put on a scale where 100 is a life by the
 * clock and 0 is chance. In 61 students who kept a sleep diary for 30 days it went from 38 to 86.
 * The paper is about their grades, not their health. Ours is counted from when each night began and
 * ended, not minute by minute, and it never goes below 0.
 */
export const PHILLIPS_2017: Source = {
  citation:
    "Phillips A.J.K., Clerx W.M., O'Brien C.S., Sano A., Barger L.K., Picard R.W., Lockley S.W., Klerman E.B., Czeisler C.A. (2017). Irregular sleep/wake patterns are associated with poorer academic performance and delayed circadian and sleep/wake timing. Scientific Reports 7(1):3216.",
  url: 'https://doi.org/10.1038/s41598-017-03171-4'
}

/**
 * Why regularity is a part of the score at all. 60,977 people of the UK Biobank, 63 years old on
 * average, wore an accelerometer for a week. Those who slept more regularly died less often in the
 * years after: by 20 to 48% next to the least regular fifth. It was observed, not tried: "Sleep
 * regularity may be both a cause and marker of premature mortality risk."
 */
export const WINDRED_2024: Source = {
  citation: 'Windred D.P., Burns A.C., Lane J.M., Saxena R., Rutter M.K., Cain S.W., Phillips A.J.K. (2024). Sleep regularity is a stronger predictor of mortality risk than sleep duration: A prospective cohort study. Sleep 47(1):zsad253.',
  url: 'https://doi.org/10.1093/sleep/zsad253'
}

// ---- the recovery -----------------------------------------------------------------------------

/**
 * How those who train athletes read the pulse and its variability: each athlete next to their own
 * usual, never next to others, and by means of three or four days and more, "as opposed to isolated
 * measures taken on single days". It also says that "there is currently no evidence that changes
 * greater than any fraction" of a person's usual spread "would actually be meaningful in practice".
 * A review by one author, about athletes. Our number is of one night, which is the weaker reading.
 */
export const BUCHHEIT_2014: Source = {
  citation: 'Buchheit M. (2014). Monitoring training status with HR measures: do all roads lead to Rome? Frontiers in Physiology 5:73.',
  url: 'https://doi.org/10.3389/fphys.2014.00073'
}

/**
 * A review with cases of elite endurance athletes: the variability of the heart is worth following
 * over time for each of them, and how to use it in practice "are yet to be established". Only the
 * abstract could be read.
 */
export const PLEWS_2013: Source = {
  citation: 'Plews D.J., Laursen P.B., Stanley J., Kilding A.E., Buchheit M. (2013). Training Adaptation and Heart Rate Variability in Elite Endurance Athletes: Opening the Door to Effective Monitoring. Sports Medicine 43(9):773–781.',
  url: 'https://doi.org/10.1007/s40279-013-0071-8'
}

/**
 * What it gives to plan training by the variability of the morning instead of a plan made ahead: ten
 * comparisons, 199 people from untrained to athletes. Fitness and endurance came out a little better, and
 * the difference could be chance (0.20 of a standard deviation, from −0.07 to 0.47, and 0.20, from
 * −0.09 to 0.48). So a low number here is no reason to skip a workout, and the screen does not say so.
 */
export const MANRESA_ROCAMORA_2021: Source = {
  citation:
    'Manresa-Rocamora A., Sarabia J.M., Javaloyes A., Flatt A.A., Moya-Ramón M. (2021). Heart Rate Variability-Guided Training for Enhancing Cardiac-Vagal Modulation, Aerobic Fitness, and Endurance Performance: A Methodological Systematic Review with Meta-Analysis. International Journal of Environmental Research and Public Health 18(19):10299.',
  url: 'https://doi.org/10.3390/ijerph181910299'
}

/**
 * Fourteen scores of ten makers of wearables, read from what the makers publish. Most are built from
 * the variability of the heart (86%), the resting pulse (79%), movement (71%) and the length of sleep
 * (71%). "None of the manufacturers disclosed their exact algorithmic formulas, and few provided
 * empirical validation or peer-reviewed evidence". Only the abstract could be read. The same holds
 * for the scores of this app, save that their formulas are open.
 */
export const DOHERTY_2025: Source = {
  citation: 'Doherty C., Baldwin M., Lambe R., Burke D., Altini M. (2025). Readiness, recovery, and strain: an evaluation of composite health scores in consumer wearables. Translational Exercise Biomedicine 2(2):128–144.',
  url: 'https://doi.org/10.1515/teb-2025-0001'
}

// ---- the scales -------------------------------------------------------------------------------

/**
 * Where the look of two scales is from, and nothing more. WHOOP describes its Strain as "a number on
 * a 0 to 21 scale" that "is not on a linear scale", in four bands (to 9, 10 to 13, 14 to 17, from 18),
 * and its Recovery in three (to 33, 34 to 66, from 67). The scale of the load and the bands of the
 * recovery here have the same edges, so that the numbers read alike to somebody who knows them. How
 * WHOOP works its numbers out is not public, and ours are not theirs. What it says of its measure of
 * stress could not be read, so the scale 0 to 3 here is described as ours alone.
 */
export const WHOOP_SCALES: Source = {
  citation: 'WHOOP. WHOOP 101. Documentation for developers, read on 23 December 2026.',
  url: 'https://developer.whoop.com/docs/whoop-101/'
}

/** What stands behind the score of a night, in the order the screen tells its parts: the hours, the regularity, how much of it was sleep. */
export const SLEEP_SCORE_SOURCES: readonly Source[] = [WATSON_2015, HIRSHKOWITZ_2015, SLETTEN_2023, PHILLIPS_2017, WINDRED_2024, OHAYON_2017, LEOTA_2026]

/** What stands behind the recovery, and what speaks against leaning on it. */
export const RECOVERY_SOURCES: readonly Source[] = [NUNAN_2010, BUCHHEIT_2014, PLEWS_2013, MANRESA_ROCAMORA_2021, DOHERTY_2025, WHOOP_SCALES]

/** What stands behind the load on its scale: the weight of a minute, how well a wrist reads the pulse, and where the scale is from. */
export const STRAIN_SOURCES: readonly Source[] = [BANISTER_1992, ZHANG_2020, DOHERTY_2025, WHOOP_SCALES]

/** What is known of telling stress by the pulse: mostly that it does not go with what people say. */
export const STRESS_LEVEL_SOURCES: readonly Source[] = [SIEPE_2025, VAN_DE_VEN_2025, NUNAN_2010]
