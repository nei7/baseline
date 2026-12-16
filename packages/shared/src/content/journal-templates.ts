/**
 * The kinds of journal entries and the questions each one asks. An entry is free text, answers to
 * these questions, or both.
 *
 * The descriptions say what an exercise is and where it comes from. They promise nothing: what
 * research found about "three good things" is in the habit library, with its source and its
 * caveats, and nothing here claims more than that.
 */
import type { Localised } from './habit-library'

export const JOURNAL_KINDS = ['free', 'morning', 'evening', 'three_good_things', 'thought_record', 'weekly_review', 'woop'] as const
export type JournalKind = (typeof JOURNAL_KINDS)[number]

export interface JournalPrompt {
  /** The key the answer is stored under. Never reused for another question. */
  key: string
  label: Localised
  /** Shown under the field, when the question needs a word of explanation. */
  help?: Localised
}

export interface JournalTemplate {
  kind: JournalKind
  name: Localised
  /** One or two sentences on what this is. */
  lead: Localised
  prompts: JournalPrompt[]
}

export const JOURNAL_TEMPLATES: readonly JournalTemplate[] = [
  {
    kind: 'free',
    name: { pl: 'Wpis swobodny' },
    lead: { pl: 'Pusta kartka. Pisz, co chcesz i ile chcesz.' },
    prompts: []
  },
  {
    kind: 'morning',
    name: { pl: 'Poranna intencja' },
    lead: { pl: 'Dwie minuty rano: co dziś jest ważne i od czego zacząć.' },
    prompts: [
      { key: 'intention', label: { pl: 'Co dziś jest najważniejsze?' } },
      { key: 'first_step', label: { pl: 'Jaki będzie pierwszy, mały krok?' } },
      { key: 'kindness', label: { pl: 'Co dobrego mogę dziś zrobić dla siebie?' } }
    ]
  },
  {
    kind: 'evening',
    name: { pl: 'Wieczorna refleksja' },
    lead: { pl: 'Krótkie zamknięcie dnia, bez ocen.' },
    prompts: [
      { key: 'went_well', label: { pl: 'Co dziś poszło dobrze?' } },
      { key: 'hard', label: { pl: 'Co było trudne?' } },
      { key: 'tomorrow', label: { pl: 'Co chcę zabrać na jutro?' } }
    ]
  },
  {
    kind: 'three_good_things',
    name: { pl: 'Trzy dobre rzeczy' },
    lead: { pl: 'Trzy rzeczy, które dziś się udały albo były dobre, i przy każdej: dlaczego się wydarzyła. Mogą być małe.' },
    prompts: [
      { key: 'first', label: { pl: 'Pierwsza dobra rzecz i dlaczego się wydarzyła' } },
      { key: 'second', label: { pl: 'Druga' } },
      { key: 'third', label: { pl: 'Trzecia' } }
    ]
  },
  {
    kind: 'thought_record',
    name: { pl: 'Zapis myśli' },
    lead: { pl: 'Ćwiczenie z terapii poznawczo-behawioralnej: trudną myśl ogląda się z kilku stron. W terapii robi się je z terapeutą, tutaj masz sam formularz.' },
    prompts: [
      { key: 'situation', label: { pl: 'Sytuacja' }, help: { pl: 'Co się stało, gdzie, z kim?' } },
      { key: 'thought', label: { pl: 'Myśl, która się pojawiła' } },
      { key: 'emotion', label: { pl: 'Emocja i jej siła' }, help: { pl: 'Na przykład: smutek 80 na 100.' } },
      { key: 'evidence_for', label: { pl: 'Co przemawia za tą myślą?' } },
      { key: 'evidence_against', label: { pl: 'Co przemawia przeciw niej?' } },
      { key: 'balanced', label: { pl: 'Myśl bardziej wyważona' } },
      { key: 'after', label: { pl: 'Emocja teraz' } }
    ]
  },
  {
    kind: 'weekly_review',
    name: { pl: 'Przegląd tygodnia' },
    lead: { pl: 'Raz w tygodniu: spojrzenie wstecz i jedno, dwa postanowienia na kolejny.' },
    prompts: [
      { key: 'wins', label: { pl: 'Co się udało w tym tygodniu?' } },
      { key: 'lessons', label: { pl: 'Czego się dowiaduję o sobie?' } },
      { key: 'focus', label: { pl: 'Na czym chcę się skupić w przyszłym tygodniu?' } },
      { key: 'let_go', label: { pl: 'Co mogę odpuścić?' } }
    ]
  },
  {
    kind: 'woop',
    name: { pl: 'Życzenie, rezultat, przeszkoda, plan' },
    lead: { pl: 'Cztery kroki od życzenia do planu: czego chcę, co to da, co we mnie stanie na drodze i co wtedy zrobię.' },
    prompts: [
      { key: 'wish', label: { pl: 'Życzenie' }, help: { pl: 'Coś wymagającego, ale możliwego w najbliższych tygodniach.' } },
      { key: 'outcome', label: { pl: 'Najlepszy rezultat' }, help: { pl: 'Co najlepszego się stanie, gdy to się spełni?' } },
      { key: 'obstacle', label: { pl: 'Przeszkoda' }, help: { pl: 'Co we mnie samym może to utrudnić?' } },
      { key: 'plan', label: { pl: 'Plan' }, help: { pl: 'Jeśli pojawi się ta przeszkoda, to co zrobię?' } }
    ]
  }
]

export const findJournalTemplate = (kind: string): JournalTemplate | undefined => JOURNAL_TEMPLATES.find((template) => template.kind === kind)
