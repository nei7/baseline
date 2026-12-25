/**
 * How things in a shop are called, and which of them are of one kind: a cheese and another cheese, not
 * a cheese and a roll with cheese. The server looks through tens of thousands of products with it, and
 * the app puts what it found next to the offers it knows. Web only for now, like offers.ts: there is no version in Dart yet.
 */
import { nameStems } from './offers'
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

/** What was typed, word by word, in small plain letters. */
export const typedWords = (query: string): string[] => normaliseText(query).split(/\s+/).filter(Boolean)

/**
 * How well a name with all the words answers them, the lower the better: 0 where it begins with the first
 * and each begins a word of it, as "Mleko świeże 2%" does "mleko", 1 where they only begin words, as in "Kakao i mleko", and
 * 2 or 3 where one of them is but a part of a word. The server puts products in this order too.
 * @param text the name, what follows it may be the brand and the chain, in small plain letters.
 */
export function fitOf(text: string, words: readonly string[]): number {
  if (words.length === 0) return 0
  return (words.every((word) => text.startsWith(word) || text.includes(` ${word}`)) ? 0 : 2) + (text.startsWith(words[0]!) ? 0 : 1)
}
