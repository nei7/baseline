/**
 * What is known about taking it easier for a while. Checked at PubMed on the date below.
 *
 * The advice of the app rests mostly on practice: the first source is an agreement of coaches,
 * not an experiment. The second is one, and it did not favour the break: 39 trained people,
 * nine weeks, one of the two groups with a full week off in the middle. Muscle grew the same, leg strength
 * improved less. That is why the app offers a lighter session and does not recommend it.
 */
import type { Source } from './habit-library'

export const TRAINING_SOURCES_VERIFIED_ON = '2026-12-17'

export const BELL_2023: Source = {
  citation: 'Bell L., Strafford B.W., Coleman M., Androulakis Korakakis P., Nolan D. (2023). Integrating Deloading into Strength and Physique Sports Training Programmes: An International Delphi Consensus Approach. Sports Medicine - Open 9(1):87.',
  url: 'https://doi.org/10.1186/s40798-023-00633-0'
}

export const COLEMAN_2024: Source = {
  citation: 'Coleman M., Burke R., Augustin F., Piñero A., Maldonado J., Fisher J.P., Israetel M., Androulakis Korakakis P., Swinton P., Oberlin D., Schoenfeld B.J. (2024). Gaining more from doing less? The effects of a one-week deload period during supervised resistance training on muscular adaptations. PeerJ 12:e16777.',
  url: 'https://doi.org/10.7717/peerj.16777'
}

/**
 * How much a muscle works in an exercise. Checked at PubMed on 2026-12-19.
 *
 * Why there are no percentages: a review of studies that compare the signals of muscles (EMG) found
 * that what is concluded from such comparisons is often not justified.
 */
export const VIGOTSKY_2018: Source = {
  citation: 'Vigotsky A.D., Halperin I., Lehman G.J., Trajano G.S., Vieira T.M. (2018). Interpreting Signal Amplitudes in Surface Electromyography Studies in Sport and Rehabilitation Sciences. Frontiers in Physiology 8:985.',
  url: 'https://doi.org/10.3389/fphys.2017.00985'
}

/** 67 studies, 2058 people: of three ways to count the sets of a muscle that only helps (1, ½, 0), a half fitted best. */
export const PELLAND_2026: Source = {
  citation: 'Pelland J.C., Remmert J.F., Robinson Z.P., Hinson S.R., Zourdos M.C. (2026). The Resistance Training Dose Response: Meta-Regressions Exploring the Effects of Weekly Volume and Frequency on Muscle Hypertrophy and Strength Gains. Sports Medicine 56(2):481-505.',
  url: 'https://doi.org/10.1007/s40279-025-02344-w'
}

/** The same group, on sets within a session. It says outright that the half itself was not measured. */
export const REMMERT_2026: Source = {
  citation: 'Remmert J.F., Pelland J.C., Robinson Z.P., Hinson S.R., Zourdos M.C. (2026). Is There Too Much of a Good Thing? Meta-regressions of the Effect of Per-Session Volume on Hypertrophy and Strength: A Systematic Review. Sports Medicine.',
  url: 'https://doi.org/10.1007/s40279-026-02590-6'
}
