/**
 * The PHQ-9 and the GAD-7: two short questionnaires about the last two weeks, used all over the
 * world to follow the severity of depressive and anxiety symptoms over time.
 *
 * Rules for this file (see CLAUDE.md):
 *  - The Polish wording is the official translation ("Polish for Poland") published by the
 *    authors at phqscreeners.com, copied on the date in VERIFIED_ON. It is never reworded, not
 *    even to match the tone of the rest of the app: a questionnaire with other words is another
 *    questionnaire.
 *  - The severity bands are the cut points of the authors' own instruction manual.
 *  - A score describes how severe symptoms are. It is not a diagnosis, and the app never says
 *    it is one.
 *
 * Permission: "All of the measures [...] are in the public domain. No permission is required to
 * reproduce, translate, display or distribute them" (PHQ and GAD-7 Instructions, phqscreeners.com).
 */
import type { Source } from './habit-library'

export const QUESTIONNAIRES_VERIFIED_ON = '2026-12-16'

export const QUESTIONNAIRE_IDS = ['phq9', 'gad7'] as const
export type QuestionnaireId = (typeof QUESTIONNAIRE_IDS)[number]

/** How often something bothered the person in the last two weeks. The same four answers in both. */
export const FREQUENCY_ANSWERS_PL = ['Wcale nie dokuczały', 'Kilka dni', 'Więcej niż połowę dni', 'Niemal codziennie'] as const

/** none < mild < moderate < moderately_severe < severe. The GAD-7 has no "moderately severe". */
export const SEVERITIES = ['minimal', 'mild', 'moderate', 'moderately_severe', 'severe'] as const
export type Severity = (typeof SEVERITIES)[number]

export interface SeverityBand {
  /** The lowest score of the band. */
  from: number
  severity: Severity
}

export interface Questionnaire {
  id: QuestionnaireId
  /** The name as printed on the form. */
  title: string
  /** The question above the items, verbatim. */
  lead: string
  /** The items, verbatim, in order. Each is answered 0 to 3. */
  items: readonly string[]
  /** The index of the item about thoughts of death or self-harm, when the questionnaire has one. */
  selfHarmItem: number | null
  /** The extra question about everyday life that is not part of the score, with its answers. */
  difficulty: { question: string, answers: readonly string[] } | null
  maxScore: number
  /** Ascending by `from`; the first one starts at 0. */
  bands: readonly SeverityBand[]
  /** From this score on, the authors recommend looking closer with a professional. */
  followUpFrom: number
  /** How often to come back to it. */
  intervalDays: number
  sources: Source[]
}

/** The authors' manual with the scoring and the cut points of both questionnaires. */
export const SCREENERS_MANUAL: Source = {
  citation: 'Spitzer R.L., Williams J.B.W., Kroenke K. i in. Instructions for Patient Health Questionnaire (PHQ) and GAD-7 Measures.',
  url: 'https://www.phqscreeners.com/images/sites/g/files/g10016261/f/201412/instructions.pdf'
}

export const PHQ9: Questionnaire = {
  id: 'phq9',
  title: 'Kwestionariusz zdrowia pacjenta-9 (PHQ-9)',
  lead: 'Jak często w ciągu ostatnich 2 tygodni dokuczały Panu/Pani następujące problemy?',
  items: [
    'Niewielkie zainteresowanie lub odczuwanie przyjemności z wykonywania czynności',
    'Uczucie smutku, przygnębienia lub beznadziejności',
    'Kłopoty z zaśnięciem lub przerywany sen, albo zbyt długi sen',
    'Uczucie zmęczenia lub brak energii',
    'Brak apetytu lub przejadanie się',
    'Poczucie niezadowolenia z siebie — lub uczucie, że jest się do niczego, albo że zawiódł/zawiodła Pan/Pani siebie lub rodzinę',
    'Problemy ze skupieniem się na przykład przy czytaniu gazety lub oglądaniu telewizji',
    'Poruszanie się lub mówienie tak wolno, że inni mogliby to zauważyć? Albo wręcz przeciwnie — niemożność usiedzenia w miejscu lub podenerwowanie powodujące ruchliwość znacznie większą niż zwykle',
    'Myśli, że lepiej byłoby umrzeć, albo chęć zrobienia sobie jakiejś krzywdy'
  ],
  selfHarmItem: 8,
  difficulty: {
    question: 'Jeżeli zaznaczył/-a Pan/Pani którekolwiek z problemów, jak bardzo utrudniły one Panu/Pani wykonywanie pracy, zajmowanie się domem lub relacje z innymi ludźmi?',
    answers: ['W ogóle nie utrudniły', 'Trochę utrudniły', 'Bardzo utrudniły', 'Niezmiernie utrudniły']
  },
  maxScore: 27,
  bands: [
    { from: 0, severity: 'minimal' },
    { from: 5, severity: 'mild' },
    { from: 10, severity: 'moderate' },
    { from: 15, severity: 'moderately_severe' },
    { from: 20, severity: 'severe' }
  ],
  followUpFrom: 10,
  intervalDays: 14,
  sources: [
    {
      citation: 'Kroenke K., Spitzer R.L., Williams J.B.W. (2001). The PHQ-9: validity of a brief depression severity measure. Journal of General Internal Medicine 16(9):606–613.',
      url: 'https://doi.org/10.1046/j.1525-1497.2001.016009606.x'
    },
    SCREENERS_MANUAL
  ]
}

export const GAD7: Questionnaire = {
  id: 'gad7',
  title: 'GAD-7',
  lead: 'Jak często w ciągu ostatnich 2 tygodni dokuczały Panu(i) następujące problemy?',
  items: [
    'Czuł(a) się Pan(i) podenerwowany(a), niespokojny(a), mocno spięty(a)',
    'Nie mógł(a) Pan(i) przestać się martwić albo zapanować nad tym',
    'Za bardzo się Pan(i) martwił(a) różnymi rzeczami',
    'Miał(a) Pan(i) trudności z relaksowaniem się',
    'Był(a) Pan(i) tak niespokojny(a), że nie mógł(a) usiedzieć na miejscu',
    'Łatwo stawał(a) się Pan(i) rozdrażniony(a) lub poirytowany(a)',
    'Obawiał(a) się Pan(i), tak jakby miało się stać coś strasznego'
  ],
  selfHarmItem: null,
  difficulty: null,
  maxScore: 21,
  bands: [
    { from: 0, severity: 'minimal' },
    { from: 5, severity: 'mild' },
    { from: 10, severity: 'moderate' },
    { from: 15, severity: 'severe' }
  ],
  followUpFrom: 10,
  intervalDays: 14,
  sources: [
    {
      citation: 'Spitzer R.L., Kroenke K., Williams J.B.W., Löwe B. (2006). A brief measure for assessing generalized anxiety disorder: the GAD-7. Archives of Internal Medicine 166(10):1092–1097.',
      url: 'https://doi.org/10.1001/archinte.166.10.1092'
    },
    SCREENERS_MANUAL
  ]
}

export const QUESTIONNAIRES: Record<QuestionnaireId, Questionnaire> = { phq9: PHQ9, gad7: GAD7 }
