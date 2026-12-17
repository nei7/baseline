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
