/** Scoring of the questionnaires in content/questionnaires.ts. Pure functions for the server and the app. */
import type { Questionnaire, Severity } from '../content/questionnaires'
import { type LocalDate, addDays } from '../dates'

export interface QuestionnaireResult {
  score: number
  severity: Severity
  /** The score is at or above the point where the authors recommend looking closer with a professional. */
  followUp: boolean
  /**
   * The item about thoughts of death or self-harm was answered with anything but "not at all".
   * The authors count it whenever it is present, so the app shows where to find help whenever
   * it is, whatever the total score.
   */
  selfHarm: boolean
}

/** Whether the answers fit the questionnaire: one whole number from 0 to 3 for each item. */
export function answersFit(questionnaire: Questionnaire, answers: readonly number[]): boolean {
  return answers.length === questionnaire.items.length && answers.every((answer) => Number.isInteger(answer) && answer >= 0 && answer <= 3)
}

/** The band a score falls into. */
export function severityOf(questionnaire: Questionnaire, score: number): Severity {
  let severity: Severity = 'minimal'
  for (const band of questionnaire.bands) if (score >= band.from) severity = band.severity
  return severity
}

export function scoreAnswers(questionnaire: Questionnaire, answers: readonly number[]): QuestionnaireResult {
  if (!answersFit(questionnaire, answers)) throw new RangeError(`${questionnaire.id} takes ${questionnaire.items.length} answers from 0 to 3`)
  const score = answers.reduce((sum, answer) => sum + answer, 0)
  return {
    score,
    severity: severityOf(questionnaire, score),
    followUp: score >= questionnaire.followUpFrom,
    selfHarm: questionnaire.selfHarmItem !== null && (answers[questionnaire.selfHarmItem] ?? 0) > 0
  }
}

/** The day the questionnaire is worth filling in again; null when it was never filled in (so: now). */
export function nextDue(questionnaire: Questionnaire, lastDate: LocalDate | null): LocalDate | null {
  return lastDate === null ? null : addDays(lastDate, questionnaire.intervalDays)
}

export function isDue(questionnaire: Questionnaire, lastDate: LocalDate | null, today: LocalDate): boolean {
  const due = nextDue(questionnaire, lastDate)
  return due === null || due <= today
}
