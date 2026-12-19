/**
 * Habits a person can start from, each with the reason it is here and the research behind it.
 *
 * Rules for this file (see CLAUDE.md):
 *  - every source was opened and checked on the date in VERIFIED_ON; add a source only after
 *    checking it the same way
 *  - the research is about people who are well, because that is who the app is for; what helps
 *    patients in treatment says little about them
 *  - the grade says how strong the evidence is, honestly, and the caveat says what the research
 *    does not show
 *  - nothing here promises an outcome or replaces treatment
 */
import type { Area } from '../domain/xp'
import type { HabitAuto, HabitKind, HabitSchedule } from '../schemas/habits'

/** A text in every language the app speaks. English comes with the English interface. */
export interface Localised {
  pl: string
}

/**
 * A  meta-analyses of randomised trials point the same way
 * B  randomised trials exist, but few, indirect, or of low certainty
 * C  small or mixed studies, or only observational ones; reasonable to try, not much more
 */
export type EvidenceGrade = 'A' | 'B' | 'C'

export interface Source {
  /** Authors, year, journal: enough to find it without the link. */
  citation: string
  url: string
}

export interface HabitTemplate {
  id: string
  kind: HabitKind
  area: Area
  unit: Localised | null
  target: number | null
  minimalTarget: number | null
  schedule: HabitSchedule
  /** Kept by itself from what is recorded elsewhere in the app, when the template says so. */
  auto?: HabitAuto
  name: Localised
  /** What the research found, in one or two plain sentences. */
  why: Localised
  /** What it did not find, or for whom it may not hold. */
  caveat: Localised
  /** An example of "after what, where", to be replaced by the person's own. */
  cueExample: Localised
  /** The two-minute version for a hard day. */
  minimalLabel: Localised
  evidence: EvidenceGrade
  sources: Source[]
}

export const HABIT_LIBRARY_VERIFIED_ON = '2026-12-18'

export const HABIT_LIBRARY: readonly HabitTemplate[] = [
  {
    id: 'strength-training',
    kind: 'boolean',
    area: 'strength',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'timesPerWeek', times: 3 },
    // A finished workout keeps it: nobody should tick "I trained" after logging the training.
    auto: { type: 'workout' },
    name: { pl: 'Trening siłowy' },
    why: {
      pl: 'W metaanalizie 178 badań z randomizacją trening siłowy zwiększał siłę zdrowych dorosłych przy każdym sprawdzanym układzie serii i ciężarów. Przybywało też mięśni.'
    },
    caveat: { pl: 'W badaniach obserwacyjnych 30–60 minut tygodniowo szło też w parze z dłuższym życiem i zdrowszym sercem. To związek, nie dowód, że sprawia to sam trening.' },
    cueExample: { pl: 'W poniedziałek, środę i piątek po pracy, od razu jadę na siłownię' },
    minimalLabel: { pl: 'Jedna seria każdego ćwiczenia' },
    evidence: 'A',
    sources: [
      {
        citation: 'Currier B.S. i in. (2023). Resistance training prescription for muscle strength and hypertrophy in healthy adults: a systematic review and Bayesian network meta-analysis. British Journal of Sports Medicine 57(18):1211–1220.',
        url: 'https://doi.org/10.1136/bjsports-2023-106807'
      },
      {
        citation: 'Momma H. i in. (2022). Muscle-strengthening activities are associated with lower risk and mortality in major non-communicable diseases: a systematic review and meta-analysis of cohort studies. British Journal of Sports Medicine 56(13):755–763.',
        url: 'https://doi.org/10.1136/bjsports-2021-105061'
      }
    ]
  },
  {
    id: 'walk',
    kind: 'duration',
    area: 'strength',
    unit: { pl: 'min' },
    target: 20,
    minimalTarget: 5,
    schedule: { type: 'daily' },
    name: { pl: 'Spacer' },
    why: { pl: 'W metaanalizach badań z randomizacją regularne chodzenie poprawiało wydolność i nieco obniżało ciśnienie oraz masę ciała dorosłych, którzy wcześniej mało się ruszali.' },
    caveat: { pl: 'Zmiany były niewielkie i nie objęły cholesterolu. Badań jest za mało, żeby ustalić najlepszą dawkę, więc 20 minut to punkt wyjścia, a nie norma.' },
    cueExample: { pl: 'Po obiedzie wychodzę na spacer dookoła osiedla' },
    minimalLabel: { pl: 'Pięć minut na zewnątrz' },
    evidence: 'A',
    sources: [
      {
        citation: 'Oja P. i in. (2018). Effects of frequency, intensity, duration and volume of walking interventions on CVD risk factors: a systematic review and meta-regression analysis of randomised controlled trials among inactive healthy adults. British Journal of Sports Medicine 52(12):769–775.',
        url: 'https://doi.org/10.1136/bjsports-2017-098558'
      },
      {
        citation: 'Murtagh E.M. i in. (2015). The effect of walking on risk factors for cardiovascular disease: an updated systematic review and meta-analysis of randomised control trials. Preventive Medicine 72:34–43.',
        url: 'https://doi.org/10.1016/j.ypmed.2014.12.041'
      }
    ]
  },
  {
    id: 'yoga',
    kind: 'duration',
    area: 'strength',
    unit: { pl: 'min' },
    target: 15,
    minimalTarget: 5,
    schedule: { type: 'timesPerWeek', times: 2 },
    name: { pl: 'Joga lub rozciąganie' },
    why: { pl: 'W metaanalizie 22 badań z randomizacją joga poprawiała równowagę, gibkość i siłę nóg osób starszych. Druga, z 77 badań, pokazała, że regularne rozciąganie zwiększa zakres ruchu u zdrowych osób.' },
    caveat: { pl: 'Jogę badano tu u osób średnio po sześćdziesiątce, więc u młodszych efekt może być inny. Większy zakres ruchu to nie to samo co mniej kontuzji: tego te prace nie sprawdzały.' },
    cueExample: { pl: 'We wtorek i sobotę rano, po wstaniu z łóżka, rozkładam matę' },
    minimalLabel: { pl: 'Trzy pozycje, które lubię' },
    evidence: 'B',
    sources: [
      {
        citation: 'Sivaramakrishnan D. i in. (2019). The effects of yoga compared to active and inactive controls on physical function and health related quality of life in older adults: systematic review and meta-analysis of randomised controlled trials. International Journal of Behavioral Nutrition and Physical Activity 16:33.',
        url: 'https://doi.org/10.1186/s12966-019-0789-2'
      },
      {
        citation: 'Konrad A. i in. (2024). Chronic effects of stretching on range of motion with consideration of potential moderating variables: a systematic review with meta-analysis. Journal of Sport and Health Science 13(2):186–194.',
        url: 'https://doi.org/10.1016/j.jshs.2023.06.002'
      }
    ]
  },
  {
    id: 'planned-activity',
    kind: 'boolean',
    area: 'mind',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Jedna zaplanowana rzecz, która jest dla mnie ważna albo przyjemna' },
    why: {
      pl: 'W metaanalizie badań z randomizacją osoby zachęcane do planowania przyjemnych i ważnych dla siebie rzeczy czuły się potem lepiej niż grupy kontrolne. Dotyczyło to też osób, które zaczynały w dobrej formie.'
    },
    caveat: { pl: 'O osobach w dobrej formie mówią tylko cztery porównania: około 300 uczestników, głównie studentów. Jakość badań była niska lub umiarkowana, a inne ćwiczenia psychologiczne działały podobnie.' },
    cueExample: { pl: 'Wieczorem, przy herbacie, wybieram jedną rzecz na jutro i wpisuję godzinę' },
    minimalLabel: { pl: 'Dziesięć minut czegoś, co lubię' },
    evidence: 'B',
    sources: [
      {
        citation: 'Mazzucchelli T.G., Kane R.T., Rees C.S. (2010). Behavioral activation interventions for well-being: a meta-analysis. Journal of Positive Psychology 5(2):105–121.',
        url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2882847/'
      }
    ]
  },
  {
    id: 'wake-time',
    kind: 'boolean',
    area: 'mind',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Wstaję o stałej porze' },
    why: {
      pl: 'W przeglądzie 59 badań regularne pory snu szły w parze z niższym ciśnieniem, mniejszą masą ciała i zdrowszym sercem. Panel ekspertów National Sleep Foundation uznał stałe pory za ważne dla zdrowia i sprawności w ciągu dnia.'
    },
    caveat: { pl: 'To badania obserwacyjne: pokazują związek, nie przyczynę, a prób z randomizacją brakuje. Po tygodniu krótkich nocy odespanie w weekend może według ekspertów pomóc.' },
    cueExample: { pl: 'Budzik dzwoni o 7:00 także w weekend. Wstaję i od razu odsłaniam okno' },
    minimalLabel: { pl: 'Wstaję najpóźniej godzinę po budziku' },
    evidence: 'C',
    sources: [
      {
        citation: 'Kalkanis A. i in. (2025). Sleep regularity as an important component of sleep hygiene: a systematic review. Sleep Medicine Reviews 84:102203.',
        url: 'https://doi.org/10.1016/j.smrv.2025.102203'
      },
      {
        citation: 'Sletten T.L. i in. (2023). The importance of sleep regularity: a consensus statement of the National Sleep Foundation sleep timing and variability panel. Sleep Health 9(6):801–820.',
        url: 'https://doi.org/10.1016/j.sleh.2023.07.016'
      }
    ]
  },
  {
    id: 'caffeine-cutoff',
    kind: 'boolean',
    area: 'mind',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Ostatnia kawa co najmniej 6 godzin przed snem' },
    why: { pl: 'W metaanalizie 24 badań kofeina skracała sen średnio o 45 minut. W jednym z badań duża dawka przyjęta 6 godzin przed snem zabrała ponad godzinę, choć sami badani oceniali tę stratę jako mniejszą.' },
    caveat: { pl: 'Badanie z 6 godzinami było małe: 12 osób i dawka jak w około czterech kawach naraz. Metaanaliza radzi dla jednej kawy odstęp bliższy 9 godzinom. Wrażliwość na kofeinę bywa różna.' },
    cueExample: { pl: 'Po obiedzie zamiast kawy parzę herbatę owocową' },
    minimalLabel: { pl: 'Po południu najwyżej mała kawa' },
    evidence: 'B',
    sources: [
      {
        citation: 'Gardiner C. i in. (2023). The effect of caffeine on subsequent sleep: a systematic review and meta-analysis. Sleep Medicine Reviews 69:101764.',
        url: 'https://doi.org/10.1016/j.smrv.2023.101764'
      },
      {
        citation: 'Drake C. i in. (2013). Caffeine effects on sleep taken 0, 3, or 6 hours before going to bed. Journal of Clinical Sleep Medicine 9(11):1195–1200.',
        url: 'https://doi.org/10.5664/jcsm.3170'
      }
    ]
  },
  {
    id: 'three-good-things',
    // Writing the entry in the journal is the habit; there is nothing more to tick.
    auto: { type: 'journal', kind: 'three_good_things' },
    kind: 'boolean',
    area: 'mind',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Trzy dobre rzeczy' },
    why: { pl: 'W badaniu z randomizacją zapisywanie wieczorem trzech rzeczy, które się udały, i tego, dlaczego się udały, poprawiało samopoczucie. Metaanaliza 145 prac o ćwiczeniach wdzięczności wskazuje w tę samą stronę.' },
    caveat: { pl: 'Efekt jest mały i bywa różny w różnych krajach. Metaanaliza łączy wiele ćwiczeń wdzięczności, nie tylko to jedno.' },
    cueExample: { pl: 'Po umyciu zębów zapisuję trzy rzeczy w dzienniku' },
    minimalLabel: { pl: 'Jedna dobra rzecz, w myślach' },
    evidence: 'B',
    sources: [
      {
        citation: 'Choi H. i in. (2025). A meta-analysis of the effectiveness of gratitude interventions on well-being across cultures. PNAS 122(28):e2425193122.',
        url: 'https://doi.org/10.1073/pnas.2425193122'
      },
      {
        citation: 'Seligman M.E.P. i in. (2005). Positive psychology progress: empirical validation of interventions. American Psychologist 60(5):410–421.',
        url: 'https://doi.org/10.1037/0003-066X.60.5.410'
      }
    ]
  },
  {
    id: 'protein',
    kind: 'boolean',
    area: 'nutrition',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Białko w każdym głównym posiłku' },
    why: { pl: 'Przy treningu siłowym większe spożycie białka zwiększa przyrost siły i masy mięśniowej. Korzyść rośnie do około 1,6 g na kilogram masy ciała dziennie.' },
    caveat: { pl: 'Powyżej tej ilości metaanaliza nie pokazała dalszej korzyści. Przy chorobach nerek ilość białka ustala lekarz.' },
    cueExample: { pl: 'Układając talerz, zaczynam od źródła białka' },
    minimalLabel: { pl: 'Białko w jednym posiłku' },
    evidence: 'A',
    sources: [
      {
        citation: 'Morton R.W. i in. (2018). A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults. British Journal of Sports Medicine 52(6):376–384.',
        url: 'https://pubmed.ncbi.nlm.nih.gov/28698222/'
      }
    ]
  },
  {
    id: 'vegetables',
    kind: 'quantity',
    area: 'nutrition',
    unit: { pl: 'porcji' },
    target: 5,
    minimalTarget: 2,
    schedule: { type: 'daily' },
    name: { pl: 'Warzywa i owoce' },
    why: { pl: 'W metaanalizie 26 badań obserwacyjnych śmiertelność była najniższa przy około 5 porcjach dziennie, a więcej nie dawało dalszej różnicy. W krótkich próbach z randomizacją sama zachęta do jedzenia warzyw i owoców nieco obniżała ciśnienie.' },
    caveat: { pl: 'Obserwacje pokazują związek, nie przyczynę, a wynik dla ciśnienia opiera się tylko na dwóch próbach. Soków i ziemniaków ten związek nie dotyczył.' },
    cueExample: { pl: 'Do każdego posiłku dokładam jedno warzywo albo owoc' },
    minimalLabel: { pl: 'Dwie porcje w ciągu dnia' },
    evidence: 'B',
    sources: [
      {
        citation: 'Wang D.D. i in. (2021). Fruit and vegetable intake and mortality: results from 2 prospective cohort studies of US men and women and a meta-analysis of 26 cohort studies. Circulation 143(17):1642–1654.',
        url: 'https://doi.org/10.1161/CIRCULATIONAHA.120.048996'
      },
      {
        citation: 'Hartley L. i in. (2013). Increased consumption of fruit and vegetables for the primary prevention of cardiovascular diseases. Cochrane Database of Systematic Reviews 2013(6):CD009874.',
        url: 'https://doi.org/10.1002/14651858.CD009874.pub2'
      }
    ]
  }
]

/** How habits form, for the head of the library: why the app counts consistency and forgives a missed day. */
export const HABIT_FORMATION_SOURCES: readonly Source[] = [
  {
    citation: 'Lally P. i in. (2010). How are habits formed: modelling habit formation in the real world. European Journal of Social Psychology 40(6):998–1009.',
    url: 'https://www.ucl.ac.uk/news/2009/aug/how-long-does-it-take-form-habit'
  },
  {
    citation: 'Silverman J., Barasch A. (2023). On or off track: how (broken) streaks affect consumer decisions. Journal of Consumer Research 49(6):1095–1117.',
    url: 'https://doi.org/10.1093/jcr/ucac029'
  }
]

export const findHabitTemplate = (id: string | null | undefined): HabitTemplate | undefined => HABIT_LIBRARY.find((template) => template.id === id)
