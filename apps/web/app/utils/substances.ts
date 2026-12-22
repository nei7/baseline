import { type Substance, type SubstanceKind, normaliseText } from '@baseline/shared'

/** Kinds that come by the dozen and take a word each: they stand side by side under their own heading. */
const GROUPED = ['vitamin', 'mineral', 'amino'] as const
export type GroupedKind = (typeof GROUPED)[number]

const isGrouped = (kind: SubstanceKind | null): kind is GroupedKind => GROUPED.some(known => known === kind)

/** Added to enrich the food, which the heading says as well. Added for anything else, it stays with its role. */
const isToEnrich = (role: string | null) => role === null || /wzbogac/i.test(role)

/** A name that says only that a mix follows: "witaminy", "mieszanka składników mineralnych". */
const A_MIX = /^(mieszank\S+ )?(witamin(y|owa)?|skladnik\S* mineraln\S+|mineral(y|ow)|mineralna|aminokwas(y|ow))( (i|oraz) (witamin\S*|skladnik\S* mineraln\S+|mineral(y|ow)|aminokwas(y|ow)))*$/

/** One of the vitamins, minerals or amino acids, with what the list says of it in brackets: "L-metylofolian wapnia". */
export interface Added {
  item: Substance
  form: string | null
}

export interface AddedGroup {
  kind: GroupedKind
  items: Added[]
}

/** So many of a kind get a heading. Fewer stay where the label has them, for the order says how much there is of each. */
const MANY = 3

const isBare = ({ parts, percent, remark, marks }: Substance) => parts.length === 0 && percent === null && remark === null && marks.length === 0

/** What a thing comes to under the headings; null where that would lose some of what the list says of it. */
function addedOf(item: Substance): Added[] | null {
  const { name, role, percent, remark, marks, kind, parts } = item
  if (percent !== null || !isToEnrich(role)) return null
  if (A_MIX.test(normaliseText(name))) {
    const each = parts.map(addedOf)
    return parts.length > 0 && remark === null && marks.length === 0 && each.every(added => added !== null) ? each.flat() : null
  }
  if (!isGrouped(kind) || !parts.every(part => part.kind === kind && isBare(part))) return null
  return [{ item, form: [remark ?? [], parts.map(part => part.name)].flat().join(', ') || null }]
}

/** A list as the page has it: the things one under another, and the vitamins, minerals and amino acids by their kind. */
export function laidOut(items: readonly Substance[]): { rows: Substance[], groups: AddedGroup[] } {
  const all = items.map((item) => {
    const added = addedOf(item)
    return { item, added, isMix: added !== null && added[0]?.item !== item }
  })
  const kinds = GROUPED.filter((kind) => {
    const having = all.filter(({ added }) => added?.some(({ item }) => item.kind === kind))
    return having.length >= MANY || having.some(({ isMix }) => isMix)
  })
  const isInGroup = ({ item, added, isMix }: (typeof all)[number]) => added !== null && (isMix || kinds.some(kind => kind === item.kind))
  const grouped = all.filter(isInGroup).flatMap(({ added }) => added ?? [])
  return {
    rows: all.filter(one => !isInGroup(one)).map(({ item }) => item),
    groups: kinds.map(kind => ({ kind, items: grouped.filter(({ item }) => item.kind === kind) }))
  }
}

/** How many lines of the page a thing takes, with all that is in it. */
export function linesOf({ parts }: Substance): number {
  const { rows, groups } = laidOut(parts)
  return 1 + rows.reduce((sum, part) => sum + linesOf(part), 0) + 2 * groups.length
}

/** The label names what several things are for; next to one of them the word is about that one. */
const OF_ONE: readonly [RegExp, string][] = [
  [/^(\S+ator)y(?=\s|$)/, '$1'],
  [/^(\S+acz)e(?=\s|$)/, '$1'],
  [/^(\S+(?:ik|ant))[iy](?=\s|$)/, '$1'],
  [/^(kwas|enzym)y(?=\s|$)/, '$1'],
  [/^(naturaln)e (aromat)y(?=\s|$)/, '$1y $2'],
  [/^(aromat)y(?=\s|$)/, '$1'],
  [/^s[oó]le (\S+c)e(?=\s|$)/, 'sól $1a'],
  [/^substanc[ji]e (\S+c)e(?=\s|$)/, 'substancja $1a'],
  [/^środki do(?=\s|$)/, 'środek do'],
  [/^środki (\S+c)e(?=\s|$)/, 'środek $1y']
]

/** "Regulatory kwasowości" next to citric acid: "regulator kwasowości". */
export function roleOfOne(role: string): string {
  const words = role.toLocaleLowerCase('pl-PL')
  const found = OF_ONE.find(([several]) => several.test(words))
  return found ? words.replace(...found) : words
}
