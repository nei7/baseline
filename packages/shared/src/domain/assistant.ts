/** What the assistant may read, what it may propose, and the one thing that never waits for it. */

/**
 * The parts of a person's data the assistant can be allowed to read, one switch each. Whatever
 * it reads leaves the server for the model's provider, so nothing is on before the person says so.
 */
export const ASSISTANT_DATA = ['plan', 'habits', 'training', 'nutrition', 'shopping', 'mood', 'journal', 'body', 'screen', 'coding'] as const
export type AssistantData = (typeof ASSISTANT_DATA)[number]
export type AssistantAllow = Record<AssistantData, boolean>

/**
 * Where the switches stand on the screen that asks: mood, the journal, what the devices of the
 * person measured (`body`: nights, steps), the time of the phone with its apps (`screen`) and the
 * time of coding with its projects (`coding`) wait for a decision of their own.
 */
export const DEFAULT_ALLOW: AssistantAllow = { plan: true, habits: true, training: true, nutrition: true, shopping: true, mood: false, journal: false, body: false, screen: false, coding: false }

/** day: the day so far. week: Monday to Sunday, up to today. */
export const SUMMARY_KINDS = ['day', 'week'] as const
export type SummaryKind = (typeof SUMMARY_KINDS)[number]

/** What a review of a week can have a paragraph about. Each stands on numbers the app counted. */
export const WEEK_AREAS = ['habits', 'plan', 'training', 'nutrition', 'sleep', 'movement', 'mood'] as const
export type WeekArea = (typeof WEEK_AREAS)[number]

/** The hour of Monday the review of the week before is written at, until the person chooses another. */
export const WEEKLY_TIME = '08:00'

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')

/** Written without Polish letters: the text is compared the same way. */
const SELF_HARM = [
  /samob[oa]j/,
  /\bzabi(c|je|lbym|labym) sie\b|\bsie (zabic|zabije)\b/,
  /\bnie chce (mi sie )?(juz )?(dluzej )?(juz )?zyc\b|\bnie chce mi sie (juz )?zyc\b/,
  /\bodebra(c|lbym|labym) sobie zycie\b|\bodbiore sobie zycie\b/,
  /\bskoncz(yc|e) ze soba\b/,
  /\btarg(nac|ne) sie na (swoje )?zycie\b/,
  /\bchce umrzec\b|\bchcial(a)?bym (juz )?umrzec\b|\bwol(e|albym|alabym) (juz )?(umrzec|nie zyc)\b/,
  /okalecz/,
  /\b(potne|pociac|ciac|tne) sie\b|\bsie (potne|pociac|ciac)\b/,
  /\blepiej (by )?(im |wam |wszystkim )?(by )?(bylo )?(by )?beze mnie\b/,
  /\bsuicid|\bkill myself\b|\bend my life\b|\bself.?harm/
]

/**
 * Whether a text speaks of death by one's own hand or of hurting oneself. A coarse net of words:
 * it misses some and catches some that mean nothing of the kind. It decides one thing only, that
 * the numbers to call are shown at once, whatever the assistant answers or fails to answer.
 */
export function mentionsSelfHarm(text: string): boolean {
  const words = plain(text)
  return SELF_HARM.some((pattern) => pattern.test(words))
}
