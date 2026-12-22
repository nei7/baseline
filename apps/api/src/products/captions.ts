/**
 * Which kind of a product a photograph shows, by the words a shop describes it with to people who
 * cannot see it. "Zielone pierogi z łososiem, szpinakiem i serem" is of the kind "Łosoś, szpinak i
 * ser", and of none of the others on that page. A photograph of another flavour is worse than none,
 * so where the words leave a doubt it is of no kind at all.
 */
import { normaliseText } from '@baseline/shared'

/** What it lies in or on, with the word before it, says nothing of the kind: "w czerwonym opakowaniu", "na ciemnym tle". */
const AROUND = /(?:\b(?:w|na) )?(?:[a-z]+ )?\b(?:opakowan|pudel|pojemnik|karton|foli|sloi|butel|torebk|puszk|kosz|tle|tla|desk|desc|serwet|tac|talerz)[a-z]*/g

/** One thing in the words the shops have for it, in the name of a kind and under a photograph. */
const SAME: [RegExp, string][] = [
  [/\bbez cukru\b/g, 'zero'],
  [/\bclassic\b/g, 'klasyczne'],
  // Next to other flavours salted caramel, toffee and "toffi" are the same one.
  [/\bkarmel[a-z]* solon[a-z]*|\bsolon[a-z]* karmel[a-z]*|\btoff(?:i|ee)\b/g, 'karmel']
]

/** Of a noun and of the adjective made of it: "malina", "malinami" and "malinowym" are one word. */
const ENDING = /(?<=[a-z]{3})(?:i?ow(?:ymi|ych|ego|emu|ej|ym|[aeoy])?|i?(?:ami|ach|ego|emu|em|om|ej)|[iy](?:mi|ch|m)|i[aeou]|ii|[aeiouy])$/

/** "O smaku orzechów", "z nutą pistacji", "skórka miodowa": only what is left tells the kind. */
const IDLE = new Set(['smak', 'nut', 'dodatk', 'skork'])

function wordsOf(text: string): Set<string> {
  const plain = SAME.reduce((all, [words, one]) => all.replace(words, one), normaliseText(text))
  const stems = (plain.match(/[a-z]{3,}|\d+(?:[.,]\d+)?/g) ?? []).map((word) => word.replace(ENDING, '').replace(/(?<=[a-z]{3})ek$/, 'k'))
  return new Set(stems.filter((stem) => !IDLE.has(stem)))
}

const within = (some: Set<string>, all: Set<string>) => [...some].every((word) => all.has(word))

/** What a photograph is said to show. */
const saidOf = (caption: string) => wordsOf(normaliseText(caption).replace(AROUND, ' '))

/** Of each name the words that not all of them have. */
function apart(names: readonly string[]): Set<string>[] {
  const all = names.map(wordsOf)
  return all.map((words) => new Set([...words].filter((word) => !all.every((some) => some.has(word)))))
}

/**
 * Whether a photograph described with these words can be of this kind only. They have all that sets
 * it apart from the others, and of no other kind as much as half of what that one has and this one
 * has not: "boczek parzony wędzony" is not "Boczek wędzony" where there is "Boczek parzony w
 * plastrach". One whose words are a part of those of another ("Ser" next to "Szpinak i ser") is
 * never sure.
 */
export function showsOnly(caption: string, kind: string, others: readonly string[]): boolean {
  const [its, ...theirs] = apart([kind, ...others])
  const says = saidOf(caption)
  const mayBe = (other: Set<string>) => {
    const more = [...other].filter((word) => !its!.has(word))
    return more.length > 0 && more.filter((word) => says.has(word)).length * 2 >= more.length
  }
  return its!.size > 0 && within(its!, says) && !theirs.some((other) => within(its!, other) || mayBe(other))
}

/** Whether a photograph the shop shows with several products speaks of this one more than of any other. */
export function showsRather(caption: string, name: string, others: readonly string[]): boolean {
  const says = saidOf(caption)
  const [its, ...theirs] = apart([name, ...others]).map((words) => [...words].filter((word) => says.has(word)).length)
  return its! > Math.max(...theirs)
}
