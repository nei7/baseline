/**
 * The sections of the safety plan, in the order they are meant to be used: from what a person can
 * do alone, through other people, to professional help.
 *
 * The structure is the Safety Planning Intervention. Its bibliographic details were checked at
 * the source (Crossref) on the date below; the app describes the format and claims nothing about
 * its effect.
 */
import type { Source } from './habit-library'

export const SAFETY_PLAN_VERIFIED_ON = '2026-12-16'

export const SAFETY_PLAN_SOURCE: Source = {
  citation: 'Stanley B., Brown G.K. (2012). Safety Planning Intervention: a brief intervention to mitigate suicide risk. Cognitive and Behavioral Practice 19(2):256–264.',
  url: 'https://doi.org/10.1016/j.cbpra.2011.01.001'
}

/** The fields of a safety plan that are lists of short lines, in the order of the plan. */
export const SAFETY_PLAN_LINE_SECTIONS = ['warningSigns', 'coping', 'distractions', 'safePlace', 'reasons'] as const
/** The fields that are lists of people with a phone number. */
export const SAFETY_PLAN_CONTACT_SECTIONS = ['supporters', 'professionals'] as const

/** Every section in the order the plan is read in a hard moment. */
export const SAFETY_PLAN_ORDER = ['warningSigns', 'coping', 'distractions', 'supporters', 'professionals', 'safePlace', 'reasons'] as const
export type SafetyPlanSection = (typeof SAFETY_PLAN_ORDER)[number]
