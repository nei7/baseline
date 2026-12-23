/**
 * Habits a person can start from, each with what it consists of in practice, the reason it is here,
 * and the research behind it.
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
 * Library shelves, so habits for movement, nutrition, supplementation, sleep, mental health,
 * learning, skin care, and daily organisation are easy to browse. Each habit still counts towards
 * one of the four XP areas (`area`).
 */
export const HABIT_TOPICS = ['movement', 'nutrition', 'supplements', 'sleep', 'mental', 'cognition', 'skin', 'work'] as const
export type HabitTopic = (typeof HABIT_TOPICS)[number]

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
  topic: HabitTopic
  unit: Localised | null
  target: number | null
  minimalTarget: number | null
  schedule: HabitSchedule
  /** Kept by itself from what is recorded elsewhere in the app, when the template says so. */
  auto?: HabitAuto
  name: Localised
  /** What the habit consists of in practice, in one or two plain sentences. */
  how: Localised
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

export const HABIT_LIBRARY_VERIFIED_ON = '2026-12-23'

export const HABIT_LIBRARY: readonly HabitTemplate[] = [
  // ---- movement (strength & endurance) ---------------------------------------------------------
  {
    id: 'strength-training',
    kind: 'boolean',
    area: 'strength',
    topic: 'movement',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'timesPerWeek', times: 3 },
    // A finished workout keeps it: nobody should tick "I trained" after logging the training.
    auto: { type: 'workout' },
    name: { pl: 'Trening siłowy' },
    how: {
      pl: 'Ćwiczysz z oporem (wolne ciężary, maszyny, gumy albo własne ciało) przez 30–60 minut, angażując główne partie mięśni. Z czasem stopniowo dokładaj powtórzeń albo ciężaru.'
    },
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
    id: 'aerobic-endurance',
    kind: 'duration',
    area: 'strength',
    topic: 'movement',
    unit: { pl: 'min' },
    target: 30,
    minimalTarget: 15,
    schedule: { type: 'timesPerWeek', times: 3 },
    name: { pl: 'Trening wydolnościowy' },
    how: {
      pl: 'Przez 30 minut utrzymujesz ciągły ruch, który wyraźnie przyspiesza tętno i oddech: bieg, rower, pływanie albo ergometr. Tempo może być równe albo przeplatane krótkimi, mocniejszymi odcinkami.'
    },
    why: {
      pl: 'W metaanalizie 28 badań kontrolowanych u 723 zdrowych dorosłych w wieku 18–45 lat zarówno ciągły trening wytrzymałościowy, jak i interwały o wysokiej intensywności wyraźnie podnosiły wydolność tlenową (VO2max). Interwały dawały przeciętnie nieco większy przyrost.'
    },
    caveat: {
      pl: 'Badania dotyczyły głównie osób młodych i w średnim wieku, bez chorób przewlekłych. Mocne interwały mocniej obciążają organizm, więc na start bezpieczniejsze jest równe, umiarkowane tempo.'
    },
    cueExample: { pl: 'We wtorek, czwartek i niedzielę rano idę pobiegać albo na rower' },
    minimalLabel: { pl: 'Piętnaście minut w równym tempie' },
    evidence: 'A',
    sources: [
      {
        citation: 'Milanović Z., Sporiš G., Weston M. (2015). Effectiveness of high-intensity interval training (HIT) and continuous endurance training for VO2max improvements: a systematic review and meta-analysis of controlled trials. Sports Medicine 45(10):1469–1481.',
        url: 'https://doi.org/10.1007/s40279-015-0365-0'
      }
    ]
  },
  {
    id: 'exercise-snacks',
    kind: 'quantity',
    area: 'strength',
    topic: 'movement',
    unit: { pl: 'razy' },
    target: 3,
    minimalTarget: 2,
    schedule: { type: 'timesPerWeek', times: 4 },
    name: { pl: 'Krótkie zrywy ruchu' },
    how: {
      pl: 'Trzy razy w ciągu dnia, z co najmniej godziną przerwy, robisz krótki, energiczny wysiłek trwający od pół minuty do kilku minut: szybkie wejście po schodach, przysiady albo pajacyki.'
    },
    why: {
      pl: 'W metaanalizie 11 badań z randomizacją (414 mało aktywnych dorosłych) krótkie zrywy do 5 minut, wykonywane co najmniej dwa razy dziennie kilka razy w tygodniu, poprawiały wydolność krążeniowo-oddechową. Uczestnicy utrzymywali ten nawyk w ponad 80% sesji.'
    },
    caveat: {
      pl: 'Efekt wykazano u osób wcześniej mało aktywnych, z umiarkowaną pewnością dowodów. Nie zaobserwowano istotnych zmian w sile mięśni, masie tłuszczu, ciśnieniu krwi ani lipidach.'
    },
    cueExample: { pl: 'Przed obiadem i po pracy wchodzę żwawo po schodach na czwarte piętro' },
    minimalLabel: { pl: 'Dwa szybkie wejścia po schodach w ciągu dnia' },
    evidence: 'B',
    sources: [
      {
        citation: 'Rodríguez M.Á. i in. (2026). Effect of exercise snacks on fitness and cardiometabolic health in physically inactive individuals: systematic review and meta-analysis. British Journal of Sports Medicine 60(2):133–141.',
        url: 'https://doi.org/10.1136/bjsports-2025-110027'
      }
    ]
  },
  {
    id: 'walk',
    kind: 'duration',
    area: 'strength',
    topic: 'movement',
    unit: { pl: 'min' },
    target: 20,
    minimalTarget: 5,
    schedule: { type: 'daily' },
    name: { pl: 'Spacer' },
    how: {
      pl: 'Wychodzisz na zewnątrz na 20 minut marszu w swoim naturalnym albo lekko szybszym tempie. Może to być osobny spacer albo piesza część drogi do pracy czy ze sklepu.'
    },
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
    topic: 'movement',
    unit: { pl: 'min' },
    target: 15,
    minimalTarget: 5,
    schedule: { type: 'timesPerWeek', times: 2 },
    name: { pl: 'Joga lub rozciąganie' },
    how: {
      pl: 'Poświęcasz 15 minut na spokojne pozycje jogi albo rozciąganie głównych partii mięśni i stawów, z równym oddechem i bez bólu. Wystarczy mata albo kawałek podłogi.'
    },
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

  // ---- nutrition -------------------------------------------------------------------------------
  {
    id: 'protein',
    kind: 'boolean',
    area: 'nutrition',
    topic: 'nutrition',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Białko w każdym głównym posiłku' },
    how: {
      pl: 'Do śniadania, obiadu i kolacji dodajesz wyraźne źródło białka: jajka, twaróg, jogurt naturalny, rybę, drób, mięso, tofu albo strączki. Prosty punkt odniesienia to porcja wielkości dłoni w każdym głównym posiłku.'
    },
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
    topic: 'nutrition',
    unit: { pl: 'porcji' },
    target: 5,
    minimalTarget: 2,
    schedule: { type: 'daily' },
    name: { pl: 'Warzywa i owoce' },
    how: {
      pl: 'Jesz pięć porcji warzyw i owoców dziennie, z przewagą warzyw. Jedna porcja to około 80 g, czyli średni owoc, miseczka surówki albo garść warzyw świeżych lub mrożonych, bez wliczania soków i ziemniaków.'
    },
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
  },
  {
    id: 'whole-grains',
    kind: 'boolean',
    area: 'nutrition',
    topic: 'nutrition',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Pełne ziarna i błonnik' },
    how: {
      pl: 'Zastępujesz część białego pieczywa, makaronu czy ryżu pełnoziarnistymi odpowiednikami i dodajesz do dnia owies, gruboziarniste kasze albo strączki. Celem jest zbliżenie się do 25–30 g błonnika z naturalnego jedzenia.'
    },
    why: {
      pl: 'W serii metaanaliz ze 185 badań obserwacyjnych i 58 prób klinicznych (4635 dorosłych bez chorób przewlekłych) wyższe spożycie błonnika obniżało masę ciała, ciśnienie skurczowe i cholesterol całkowity. Najniższe ryzyko zgonu wiązało się z 25–29 g błonnika dziennie oraz z jedzeniem pełnych ziaren.'
    },
    caveat: {
      pl: 'Pewność dowodów oceniono jako umiarkowaną dla błonnika i niską do umiarkowanej dla samych pełnych ziaren. Wyniki dotyczą naturalnego błonnika z produktów, nie proszków, a jego ilość warto podnosić stopniowo.'
    },
    cueExample: { pl: 'Na śniadanie wybieram owsiankę albo chleb żytni razowy zamiast jasnej bułki' },
    minimalLabel: { pl: 'Jedna pełnoziarnista zamiana w ciągu dnia' },
    evidence: 'A',
    sources: [
      {
        citation: 'Reynolds A. i in. (2019). Carbohydrate quality and human health: a series of systematic reviews and meta-analyses. The Lancet 393(10170):434–445.',
        url: 'https://doi.org/10.1016/S0140-6736(18)31809-9'
      }
    ]
  },
  {
    id: 'unsalted-nuts',
    kind: 'boolean',
    area: 'nutrition',
    topic: 'nutrition',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Garść niesolonych orzechów' },
    how: {
      pl: 'Jesz dziennie małą garść (około 30 g) niesolonych orzechów drzewnych: włoskich, migdałów, laskowych, nerkowców albo pistacji. Najlepiej zamiast innej przekąski, do owsianki, jogurtu albo sałatki.'
    },
    why: {
      pl: 'W metaanalizie 61 kontrolowanych prób (2582 dorosłych bez rozpoznanej choroby serca) porcja około 28 g orzechów dziennie obniżała cholesterol całkowity, cholesterol LDL, apolipoproteinę B i trójglicerydy.'
    },
    caveat: {
      pl: 'Nie wykazano istotnego wpływu na ciśnienie krwi, cholesterol HDL ani marker stanu zapalnego CRP, a silniejszy spadek cholesterolu pojawiał się od około 60 g dziennie. Orzechy są kaloryczne i u części osób wywołują alergię.'
    },
    cueExample: { pl: 'Do drugiego śniadania w pracy biorę małą garść orzechów włoskich' },
    minimalLabel: { pl: 'Kilka orzechów do jogurtu albo owsianki' },
    evidence: 'A',
    sources: [
      {
        citation: 'Del Gobbo L.C. i in. (2015). Effects of tree nuts on blood lipids, apolipoproteins, and blood pressure: systematic review, meta-analysis, and dose-response of 61 controlled intervention trials. American Journal of Clinical Nutrition 102(6):1347–1356.',
        url: 'https://doi.org/10.3945/ajcn.115.110965'
      }
    ]
  },
  {
    id: 'oily-fish',
    kind: 'boolean',
    area: 'nutrition',
    topic: 'nutrition',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'timesPerWeek', times: 2 },
    name: { pl: 'Tłuste ryby morskie' },
    how: {
      pl: 'Dwa razy w tygodniu jesz porcję (około 100–150 g) tłustej ryby morskiej, na przykład łososia, śledzia, makreli atlantyckiej, sardynek albo pstrąga tęczowego. Lepiej sprawdza się pieczenie, duszenie albo gotowanie na parze niż głębokie smażenie.'
    },
    why: {
      pl: 'W metaanalizie 19 badań kohortowych jedzenie tłustych ryb, w przeciwieństwie do chudych, wiązało się z niższym ryzykiem choroby wieńcowej i zgonu z jej powodu oraz nieco niższą śmiertelnością ogólną.'
    },
    caveat: {
      pl: 'To dane obserwacyjne, nie próby z randomizacją. W dużej analizie z 58 krajów niższe ryzyko przy co najmniej dwóch porcjach tygodniowo było wyraźne u osób z chorobami naczyniowymi, a nie u ogólnie zdrowych.'
    },
    cueExample: { pl: 'W środę i sobotę planuję na obiad albo kolację łososia, śledzia lub makrelę' },
    minimalLabel: { pl: 'Porcja pasty rybnej albo śledzia na kanapce' },
    evidence: 'C',
    sources: [
      {
        citation: 'Giosuè A. i in. (2022). Relations between the consumption of fatty or lean fish and risk of cardiovascular disease and all-cause mortality: a systematic review and meta-analysis. Advances in Nutrition 13(5):1554–1565.',
        url: 'https://doi.org/10.1093/advances/nmac006'
      },
      {
        citation: 'Mohan D. i in. (2021). Associations of fish consumption with risk of cardiovascular disease and mortality among individuals with or without vascular disease from 58 countries. JAMA Internal Medicine 181(5):631–649.',
        url: 'https://doi.org/10.1001/jamainternmed.2021.0036'
      }
    ]
  },
  {
    id: 'fermented-foods',
    kind: 'boolean',
    area: 'nutrition',
    topic: 'nutrition',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Produkty fermentowane' },
    how: {
      pl: 'Codziennie dodajesz do posiłku przynajmniej jedną porcję naturalnie fermentowanego produktu z żywymi kulturami: kefiru, jogurtu naturalnego, maślanki, niepasteryzowanej kiszonej kapusty, ogórków kiszonych albo kimchi.'
    },
    why: {
      pl: 'W 10-tygodniowym badaniu z randomizacją u zdrowych dorosłych dieta bogata w produkty fermentowane zwiększała różnorodność mikrobioty jelitowej i obniżała 19 białek związanych ze stanem zapalnym we krwi.'
    },
    caveat: {
      pl: 'Badanie było małe (po 18 osób w grupie), bez nieleczonej grupy kontrolnej, a jego główny wskaźnik odpowiedzi odpornościowej nie uległ zmianie. Uczestnicy jedli przy tym kilka porcji produktów fermentowanych dziennie.'
    },
    cueExample: { pl: 'Do obiadu dokładam miseczkę kiszonej kapusty albo wypijam szklankę kefiru' },
    minimalLabel: { pl: 'Dwie łyżki kiszonki albo pół szklanki kefiru' },
    evidence: 'C',
    sources: [
      {
        citation: 'Wastyk H.C. i in. (2021). Gut-microbiota-targeted diets modulate human immune status. Cell 184(16):4137–4153.',
        url: 'https://doi.org/10.1016/j.cell.2021.06.019'
      }
    ]
  },
  {
    id: 'hydration',
    kind: 'quantity',
    area: 'nutrition',
    topic: 'nutrition',
    unit: { pl: 'l' },
    target: 2,
    minimalTarget: 1.5,
    schedule: { type: 'daily' },
    name: { pl: 'Regularne picie wody' },
    how: {
      pl: 'Pijesz wodę regularnie przez cały dzień, zanim pojawi się silne pragnienie, celując w około 2 litry (więcej w upał i przy treningu). Pomaga trzymanie karafki albo butelki w zasięgu wzroku.'
    },
    why: {
      pl: 'W metaanalizie 33 badań odwodnienie pogarszało uwagę, funkcje wykonawcze i koordynację, wyraźniej powyżej 2% ubytku masy ciała. Przegląd 6 badań u zdrowych dorosłych pokazał też niewielki wzrost nawilżenia naskórka po zwiększeniu ilości wody.'
    },
    caveat: {
      pl: 'Dowody dla wpływu samej wody na skórę są słabe i dotyczyły głównie osób, które wcześniej piły jej mało. Spadek sprawności umysłowej pojawia się przy wyraźnym odwodnieniu, więc picie ponad zapotrzebowanie nie daje dodatkowych korzyści.'
    },
    cueExample: { pl: 'Rano stawiam na biurku napełnioną butelkę wody i dolewam po każdej przerwie' },
    minimalLabel: { pl: 'Półtora litra wody w ciągu dnia' },
    evidence: 'B',
    sources: [
      {
        citation: 'Wittbrodt M.T., Millard-Stafford M. (2018). Dehydration impairs cognitive performance: a meta-analysis. Medicine & Science in Sports & Exercise 50(11):2360–2368.',
        url: 'https://doi.org/10.1249/MSS.0000000000001682'
      },
      {
        citation: 'Akdeniz M. i in. (2018). Does dietary fluid intake affect skin hydration in healthy humans? A systematic literature review. Skin Research and Technology 24(3):459–465.',
        url: 'https://doi.org/10.1111/srt.12454'
      }
    ]
  },

  // ---- supplements -----------------------------------------------------------------------------
  {
    id: 'creatine',
    kind: 'boolean',
    area: 'strength',
    topic: 'supplements',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Kreatyna (3–5 g dziennie)' },
    how: {
      pl: 'Codziennie przyjmujesz 3–5 g monohydratu kreatyny w proszku lub kapsułkach, o dowolnej porze dnia, z wodą albo z posiłkiem. Liczy się regularność, a nie moment tuż przed treningiem.'
    },
    why: {
      pl: 'W metaanalizie 23 badań z randomizacją u dorosłych poniżej 50. roku życia kreatyna łączona z treningiem siłowym zwiększała siłę maksymalną góry i dołu ciała wyraźniej niż placebo. Osobna metaanaliza 8 badań sprawdzała też jej wpływ na pamięć u zdrowych osób.'
    },
    caveat: {
      pl: 'Większość badań siłowych dotyczyła mężczyzn, więc wynik u kobiet był mniej pewny. Poprawę pamięci wykazano tylko u osób w wieku 66–76 lat, a nie u młodszych, i tę metaanalizę krytykowano za metodykę. Przy chorobach nerek dawkę ustala lekarz.'
    },
    cueExample: { pl: 'Do porannej szklanki wody wsypuję płaską łyżeczkę kreatyny' },
    minimalLabel: { pl: 'Porcja 3 g przy dowolnym posiłku' },
    evidence: 'A',
    sources: [
      {
        citation: 'Wang Z. i in. (2024). Effects of creatine supplementation and resistance training on muscle strength gains in adults <50 years of age: a systematic review and meta-analysis. Nutrients 16(21):3665.',
        url: 'https://doi.org/10.3390/nu16213665'
      },
      {
        citation: 'Prokopidis K. i in. (2023). Effects of creatine supplementation on memory in healthy individuals: a systematic review and meta-analysis of randomized controlled trials. Nutrition Reviews 81(4):416–427.',
        url: 'https://doi.org/10.1093/nutrit/nuac064'
      }
    ]
  },
  {
    id: 'beta-alanine',
    kind: 'boolean',
    area: 'strength',
    topic: 'supplements',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Beta-alanina (3–6 g dziennie)' },
    how: {
      pl: 'Codziennie przyjmujesz 3,2–6,4 g beta-alaniny, podzielone na 2–3 mniejsze porcje do posiłków, żeby ograniczyć krótkie mrowienie skóry. Działa dopiero po kilku tygodniach regularnego brania, kiedy rośnie poziom karnozyny w mięśniach.'
    },
    why: {
      pl: 'W metaanalizie 40 badań z randomizacją (1461 zdrowych osób) codzienna suplementacja beta-alaniną poprawiała wydolność w intensywnych wysiłkach trwających od 30 sekund do 10 minut, szczególnie w próbach wytrzymałości do odmowy.'
    },
    caveat: {
      pl: 'W wysiłkach krótszych niż 30 sekund oraz w długim, równomiernym biegu lub jeździe efekt był mały lub żaden, a w samych wyścigach na czas mniejszy niż w testach do odmowy. Częstym, nieszkodliwym skutkiem ubocznym jest krótkie mrowienie skóry (parestezja), słabsze przy mniejszych porcjach.'
    },
    cueExample: { pl: 'Po śniadaniu i po obiedzie biorę po pół dziennej porcji beta-alaniny' },
    minimalLabel: { pl: 'Jedna mniejsza porcja beta-alaniny w ciągu dnia' },
    evidence: 'A',
    sources: [
      {
        citation: 'Saunders B. i in. (2017). β-alanine supplementation to improve exercise capacity and performance: a systematic review and meta-analysis. British Journal of Sports Medicine 51(8):658–669.',
        url: 'https://doi.org/10.1136/bjsports-2016-096396'
      }
    ]
  },
  {
    id: 'beetroot-nitrate',
    kind: 'boolean',
    area: 'strength',
    topic: 'supplements',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'timesPerWeek', times: 2 },
    name: { pl: 'Azotany przed wysiłkiem (sok z buraka)' },
    how: {
      pl: 'Na 2–3 godziny przed mocniejszym treningiem wydolnościowym wypijasz porcję koncentratu soku z buraka (ok. 300–500 mg azotanów, czyli 5–8 mmol). Unikaj w tym czasie płynu do płukania ust o działaniu bakteriobójczym, bo bakterie w jamie ustnej biorą udział w przemianie azotanów.'
    },
    why: {
      pl: 'W metaanalizie 80 badań z randomizacją i placebo u zdrowych dorosłych azotany z diety (najczęściej sok z buraka) dawały niewielką, ale powtarzalną poprawę wyników wydolnościowych, średnio około 3%.'
    },
    caveat: {
      pl: 'Sam efekt był niewielki, nie zaobserwowano go u bardzo mocno wytrenowanych sportowców wytrzymałościowych (VO2max od 65 ml/kg/min) ani przy małych dawkach lub wypiciu krócej niż 90 minut przed startem. W badaniach uczestniczyło zbyt mało kobiet, by ocenić efekt osobno dla nich.'
    },
    cueExample: { pl: 'W dniu treningu interwałowego wypijam shot z buraka po śniadaniu, dwie godziny przed wyjściem' },
    minimalLabel: { pl: 'Porcja soku z buraka przed jednym mocniejszym treningiem w tygodniu' },
    evidence: 'B',
    sources: [
      {
        citation: 'Senefeld J.W. i in. (2020). Ergogenic effect of nitrate supplementation: a systematic review and meta-analysis. Medicine & Science in Sports & Exercise 52(10):2250–2261.',
        url: 'https://doi.org/10.1249/MSS.0000000000002363'
      }
    ]
  },
  {
    id: 'vitamin-d',
    kind: 'boolean',
    area: 'nutrition',
    topic: 'supplements',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Witamina D (jesień–wiosna)' },
    how: {
      pl: 'Codziennie przyjmujesz porcję cholekalcyferolu (witaminy D3) do posiłku zawierającego tłuszcz. Polskie wytyczne dla zdrowych dorosłych w wieku 19–65 lat podają 1000–2000 j.m. dziennie od października do kwietnia (a cały rok przy małym kontakcie ze słońcem); przed wyższymi dawkami warto zbadać poziom 25(OH)D we krwi.'
    },
    why: {
      pl: 'Na szerokości geograficznej Polski od jesieni do wiosny skóra nie wytwarza witaminy D ze słońca, a dieta rzadko pokrywa zapotrzebowanie. Regularna dawka profilaktyczna pomaga utrzymać prawidłowe stężenie 25(OH)D we krwi.'
    },
    caveat: {
      pl: 'U osób bez niedoboru witamina D nie daje szerokiej ochrony przed infekcjami ani chorobami przewlekłymi. W metaanalizie 40 badań z randomizacją z 2025 roku (61 589 osób) różnica w ryzyku ostrych infekcji dróg oddechowych względem placebo nie była istotna statystycznie.'
    },
    cueExample: { pl: 'Do pierwszego posiłku z tłuszczem biorę kapsułkę witaminy D3' },
    minimalLabel: { pl: 'Kapsułka witaminy D3 przy obiedzie' },
    evidence: 'B',
    sources: [
      {
        citation: 'Płudowski P. i in. (2023). Guidelines for preventing and treating vitamin D deficiency: a 2023 update in Poland. Nutrients 15(3):695.',
        url: 'https://doi.org/10.3390/nu15030695'
      },
      {
        citation: 'Jolliffe D.A. i in. (2025). Vitamin D supplementation to prevent acute respiratory infections: systematic review and meta-analysis of stratified aggregate data. The Lancet Diabetes & Endocrinology 13(4):307–320.',
        url: 'https://doi.org/10.1016/S2213-8587(24)00348-6'
      }
    ]
  },
  {
    id: 'omega-3',
    kind: 'boolean',
    area: 'nutrition',
    topic: 'supplements',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Omega-3 (EPA i DHA)' },
    how: {
      pl: 'Przyjmujesz kapsułki z olejem rybim albo z mikroalg (w diecie roślinnej) do posiłku z tłuszczem, gdy nie jesz tłustych ryb dwa razy w tygodniu. Na etykiecie patrz na łączną ilość EPA i DHA, a nie samą masę oleju w kapsułce.'
    },
    why: {
      pl: 'W metaanalizie 71 badań z randomizacją (4973 dorosłych) EPA i DHA obniżały skurczowe i rozkurczowe ciśnienie krwi (najwyraźniej przy 2–3 g dziennie: średnio o ok. 2,6 / 1,6 mm Hg). W przeglądzie Cochrane (86 badań, 162 796 osób) suplementacja obniżała też trójglicerydy.'
    },
    caveat: {
      pl: 'Ten sam przegląd Cochrane pokazał z wysoką pewnością, że suplementy omega-3 mają znikomy lub żaden wpływ na ogólną śmiertelność, udary i łączną liczbę zdarzeń sercowo-naczyniowych w populacji ogólnej. Przy lekach przeciwkrzepliwych albo wysokich dawkach warto skonsultować suplement z lekarzem.'
    },
    cueExample: { pl: 'Do obiadu popijam kapsułkę z EPA i DHA' },
    minimalLabel: { pl: 'Jedna kapsułka omega-3 do posiłku' },
    evidence: 'B',
    sources: [
      {
        citation: 'Abdelhamid A.S. i in. (2020). Omega-3 fatty acids for the primary and secondary prevention of cardiovascular disease. Cochrane Database of Systematic Reviews 2020(3):CD003177.',
        url: 'https://doi.org/10.1002/14651858.CD003177.pub5'
      },
      {
        citation: 'Zhang X. i in. (2022). Omega-3 polyunsaturated fatty acids intake and blood pressure: a dose-response meta-analysis of randomized controlled trials. Journal of the American Heart Association 11(11):e025071.',
        url: 'https://doi.org/10.1161/JAHA.121.025071'
      }
    ]
  },
  {
    id: 'magnesium',
    kind: 'boolean',
    area: 'nutrition',
    topic: 'supplements',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Magnez' },
    how: {
      pl: 'Przyjmujesz dobrze przyswajalną sól magnezu (np. cytrynian, glicynian lub mleczan) w porcji 200–400 mg jonów magnezu dziennie, do posiłku albo wieczorem. Jeśli w diecie jest już dużo orzechów, pestek, strączków, kakao i pełnych zbóż, suplement bywa zbędny.'
    },
    why: {
      pl: 'W metaanalizie 34 badań z randomizacją (2028 dorosłych) suplementacja magnezem (mediana 368 mg dziennie) nieznacznie obniżała ciśnienie krwi względem placebo (średnio o 2,0 / 1,8 mm Hg). W 3 małych badaniach u starszych dorosłych z bezsennością skracała czas zasypiania średnio o 17 minut.'
    },
    caveat: {
      pl: 'Dowody na sen pochodzą z kilku małych badań niskiej jakości u osób starszych i nie wykazały istotnego wydłużenia samego snu; u młodych zdrowych osób bez niedoboru danych jest bardzo mało. Wyższe dawki mogą powodować luźne stolce, a przy chorobach nerek dawkę ustala lekarz.'
    },
    cueExample: { pl: 'Po kolacji popijam porcję cytrynianu magnezu szklanką wody' },
    minimalLabel: { pl: 'Mniejsza porcja magnezu do kolacji' },
    evidence: 'C',
    sources: [
      {
        citation: 'Zhang X. i in. (2016). Effects of magnesium supplementation on blood pressure: a meta-analysis of randomized double-blind placebo-controlled trials. Hypertension 68(2):324–333.',
        url: 'https://doi.org/10.1161/HYPERTENSIONAHA.116.07664'
      },
      {
        citation: 'Mah J., Pitre T. (2021). Oral magnesium supplementation for insomnia in older adults: a systematic review & meta-analysis. BMC Complementary Medicine and Therapies 21:125.',
        url: 'https://doi.org/10.1186/s12906-021-03297-z'
      }
    ]
  },
  {
    id: 'l-theanine',
    kind: 'boolean',
    area: 'mind',
    topic: 'supplements',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'L-teanina (200 mg)' },
    how: {
      pl: 'Przyjmujesz 200 mg L-teaniny (aminokwasu obecnego w zielonej herbacie) w dni o większym napięciu albo wieczorem. Nie powoduje senności w ciągu dnia, ale najlepiej najpierw sprawdzić na sobie reakcję na pojedynczą dawkę.'
    },
    why: {
      pl: 'W przeglądzie systematycznym 9 badań z randomizacją dawki 200–400 mg L-teaniny dziennie łagodziły subiektywną reakcję na stres w sytuacjach obciążających. W 4-tygodniowym badaniu u 30 zdrowych dorosłych 200 mg przed snem wiązało się z lepszymi wynikami części podskal snu i stresu.'
    },
    caveat: {
      pl: 'Większość badań była krótka (często dotyczyła pojedynczej dawki), obejmowała małe grupy i różne preparaty. W badaniu 4-tygodniowym różnice w testach poznawczych między L-teaniną a placebo w całej grupie nie były istotne statystycznie; brakuje dużych, długich badań.'
    },
    cueExample: { pl: 'W stresujący poranek biorę kapsułkę 200 mg L-teaniny do kawy lub herbaty' },
    minimalLabel: { pl: 'Dawka 200 mg w najbardziej napięte dni' },
    evidence: 'C',
    sources: [
      {
        citation: 'Williams J.L. i in. (2020). The effects of green tea amino acid L-theanine consumption on the ability to manage stress and anxiety levels: a systematic review. Plant Foods for Human Nutrition 75(1):12–23.',
        url: 'https://doi.org/10.1007/s11130-019-00771-5'
      },
      {
        citation: 'Hidese S. i in. (2019). Effects of L-theanine administration on stress-related symptoms and cognitive functions in healthy adults: a randomized controlled trial. Nutrients 11(10):2362.',
        url: 'https://doi.org/10.3390/nu11102362'
      }
    ]
  },
  {
    id: 'collagen-peptides',
    kind: 'boolean',
    area: 'nutrition',
    topic: 'supplements',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Peptydy kolagenowe (skóra)' },
    how: {
      pl: 'Codziennie rozpuszczasz 2,5–10 g hydrolizowanego kolagenu (peptydów kolagenowych) w wodzie, kawie, koktajlu albo jogurcie. W badaniach na skórze stosowano go regularnie przez co najmniej 8–12 tygodni.'
    },
    why: {
      pl: 'W metaanalizie 26 badań z randomizacją (1721 osób) hydrolizowany kolagen poprawiał instrumentalne pomiary nawilżenia i elastyczności skóry względem placebo.'
    },
    caveat: {
      pl: 'W nowszej metaanalizie 23 badań z 2025 roku (1474 osoby), po rozdzieleniu badań według źródła finansowania i jakości, w badaniach bez finansowania producentów oraz w badaniach wysokiej jakości efekt zniknął dla nawilżenia, elastyczności i zmarszczek. Nie zastępuje filtra SPF ani białka z diety.'
    },
    cueExample: { pl: 'Do porannej kawy albo owsianki dosypuję miarkę peptydów kolagenowych' },
    minimalLabel: { pl: 'Mniejsza porcja kolagenu w dowolnym napoju' },
    evidence: 'C',
    sources: [
      {
        citation: 'Pu S.-Y. i in. (2023). Effects of oral collagen for skin anti-aging: a systematic review and meta-analysis. Nutrients 15(9):2080.',
        url: 'https://doi.org/10.3390/nu15092080'
      },
      {
        citation: 'Myung S.-K., Park Y. (2025). Effects of collagen supplements on skin aging: a systematic review and meta-analysis of randomized controlled trials. The American Journal of Medicine 138(9):1264–1277.',
        url: 'https://doi.org/10.1016/j.amjmed.2025.04.034'
      }
    ]
  },

  // ---- sleep -----------------------------------------------------------------------------------
  {
    id: 'sleep-7h',
    kind: 'boolean',
    area: 'mind',
    topic: 'sleep',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    auto: { type: 'sleep', hours: 7 },
    name: { pl: 'Co najmniej 7 godzin snu' },
    how: {
      pl: 'Planujesz wieczór tak, by mieć realnie co najmniej 7 godzin snu, czyli kładziesz się odpowiednio wcześnie przed budzikiem. Gdy zapisujesz sen w check-inie albo nosisz opaskę, nawyk zaliczy się sam.'
    },
    why: {
      pl: 'W metaanalizie 61 badań eksperymentalnych skracanie snu pogarszało podtrzymywaną uwagę, funkcje wykonawcze i pamięć długotrwałą. Wspólny konsensus towarzystw AASM i SRS zaleca zdrowym dorosłym regularnie co najmniej 7 godzin snu na dobę.'
    },
    caveat: {
      pl: 'Zapotrzebowanie na sen różni się między osobami i wiele osób czuje się lepiej po 8 godzinach. Samo leżenie w łóżku bez zasypiania nie zastąpi snu, a przy przewlekłej bezsenności warto skonsultować się z lekarzem.'
    },
    cueExample: { pl: 'O 22:30 odkładam ekran i kładę się spać, żeby przed 6:00 mieć ponad 7 godzin' },
    minimalLabel: { pl: 'Kładę się pół godziny wcześniej niż zwykle' },
    evidence: 'A',
    sources: [
      {
        citation: 'Lowe C.J., Safati A., Hall P.A. (2017). The neurocognitive consequences of sleep restriction: a meta-analytic review. Neuroscience & Biobehavioral Reviews 80:586–604.',
        url: 'https://doi.org/10.1016/j.neubiorev.2017.07.010'
      },
      {
        citation: 'Watson N.F. i in. (2015). Recommended amount of sleep for a healthy adult: a joint consensus statement of the American Academy of Sleep Medicine and Sleep Research Society. Sleep 38(6):843–844.',
        url: 'https://doi.org/10.5665/sleep.4716'
      }
    ]
  },
  {
    id: 'wake-time',
    kind: 'boolean',
    area: 'mind',
    topic: 'sleep',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Wstaję o stałej porze' },
    how: {
      pl: 'Wstajesz każdego dnia mniej więcej o tej samej godzinie (w oknie około 30 minut), także w dni wolne, bez wielokrotnego przekładania budzika.'
    },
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
    id: 'morning-daylight',
    kind: 'duration',
    area: 'mind',
    topic: 'sleep',
    unit: { pl: 'min' },
    target: 15,
    minimalTarget: 5,
    schedule: { type: 'daily' },
    name: { pl: 'Poranne światło dzienne' },
    how: {
      pl: 'W ciągu pierwszej godziny lub dwóch po przebudzeniu spędzasz 15 minut na zewnątrz w świetle dziennym (także przy zachmurzeniu jest ono wielokrotnie jaśniejsze niż w pokoju). Nie patrz prosto w słońce; wystarczy krótki spacer albo kawa na balkonie.'
    },
    why: {
      pl: 'W przeglądzie 45 badań u zdrowych dorosłych jasne światło rano (powyżej 1000 luksów) przesuwało porę snu na wcześniejszą i wiązało się z lepszą subiektywną jego oceną, a jasne światło wieczorem opóźniało zasypianie. Panel ekspertów zaleca w dzień światło dzienne, a na 3 godziny przed snem przyciemnione.'
    },
    caveat: {
      pl: 'Część badań była laboratoryjna albo obserwacyjna, a wpływ porannego światła na liczbę wybudzeń i ciągłość snu był w nich niejednoznaczny. Zimą na naszej szerokości geograficznej przed wyjściem do pracy bywa jeszcze ciemno.'
    },
    cueExample: { pl: 'Po śniadaniu wychodzę na 15 minut na dwór albo wysiadam przystanek wcześniej' },
    minimalLabel: { pl: 'Pięć minut na balkonie albo przed domem' },
    evidence: 'B',
    sources: [
      {
        citation: 'Dautovich N.D. i in. (2019). A systematic review of the amount and timing of light in association with objective and subjective sleep outcomes in community-dwelling adults. Sleep Health 5(1):31–48.',
        url: 'https://doi.org/10.1016/j.sleh.2018.09.006'
      },
      {
        citation: 'Brown T.M. i in. (2022). Recommendations for daytime, evening, and nighttime indoor light exposure to best support physiology, sleep, and wakefulness in healthy adults. PLOS Biology 20(3):e3001571.',
        url: 'https://doi.org/10.1371/journal.pbio.3001571'
      }
    ]
  },
  {
    id: 'caffeine-cutoff',
    kind: 'boolean',
    area: 'mind',
    topic: 'sleep',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Ostatnia kawa co najmniej 6 godzin przed snem' },
    how: {
      pl: 'Ostatnią kawę, napój energetyczny, mocną herbatę (czarną lub zieloną) albo yerba mate wypijasz najpóźniej 6 godzin przed snem. Po tej godzinie sięgasz po wodę, napary ziołowe albo kawę bezkofeinową.'
    },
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

  // ---- mental health ---------------------------------------------------------------------------
  {
    id: 'planned-activity',
    kind: 'boolean',
    area: 'mind',
    topic: 'mental',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Jedna zaplanowana rzecz, która jest dla mnie ważna albo przyjemna' },
    how: {
      pl: 'Z wyprzedzeniem wybierasz jedną konkretną czynność, która daje Ci sens albo przyjemność (hobby, spotkanie, lekturę, wyjście), i wpisujesz dla niej czas w plan dnia, zamiast czekać na wolną chwilę.'
    },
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
    id: 'three-good-things',
    // Writing the entry in the journal is the habit; there is nothing more to tick.
    auto: { type: 'journal', kind: 'three_good_things' },
    kind: 'boolean',
    area: 'mind',
    topic: 'mental',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Trzy dobre rzeczy' },
    how: {
      pl: 'Wieczorem zapisujesz w dzienniku trzy rzeczy, które dziś się udały (także drobne), i krótko dopisujesz, dlaczego się wydarzyły. Taki wpis w dzienniku sam zalicza ten nawyk.'
    },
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
    id: 'mindfulness',
    kind: 'duration',
    area: 'mind',
    topic: 'mental',
    unit: { pl: 'min' },
    target: 10,
    minimalTarget: 3,
    schedule: { type: 'daily' },
    name: { pl: 'Praktyka uważności' },
    how: {
      pl: 'Siadasz wygodnie na 10 minut i kierujesz uwagę na oddech albo odczucia w ciele. Gdy myśli odpływają, po prostu to zauważasz i spokojnie wracasz do oddechu, bez oceniania.'
    },
    why: {
      pl: 'W metaanalizie 136 badań z randomizacją (11 605 dorosłych poza kontekstem klinicznym) programy uważności zmniejszały odczuwany stres, lęk i obniżenie nastroju oraz poprawiały dobrostan w porównaniu z brakiem działania.'
    },
    caveat: {
      pl: 'Pewność dowodów oceniono jako umiarkowaną do bardzo niskiej, a uważność nie przewyższała innych aktywnych praktyk dbania o zdrowie psychiczne. Większość badań dotyczyła kilkutygodniowych kursów grupowych, a nie krótkich sesji samodzielnych.'
    },
    cueExample: { pl: 'Rano po wypiciu wody siadam na krześle w salonie i nastawiam minutnik na 10 minut' },
    minimalLabel: { pl: 'Trzy minuty skupienia na oddechu' },
    evidence: 'B',
    sources: [
      {
        citation: 'Galante J. i in. (2021). Mindfulness-based programmes for mental health promotion in adults in nonclinical settings: a systematic review and meta-analysis of randomised controlled trials. PLOS Medicine 18(1):e1003481.',
        url: 'https://doi.org/10.1371/journal.pmed.1003481'
      }
    ]
  },
  {
    id: 'slow-breathing',
    kind: 'duration',
    area: 'mind',
    topic: 'mental',
    unit: { pl: 'min' },
    target: 5,
    minimalTarget: 2,
    schedule: { type: 'daily' },
    name: { pl: 'Powolne oddychanie' },
    how: {
      pl: 'Przez 5 minut oddychasz powoli z wydłużonym wydechem, na przykład w formie cyklicznych westchnień: wdech nosem, krótki drugi dobierający wdech nosem i długi, spokojny wydech ustami.'
    },
    why: {
      pl: 'W metaanalizie 12 badań z randomizacją (785 dorosłych) świadome ćwiczenia oddechowe obniżały subiektywny stres. W miesięcznym badaniu z randomizacją u 108 zdrowych dorosłych 5 minut cyklicznych westchnień dziennie poprawiało nastrój i zwalniało spoczynkowe tempo oddechu wyraźniej niż medytacja.'
    },
    caveat: {
      pl: 'Większość badań w metaanalizie miała umiarkowane ryzyko błędu i nie sprawdzała trwałości efektu po zakończeniu programu. Badanie o cyklicznych westchnieniach było pojedynczym, małym badaniem zdalnym.'
    },
    cueExample: { pl: 'Po zamknięciu komputera robię 5 minut powolnych oddechów na kanapie' },
    minimalLabel: { pl: 'Pięć spokojnych cykli z długim wydechem' },
    evidence: 'B',
    sources: [
      {
        citation: 'Fincham G.W. i in. (2023). Effect of breathwork on stress and mental health: a meta-analysis of randomised-controlled trials. Scientific Reports 13:432.',
        url: 'https://doi.org/10.1038/s41598-022-27247-y'
      },
      {
        citation: 'Balban M.Y. i in. (2023). Brief structured respiration practices enhance mood and reduce physiological arousal. Cell Reports Medicine 4(1):100895.',
        url: 'https://doi.org/10.1016/j.xcrm.2022.100895'
      }
    ]
  },
  {
    id: 'time-in-nature',
    kind: 'duration',
    area: 'mind',
    topic: 'mental',
    unit: { pl: 'min' },
    target: 30,
    minimalTarget: 10,
    schedule: { type: 'timesPerWeek', times: 3 },
    name: { pl: 'Czas wśród zieleni' },
    how: {
      pl: 'Trzy razy w tygodniu spędzasz co najmniej 30 minut w parku, lesie, nad wodą albo w innym zielonym miejscu, najlepiej bez wpatrywania się w telefon. Liczy się zwykły spacer albo spokojne posiedzenie na ławce.'
    },
    why: {
      pl: 'W metaanalizie 24 badań z randomizacją (1844 zdrowych dorosłych) przebywanie wśród zieleni zmniejszało napięcie, zmęczenie i tętno oraz zwiększało poczucie energii. W badaniu ankietowym 19 806 osób co najmniej 120 minut natury tygodniowo szło w parze z lepszym zdrowiem i dobrostanem.'
    },
    caveat: {
      pl: 'Badania z randomizacją obejmowały głównie młodych dorosłych (19–25 lat) i mocno różniły się między sobą. Próg 120 minut tygodniowo pochodzi z badania przekrojowego, więc nie dowodzi przyczyny ani najlepszej dawki.'
    },
    cueExample: { pl: 'We wtorek, czwartek i niedzielę robię 30 minut pętli po pobliskim parku' },
    minimalLabel: { pl: 'Dziesięć minut spaceru między drzewami' },
    evidence: 'B',
    sources: [
      {
        citation: 'Song S. i in. (2022). Restorative effects from green exposure: a systematic review and meta-analysis of randomized control trials. International Journal of Environmental Research and Public Health 19(21):14506.',
        url: 'https://doi.org/10.3390/ijerph192114506'
      },
      {
        citation: 'White M.P. i in. (2019). Spending at least 120 minutes a week in nature is associated with good health and wellbeing. Scientific Reports 9:7730.',
        url: 'https://doi.org/10.1038/s41598-019-44097-3'
      }
    ]
  },
  {
    id: 'quality-conversation',
    kind: 'boolean',
    area: 'mind',
    topic: 'mental',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Rozmowa z bliską osobą' },
    how: {
      pl: 'Raz dziennie poświęcasz kilka minut na uważny kontakt ze znajomym albo kimś z rodziny: krótką rozmowę na żywo, telefon albo szczerą wymianę wiadomości, z pytaniem co słychać i uważnym wysłuchaniem.'
    },
    why: {
      pl: 'W trzech eksperymentach z randomizacją (łącznie 907 dorosłych) nawet jedna wartościowa rozmowa ze znajomym w ciągu dnia podnosiła wieczorne poczucie dobrostanu w porównaniu z grupą kontrolną.'
    },
    caveat: {
      pl: 'Efekt był umiarkowany (d = 0,26) i mierzony wyłącznie pod koniec tego samego dnia. Eksperymenty nie sprawdzały długotrwałych skutków codziennego utrzymywania tego nawyku przez miesiące.'
    },
    cueExample: { pl: 'Podczas popołudniowego spaceru dzwonię do przyjaciela albo kogoś z rodziny' },
    minimalLabel: { pl: 'Krótka szczera wiadomość do bliskiej osoby' },
    evidence: 'B',
    sources: [
      {
        citation: 'Hall J.A. i in. (2023). Quality conversation can increase daily well-being. Communication Research 52(3):291–315.',
        url: 'https://doi.org/10.1177/00936502221139363'
      }
    ]
  },

  // ---- cognition & learning --------------------------------------------------------------------
  {
    id: 'retrieval-practice',
    kind: 'duration',
    area: 'mind',
    topic: 'cognition',
    unit: { pl: 'min' },
    target: 20,
    minimalTarget: 5,
    schedule: { type: 'timesPerWeek', times: 4 },
    name: { pl: 'Nauka z aktywnym przypominaniem' },
    how: {
      pl: 'Gdy uczysz się języka, pojęć albo nowej dziedziny, zamiast kolejny raz czytać notatki, zamykasz je i odtwarzasz treść z pamięci (fiszki, własne pytania, krótkie streszczenie). Do tego samego materiału wracasz w rosnących odstępach dni.'
    },
    why: {
      pl: 'W metaanalizie doświadczeń kontrolowanych aktywne przypominanie z pamięci dawało trwalsze zapamiętanie niż ponowne czytanie tego samego materiału, szczególnie przy swobodnym przywoływaniu. Osobna metaanaliza 317 eksperymentów pokazała wyraźną przewagę powtórek rozłożonych w czasie nad nauką na raz.'
    },
    caveat: {
      pl: 'Te techniki wyraźnie poprawiają zapamiętywanie materiału, którego się uczysz, ale nie podnoszą ogólnej inteligencji ani wyników w zupełnie niezwiązanych zadaniach.'
    },
    cueExample: { pl: 'Po śniadaniu robię 20 minut powtórek fiszek bez zaglądania do odpowiedzi' },
    minimalLabel: { pl: 'Pięć minut przypominania kilku fiszek z pamięci' },
    evidence: 'A',
    sources: [
      {
        citation: 'Rowland C.A. (2014). The effect of testing versus restudy on retention: a meta-analytic review of the testing effect. Psychological Bulletin 140(6):1432–1463.',
        url: 'https://doi.org/10.1037/a0037559'
      },
      {
        citation: 'Cepeda N.J. i in. (2006). Distributed practice in verbal recall tasks: a review and quantitative synthesis. Psychological Bulletin 132(3):354–380.',
        url: 'https://doi.org/10.1037/0033-2909.132.3.354'
      }
    ]
  },
  {
    id: 'new-skill',
    kind: 'duration',
    area: 'mind',
    topic: 'cognition',
    unit: { pl: 'min' },
    target: 30,
    minimalTarget: 10,
    schedule: { type: 'timesPerWeek', times: 3 },
    name: { pl: 'Nauka nowej, wymagającej umiejętności' },
    how: {
      pl: 'Regularnie ćwiczysz złożoną umiejętność, w której jeszcze nie masz wprawy i która wymaga skupienia oraz opanowania nowych zasad: grę na instrumencie, język obcy, programowanie, fotografię albo rzemiosło.'
    },
    why: {
      pl: 'W trzymiesięcznym badaniu z randomizacją u 221 zdrowych dorosłych intensywna nauka nowych, wymagających umiejętności (fotografii cyfrowej albo szycia patchworków) poprawiała pamięć epizodyczną wyraźniej niż proste zajęcia umysłowe albo same spotkania towarzyskie.'
    },
    caveat: {
      pl: 'Badanie dotyczyło wyłącznie osób w wieku 60–90 lat ćwiczących średnio około 16 godzin tygodniowo. Nie poprawiło szybkości przetwarzania ani zdolności wzrokowo-przestrzennych i nie dowodzi wzrostu ogólnej inteligencji u młodszych dorosłych.'
    },
    cueExample: { pl: 'W poniedziałek, środę i sobotę wieczorem ćwiczę przez 30 minut grę na gitarze' },
    minimalLabel: { pl: 'Dziesięć minut ćwiczenia jednego trudnego fragmentu' },
    evidence: 'C',
    sources: [
      {
        citation: 'Park D.C. i in. (2014). The impact of sustained engagement on cognitive function in older adults: the Synapse Project. Psychological Science 25(1):103–112.',
        url: 'https://doi.org/10.1177/0956797613499592'
      }
    ]
  },

  // ---- skin care -------------------------------------------------------------------------------
  {
    id: 'sunscreen',
    kind: 'boolean',
    area: 'organisation',
    topic: 'skin',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Krem z filtrem SPF' },
    how: {
      pl: 'Rano nakładasz na twarz, szyję i odsłonięte dłonie krem z szerokopasmowym filtrem SPF 30 lub wyższym (na twarz i szyję około pół łyżeczki). W słoneczne dni na zewnątrz powtarzasz aplikację co kilka godzin.'
    },
    why: {
      pl: 'W 4,5-letnim badaniu z randomizacją u 903 zdrowych dorosłych poniżej 55. roku życia codzienne stosowanie kremu z filtrem spowalniało oznaki fotostarzenia skóry o 24% w porównaniu ze stosowaniem okazjonalnym. W 10-letniej obserwacji tej samej próby (1621 osób) odnotowano też mniej inwazyjnych czerniaków.'
    },
    caveat: {
      pl: 'Badanie prowadzono w bardzo słonecznej Australii (użyto filtru SPF 15+), a dla około jednej trzeciej osób zabrakło obu pomiarów skóry. W Polsce zimą indeks UV bywa bardzo niski, więc korzyść zależy od pory roku i czasu na zewnątrz.'
    },
    cueExample: { pl: 'Rano po umyciu twarzy nakładam krem z filtrem, który stoi obok szczoteczki' },
    minimalLabel: { pl: 'Warstwa kremu z filtrem na twarz przed wyjściem' },
    evidence: 'B',
    sources: [
      {
        citation: 'Hughes M.C.B. i in. (2013). Sunscreen and prevention of skin aging: a randomized trial. Annals of Internal Medicine 158(11):781–790.',
        url: 'https://doi.org/10.7326/0003-4819-158-11-201306040-00002'
      },
      {
        citation: 'Green A.C. i in. (2011). Reduced melanoma after regular sunscreen use: randomized trial follow-up. Journal of Clinical Oncology 29(3):257–263.',
        url: 'https://doi.org/10.1200/JCO.2010.28.7078'
      }
    ]
  },
  {
    id: 'skin-moisturizer',
    kind: 'boolean',
    area: 'organisation',
    topic: 'skin',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Nawilżanie skóry po myciu' },
    how: {
      pl: 'Po delikatnym umyciu twarzy albo prysznicu, najlepiej gdy skóra jest jeszcze lekko wilgotna, nakładasz prosty krem nawilżający albo emolient, który ogranicza utratę wody przez naskórek.'
    },
    why: {
      pl: 'W 4-tygodniowym badaniu z randomizacją u 43 zdrowych kobiet regularne stosowanie kremu nawilżającego zwiększało nawilżenie warstwy rogowej naskórka wyraźniej niż samo zwiększenie ilości wypijanej wody.'
    },
    caveat: {
      pl: 'Badanie było krótkie i małe, obejmowało wyłącznie zdrowe kobiety w wieku 20–49 lat nakładające krem trzy razy dziennie. Nie dowodzi spowalniania starzenia skóry ani zapobiegania chorobom dermatologicznym.'
    },
    cueExample: { pl: 'Wieczorem po prysznicu od razu nakładam krem nawilżający na twarz i dłonie' },
    minimalLabel: { pl: 'Krem na twarz tuż po wieczornym myciu' },
    evidence: 'C',
    sources: [
      {
        citation: 'Seol J.E. i in. (2024). Effect of amount of daily water intake and use of moisturizer on skin barrier function in healthy female participants. Annals of Dermatology 36(3):145–150.',
        url: 'https://doi.org/10.5021/ad.23.067'
      }
    ]
  },

  // ---- organisation & work ---------------------------------------------------------------------
  {
    id: 'bedtime-todo',
    kind: 'boolean',
    area: 'organisation',
    topic: 'work',
    unit: null,
    target: null,
    minimalTarget: null,
    schedule: { type: 'daily' },
    name: { pl: 'Lista zadań na jutro wieczorem' },
    how: {
      pl: 'Wieczorem przed snem poświęcasz 5 minut na konkretne spisanie na kartce albo w planie zadań, o których musisz pamiętać jutro i w najbliższych dniach. Im konkretniejsze punkty, tym mniej spraw krąży potem po głowie.'
    },
    why: {
      pl: 'W badaniu z randomizacją i polisomnografią u 57 zdrowych młodych dorosłych 5 minut spisywania konkretnej listy zadań na kolejne dni przed snem skracało czas zasypiania wyraźniej niż pisanie o sprawach już ukończonych.'
    },
    caveat: {
      pl: 'To jedno niewielkie badanie laboratoryjne u osób w wieku 18–30 lat i dotyczyło pojedynczej nocy. Pomysł jest prosty i bezkosztowy, ale brakuje dużych badań wielotygodniowych.'
    },
    cueExample: { pl: 'Po wieczornej herbacie zapisuję na kartce konkretne zadania na jutro' },
    minimalLabel: { pl: 'Zapisuję jedną najważniejszą sprawę na jutro' },
    evidence: 'C',
    sources: [
      {
        citation: 'Scullin M.K. i in. (2018). The effects of bedtime writing on difficulty falling asleep: a polysomnographic study comparing to-do lists and completed activity lists. Journal of Experimental Psychology: General 147(1):139–146.',
        url: 'https://doi.org/10.1037/xge0000374'
      }
    ]
  },
  {
    id: 'micro-breaks',
    kind: 'quantity',
    area: 'organisation',
    topic: 'work',
    unit: { pl: 'razy' },
    target: 3,
    minimalTarget: 1,
    schedule: { type: 'weekdays', days: [1, 2, 3, 4, 5] },
    name: { pl: 'Krótkie przerwy w pracy' },
    how: {
      pl: 'W trakcie dnia pracy robisz trzy krótkie przerwy (do 10 minut) między zadaniami, odchodząc od ekranu: kilka kroków, rozprostowanie pleców, spojrzenie za okno albo szklanka wody bez przeglądania powiadomień.'
    },
    why: {
      pl: 'W metaanalizie 22 prób eksperymentalnych i quasi-eksperymentalnych (2335 dorosłych) krótkie przerwy do 10 minut między zadaniami poprawiały poczucie energii i zmniejszały zmęczenie.'
    },
    caveat: {
      pl: 'Wpływ na samą wydajność w pracy nie był łącznie istotny statystycznie i pojawiał się głównie przy mniej obciążających zadaniach. Przy trudnej pracy umysłowej pełniejsza regeneracja może wymagać przerw dłuższych niż 10 minut.'
    },
    cueExample: { pl: 'Po ukończeniu każdego większego zadania wstaję od biurka na 5 minut' },
    minimalLabel: { pl: 'Jedna pięciominutowa przerwa bez ekranu w połowie dnia' },
    evidence: 'B',
    sources: [
      {
        citation: 'Albulescu P. i in. (2022). "Give me a break!" A systematic review and meta-analysis on the efficacy of micro-breaks for increasing well-being and performance. PLOS ONE 17(8):e0272460.',
        url: 'https://doi.org/10.1371/journal.pone.0272460'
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
