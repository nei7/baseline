/**
 * Habits a person can start from, each with the reason it is here and the research behind it.
 *
 * Rules for this file (see CLAUDE.md):
 *  - every source was opened and checked on the date in VERIFIED_ON; add a source only after
 *    checking it the same way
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
 * C  small or mixed studies; reasonable to try, not much more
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

export const HABIT_LIBRARY_VERIFIED_ON = '2026-12-16'

const NOETEL_2024: Source = {
  citation: 'Noetel M. i in. (2024). Effect of exercise for depression: systematic review and network meta-analysis of randomised controlled trials. BMJ 384:e075847.',
  url: 'https://doi.org/10.1136/bmj-2023-075847'
}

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
      pl: 'W metaanalizie 33 badań z randomizacją trening oporowy wyraźnie zmniejszał objawy depresji, niezależnie od tego, ile siły przybyło. W nowszym przeglądzie należał do najskuteczniejszych form ruchu.'
    },
    caveat: { pl: 'W badaniach z lepszym zaślepieniem efekt był mniejszy. Ruch może być ważną częścią zdrowienia, ale nie zastępuje leczenia.' },
    cueExample: { pl: 'W poniedziałek, środę i piątek po pracy, od razu jadę na siłownię' },
    minimalLabel: { pl: 'Jedna seria każdego ćwiczenia' },
    evidence: 'A',
    sources: [
      {
        citation: 'Gordon B.R. i in. (2018). Association of efficacy of resistance exercise training with depressive symptoms. JAMA Psychiatry 75(6):566–576.',
        url: 'https://doi.org/10.1001/jamapsychiatry.2018.0572'
      },
      NOETEL_2024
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
    why: { pl: 'Chodzenie i bieganie należały do form ruchu, które w dużym przeglądzie badań z randomizacją najbardziej zmniejszały objawy depresji. Im intensywniejszy wysiłek, tym większy był efekt.' },
    caveat: { pl: 'Pewność tych wyników autorzy ocenili jako niską lub bardzo niską. Dawka nie jest ustalona, więc 20 minut to punkt wyjścia, a nie norma.' },
    cueExample: { pl: 'Po obiedzie wychodzę na spacer dookoła osiedla' },
    minimalLabel: { pl: 'Pięć minut na zewnątrz' },
    evidence: 'A',
    sources: [NOETEL_2024]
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
    why: { pl: 'Joga, obok chodzenia i treningu siłowego, wypadła w przeglądzie badań lepiej niż inne formy ruchu i była dobrze tolerowana.' },
    caveat: { pl: 'Badania dotyczą jogi, nie samego rozciągania. Pewność dowodów autorzy ocenili jako niską lub bardzo niską.' },
    cueExample: { pl: 'We wtorek i sobotę rano, po wstaniu z łóżka, rozkładam matę' },
    minimalLabel: { pl: 'Trzy pozycje, które lubię' },
    evidence: 'B',
    sources: [NOETEL_2024]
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
      pl: 'To rdzeń aktywizacji behawioralnej: planujesz konkretną aktywność i robisz ją niezależnie od nastroju. W metaanalizie 26 badań z randomizacją działała wyraźnie lepiej niż brak terapii, a w dużym badaniu nie gorzej niż terapia poznawczo-behawioralna.'
    },
    caveat: { pl: 'Te badania dotyczą terapii prowadzonej przez przeszkoloną osobę. Samodzielne planowanie aktywności to jej element, a nie cała metoda.' },
    cueExample: { pl: 'Wieczorem, przy herbacie, wybieram jedną rzecz na jutro i wpisuję godzinę' },
    minimalLabel: { pl: 'Dziesięć minut czegoś, co kiedyś sprawiało mi przyjemność' },
    evidence: 'A',
    sources: [
      {
        citation: 'Ekers D. i in. (2014). Behavioural activation for depression; an update of meta-analysis of effectiveness and sub group analysis. PLoS ONE 9(6):e100100.',
        url: 'https://pubmed.ncbi.nlm.nih.gov/24936656/'
      },
      {
        citation: 'Richards D.A. i in. (2016). Badanie COBRA, The Lancet 388:871–880. Omówienie NIHR.',
        url: 'https://evidence.nihr.ac.uk/alert/simpler-cheaper-therapy-behavioural-activation-can-be-as-good-as-cbt-for-treating-depression/'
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
      pl: 'W badaniu z udziałem ponad 3700 osób poprawa snu dzięki terapii bezsenności poprawiała też zdrowie psychiczne. Stała pora wstawania to jeden ze zwykłych elementów takiej terapii.'
    },
    caveat: { pl: 'Badano cały program terapii, a nie samą porę wstawania, i tylko wśród studentów. Jeśli bezsenność trwa tygodniami, warto powiedzieć o niej lekarzowi.' },
    cueExample: { pl: 'Budzik dzwoni o 7:00 także w weekend. Wstaję i od razu odsłaniam okno' },
    minimalLabel: { pl: 'Wstaję najpóźniej godzinę po budziku' },
    evidence: 'B',
    sources: [
      {
        citation: 'Freeman D. i in. (2017). The effects of improving sleep on mental health (OASIS): a randomised controlled trial with mediation analysis. Lancet Psychiatry 4(10):749–758.',
        url: 'https://pubmed.ncbi.nlm.nih.gov/28888927/'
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
    why: { pl: 'W badaniu duża dawka kofeiny wypita nawet 6 godzin przed snem skracała sen o ponad godzinę, choć badani sami tego nie zauważali.' },
    caveat: { pl: 'To małe badanie: 12 osób i dawka odpowiadająca około czterem kawom naraz. Wrażliwość na kofeinę jest bardzo różna.' },
    cueExample: { pl: 'Po obiedzie zamiast kawy parzę herbatę owocową' },
    minimalLabel: { pl: 'Po południu najwyżej mała kawa' },
    evidence: 'C',
    sources: [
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
    why: { pl: 'Zapisywanie wieczorem trzech rzeczy, które się udały, i tego, dlaczego się udały, było w badaniu związane z lepszym nastrojem.' },
    caveat: { pl: 'To jedno badanie prowadzone przez internet, a efekty takich ćwiczeń są zwykle małe. To dodatek, nie metoda leczenia.' },
    cueExample: { pl: 'Po umyciu zębów zapisuję trzy rzeczy w dzienniku' },
    minimalLabel: { pl: 'Jedna dobra rzecz, w myślach' },
    evidence: 'C',
    sources: [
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
    why: { pl: 'W metaanalizie 16 badań z randomizacją poprawa diety zmniejszała objawy depresji. W jednym z nich dieta w stylu śródziemnomorskim pomagała osobom z rozpoznaną depresją jako dodatek do leczenia.' },
    caveat: { pl: 'Efekt był niewielki, a większość badań dotyczyła osób bez rozpoznanej depresji. Badano całą dietę, nie samą liczbę porcji.' },
    cueExample: { pl: 'Do każdego posiłku dokładam jedno warzywo albo owoc' },
    minimalLabel: { pl: 'Dwie porcje w ciągu dnia' },
    evidence: 'B',
    sources: [
      {
        citation: 'Firth J. i in. (2019). The effects of dietary improvement on symptoms of depression and anxiety: a meta-analysis of randomized controlled trials. Psychosomatic Medicine 81(3):265–280.',
        url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6455094/'
      },
      {
        citation: 'Jacka F.N. i in. (2017). A randomised controlled trial of dietary improvement for adults with major depression (the SMILES trial). BMC Medicine 15:23.',
        url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5282719/'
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
