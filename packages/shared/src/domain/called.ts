/**
 * How things in a shop are called, and which of them are of one kind: a cheese and another cheese, not
 * a cheese and a roll with cheese. The server looks through tens of thousands of products with it, and
 * the app puts what it found next to the offers it knows. Web only for now, like offers.ts: there is no version in Dart yet.
 */
import { type OfferUnit, nameStems } from './offers'
import { normaliseText } from './text'

/** What comes after it is what a thing has in it or is meant for, not what it is: a biscuit with butter is no butter. */
const PHRASE = /[,:]|\s(?:z|ze|w|we|o|na|do)\s/u

export interface Called {
  /** All its words, and how much fat or cocoa it says it has. */
  words: ReadonlySet<string>
  /** Those that say what it is, in their order. */
  itself: ReadonlySet<string>
}

/** @param name in plain words: a brand says nothing about what a thing is like. */
export function calledBy(name: string): Called {
  const said = name.split(PHRASE)[0]!
  const stems = nameStems(name)
  const shares = [...name.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map(([, share]) => `${Number(share!.replace(',', '.'))}%`)
  return { words: new Set([...stems, ...shares]), itself: said === name ? stems : nameStems(said) }
}

/** How things are called in all: the fewer of them have a word, the more it says. */
export interface WordCounts {
  /** Of how many things. */
  of: number
  /** How many of them have a word. */
  holders: Readonly<Record<string, number>>
  /** Of how many of a category it is the first: "dairy_eggs masl". */
  firsts: Readonly<Record<string, number>>
}

export const firstIn = (category: string | null, word: string): string => `${category} ${word}`

export function countWords(things: readonly { category: string | null, called: Called }[]): WordCounts {
  const [holders, firsts]: Record<string, number>[] = [{}, {}]
  const count = (counts: Record<string, number>, key: string) => (counts[key] = (counts[key] ?? 0) + 1)
  for (const { category, called } of things) {
    for (const word of called.words) count(holders!, word)
    const [first] = called.itself
    if (first !== undefined) count(firsts!, firstIn(category, first))
  }
  return { of: things.length, holders: holders!, firsts: firsts! }
}

/** The word for what it is: the one that most names of its category begin with, for the first one may be a brand: "masło" of "Łaciate masło ekstra". */
export function kindIn(category: string | null, { itself }: Called, { firsts }: WordCounts): string | null {
  const timesFirst = (word: string) => firsts[firstIn(category, word)] ?? 0
  let kind: string | null = null
  for (const word of itself) if (kind === null || timesFirst(word) > timesFirst(kind)) kind = word
  return kind
}

/** Two things are of a kind when what one is stands in what the other is called. */
export const areOfAKind = (a: { called: Called, kind: string | null }, b: { called: Called, kind: string | null }): boolean =>
  a.kind !== null && b.kind !== null && (b.called.itself.has(a.kind) || a.called.itself.has(b.kind))

/** How much of all their words two names have in common, by weight: from 0 to 1. */
export function inCommon(a: Called, b: Called, { of, holders }: WordCounts): number {
  const weigh = (words: Iterable<string>) => [...words].reduce((sum, word) => sum + Math.log(1 + of / (holders[word] ?? 1)), 0)
  const both = weigh([...a.words].filter((word) => b.words.has(word)))
  return both === 0 ? 0 : both / (weigh(a.words) + weigh(b.words) - both)
}

// ---- what somebody typed ------------------------------------------------------------------------

/** One way of writing for names and for what somebody types: "Lay's" is "lays", "Coca-Cola" "coca cola", "M&M's" "mms", and "1,5 L" is "1.5l". */
export const plainWords = (text: string): string =>
  normaliseText(text)
    .replace(/['’‘]/g, '')
    .replace(/(?<![\p{L}\d])(\p{L})&(?=\p{L})/gu, '$1')
    .replace(/(\d),(?=\d)/g, '$1.')
    .replace(/(?:[^\p{L}\d.%]|\.(?!\d)|(?<!\d)\.)+/gu, ' ')
    .replace(/(\d) ?szt(?:uk\p{L}*)?(?!\p{L})/gu, '$1szt')
    .replace(/(\d) ?x ?(?=\d)/g, '$1x')
    .replace(/(\d) (?=(?:kg|dag|g|ml|cl|l)(?![\p{L}\d])|%)/gu, '$1')
    .trim()

export interface TypedWord {
  word: string
  /** Without its ending, as nameStems has it; null for a number, and for a word that says nothing. */
  stem: string | null
}

export const typedWords = (query: string): TypedWord[] =>
  plainWords(query).split(' ').filter(Boolean).map((word) => ({ word, stem: [...nameStems(word)][0] ?? null }))

/** What a thing is looked for by. */
export interface Findable {
  /** In plain words, each part of it between bars: "| skyr naturalny | piatnica | lidl | 450g 0.45kg |". */
  text: string
  /** The words of its names, without their endings. */
  stems: ReadonlySet<string>
}

interface Named {
  /** The first is what it is called; it may have others. */
  names: readonly string[]
  brand: string | null
  chain: string
  amount: number | null
  unit: OfferUnit | null
  loose: boolean
}

/** How much is in a pack, as people write it: a third of all names do not say it. */
function sizeWords({ amount, unit, loose }: Named): string {
  if (amount === null || unit === null || loose) return ''
  if (unit === 'piece') return `${amount}szt`
  return `${amount}${unit} ${amount / 1000}${unit === 'g' ? 'kg' : 'l'}`
}

export function findable(thing: Named): Findable {
  const { names, brand, chain } = thing
  const parts = [...names, brand ?? '', chain].map(plainWords)
  return { text: `| ${[...parts, sizeWords(thing)].filter(Boolean).join(' | ')} |`, stems: new Set(names.flatMap((name) => [...nameStems(name)])) }
}

const hasStem = ({ stems }: Findable, { stem }: TypedWord): boolean => stem !== null && stems.has(stem)

/** Whether it has all that was typed. A part of a word is enough, and so is another ending: "jajka" are "Jaja" too, and "jogurty" a "Jogurt". */
export const isAnswer = (thing: Findable, words: readonly TypedWord[]): boolean => words.every((typed) => thing.text.includes(typed.word) || hasStem(thing, typed))

/**
 * How well something answers what was typed, the lower the better: 0 where its name says nothing else, as "Banany 1 kg" does not,
 * 2 where all of that are words of it, as in "Banany suszone", 4 where some only begin one, as "ser" does "Serek", and 6 where one
 * stands within a word, as in "deser". One more where the name, or the brand, does not begin with the first of them, as
 * in "Kakao i mleko". The server puts products in this order too (apps/api/src/products/service.ts).
 */
export function fitOf(thing: Findable, words: readonly TypedWord[]): number {
  const [first] = words
  if (first === undefined) return 0
  const { text, stems } = thing
  const isWord = (typed: TypedWord) => text.includes(` ${typed.word} `) || hasStem(thing, typed)
  const begins = (typed: TypedWord) => text.includes(` ${typed.word}`) || hasStem(thing, typed)
  const isFirst = text.includes(`| ${first.word}`) || (first.stem !== null && stems.values().next().value === first.stem)
  const said = new Set(words.flatMap(({ stem }) => stem ?? []))
  const isJustThat = said.size > 0 && [...stems].every((stem) => said.has(stem))
  return (words.every(isWord) ? (isJustThat ? 0 : 2) : words.every(begins) ? 4 : 6) + (isFirst ? 0 : 1)
}
