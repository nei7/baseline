/**
 * The ingredient list of a pack as a person reads it: every substance by its printed name, with its
 * share, what it was added for, what it is made of and which note under the list it points to. The
 * words are only put in order, never judged, and none is dropped: what belongs to no substance
 * stands in `rest`.
 *
 * The text is cut where ingredient-text.ts says, as for the health score (ingredient-list.ts). That
 * reading makes names to look up; this one keeps what was printed.
 */
import { E_NUMBER, SALT, VITAMIN_LETTER, additiveOf, kindOf, named, numbered, type Additive } from './ingredient-names'
import { bareSign, clausesOf, cut, glued, isEmpty, swap, takeMarks, tidied, type Print } from './ingredient-print'
import { CLOSE, OPEN, apart, bitsOf, closing, percentOf, type Piece } from './ingredient-text'
import {
  ADJECTIVE, ALLERGEN, ALSO_A_ROLE, ALSO_FREED_OF, AMOUNT, A_CASING, A_FAT, A_MIXTURE, A_SECTION, A_SORT, A_STAPLE, BEGINS_NEXT, CLOSER_ROLE, COLLECTIVE, CONTAINS, FAT, FREED_OF, HAS_ITS_LIST, HAS_ITS_SHARE, IS_UNJOINED,
  FROM_WHERE, IN_WHAT, NO_ADDITIVE, OF_SEVERAL, OF_WHAT, ONLY_CONTAINS, PROPORTIONS, ROLE, SEE, SEVERAL, SHARE, SHORT_NAME, TREATED, UP_TO_NEXT_SHARE, UP_TO_SHARE, WITH, isLatin, isNoun, isOneMore, isSaid, isWhole, sameForm, type Place
} from './ingredient-words'
import { normaliseText } from './text'

export const SUBSTANCE_KINDS = ['additive', 'vitamin', 'mineral', 'amino', 'culture', 'aroma'] as const
export type SubstanceKind = (typeof SUBSTANCE_KINDS)[number]

/** One thing of the list, as a person reads it. */
export interface Substance {
  /** As printed (Polish letters, capitals), without its percentage, marks and remarks: "siarczan żelaza (II)". */
  name: string
  /** As printed. In a compound it may be a share of the whole product or of the compound. */
  percent: number | null
  /** What the list says of it without it being a part: "pasteryzowane", "z mleka", "homogenizowane". */
  remark: string | null
  /** What it was added for, as printed: "stabilizator". null when the list does not say. */
  role: string | null
  /** The number and the name an additive has in the law, whichever of the two the list gives. */
  additive: { number: string, name: string } | null
  /** null for ordinary food, and wherever the words do not tell. */
  kind: SubstanceKind | null
  /** Marks of the notes under the list: ['*', '¹']. */
  marks: string[]
  parts: Substance[]
}

export interface PrintedList {
  items: Substance[]
  /** The notes the marks point to, in their order: { mark: '*', text: 'z rolnictwa ekologicznego' }. */
  notes: { mark: string, text: string }[]
  /** What stands around the list and belongs to no mark, as printed: "Może zawierać orzechy." null: nothing. */
  rest: string | null
}

// ---- one thing ---------------------------------------------------------------------------------

/** What some words come to: the things in them, and what they only say of the thing they stand by. */
interface Read {
  items: Substance[]
  percent: number | null
  remarks: string[]
  marks: string[]
  role: string | null
  additive: Additive | null
  /** What is said of all the things of a list at its end: "palmowy, shea w zmiennych proporcjach". */
  ofAll: string[]
  /** The one of the items whose list goes on after the comma: "kluski (85 %): mąka, …". */
  open: Substance | null
  /** The role that goes on likewise: "stabilizatory: E 450, …". */
  running: string | null
}

const nothing = (): Read => ({ items: [], percent: null, remarks: [], marks: [], role: null, additive: null, ofAll: [], open: null, running: null })

const plainOf = ({ name }: Pick<Substance, 'name'>) => normaliseText(name)

const substance = (name: string, known: Partial<Substance> = {}): Substance => ({ name, percent: null, remark: null, role: null, additive: null, kind: null, marks: [], parts: [], ...known })

/** Says what is known of a thing by its name, its number and what it was added for. */
function know(item: Substance, role: string | null = item.role): Substance {
  const why = role === null ? '' : normaliseText(role)
  item.role = role
  const name = plainOf(item)
  if (/aromat/.test(why)) item.kind = 'aroma'
  else if (why !== '' && !/wzbogacaj|enzym/.test(why)) {
    // "kwasy: cytrynowy, jabłkowy"
    item.additive ??= additiveOf(name) ?? (/^kwas/.test(why) ? named(`kwas ${name}`) : null)
    // Gelatine and starch are food by the law, whatever they were added for.
    item.kind = item.additive || kindOf(name) || !A_STAPLE.test(name) ? 'additive' : null
  } else {
    item.kind ??= item.additive ? 'additive' : kindOf(name)
    if (item.kind === 'additive') item.additive ??= named(name)
  }
  return item
}

const percentWords = (percent: number) => `${percent} %`.replace('.', ',')

/** Adds to a thing what a bracket or some words between commas say of it. */
function add(item: Substance, { percent, remarks, marks, role, additive, ofAll }: Read): void {
  const said = [item.remark, ...(percent !== null && item.percent !== null && item.percent !== percent ? [percentWords(percent)] : []), ...remarks, ...ofAll]
  item.percent ??= percent
  item.remark = [...new Set(said.filter((remark) => remark))].join(', ') || null
  for (const mark of marks) if (!item.marks.includes(mark)) item.marks.push(mark)
  item.additive ??= additive
  know(item, item.role ?? role)
}

function merge(into: Read, from: Read): Read {
  into.items.push(...from.items)
  if (from.percent !== null && into.percent !== null && from.percent !== into.percent) into.remarks.push(percentWords(from.percent))
  into.percent ??= from.percent
  into.remarks.push(...from.remarks)
  into.ofAll.push(...from.ofAll)
  into.marks.push(...from.marks.filter((mark) => !into.marks.includes(mark)))
  into.role ??= from.role
  into.additive ??= from.additive
  into.running = from.running
  return into
}

/** The first share is the share. How fat a milk is, "min. 80 %" and a second one are only said. */
function takeShares(text: Print, found: Read): Print {
  let print = text
  const proportions = PROPORTIONS.exec(print.plain)
  if (proportions) {
    const to = proportions.index + proportions[0].length
    found.ofAll.push(cut(print, proportions.index, to).shown)
    print = glued([cut(print, 0, proportions.index), cut(print, to)])
  }
  for (const what of [FAT, SHARE]) {
    for (let match = what.exec(print.plain); match; match = what.exec(print.plain)) {
      const to = match.index + match[0].length
      const value = what === SHARE ? percentOf(/\d+(?:[.,]\d+)?/.exec(match[0])![0]) : null
      if (value === null || found.percent !== null || match[1] === undefined) found.remarks.push(tidied(cut(print, match.index, to)).shown)
      found.percent ??= value
      const inWhat = value === null ? null : IN_WHAT.exec(print.plain.slice(to))
      if (inWhat) found.remarks.push(tidied(cut(print, to, to + inWhat[0].length)).shown)
      print = glued([cut(print, 0, match.index), cut(print, to + (inWhat?.[0].length ?? 0))])
    }
  }
  return print
}

/** Nested deeper than any label, brackets are shown as they are. */
const DEEPEST = 9

/** Whether what stands in the brackets of `head` is no part of it, but the same thing in other words, or what it is of. */
function isRemark(head: string, items: Substance[], isAmid: boolean): boolean {
  if (items.length === 0 || items.some(({ parts, percent, role }) => parts.length > 0 || percent !== null || role !== null)) return false
  if (items.every((item) => FROM_WHERE.test(plainOf(item)) || isLatin(item.name)) && !/witamin|mineral|kultur|bakteri|barwnik|e \d/.test(head) && !items.some(({ kind }) => kind === 'additive')) return true
  // "Limosilactobacillus reuteri (DSM 17938)"
  if (items.every(({ name }) => /^\p{Lu}{2,5}[ /-]+\d{3,}$/u.test(name))) return true
  if (items.every((item) => OF_WHAT.test(plainOf(item)))) return !COLLECTIVE.test(head)
  const [only] = items
  if (items.length > 1 || !only) return false
  // "E 202 (sorbinian potasu)": the number and its name.
  if (E_NUMBER.exec(head)?.[0].length === head.length && named(plainOf(only))) return true
  const kind = kindOf(head)
  const [first] = head.split(' ')
  // "passata (przecier) z pomidorów", "skrobia (kukurydziana)", "nasiona chia (nasiona szałwii)", "tiamina (witamina B1)"
  return isAmid || sameForm(head, plainOf(only)) || plainOf(only).startsWith(`${first} `) || (SHORT_NAME.test(only.name) && (!COLLECTIVE.test(head) || /['’/]/.test(only.name))) || (kind !== null && kind !== 'culture' && kind !== 'aroma' && !A_SORT.test(head))
}

/** A text changed sign by sign, but not in its brackets: those are read later, by themselves. */
function outside(text: string, changed: string): string {
  let kept = ''
  let depth = 0
  for (let at = 0; at < text.length; at++) {
    if (OPEN.includes(text[at]!)) depth++
    kept += depth > 0 ? text[at]! : changed[at]!
    if (CLOSE.includes(text[at]!)) depth = Math.max(0, depth - 1)
  }
  return kept
}

/** "ser topiony (26 %) [ser, preparat serwatkowy (z mleka)]": one thing with its share, its parts and what is said of it. */
function readThing(text: Print, deep: number, place: Place): Read {
  const things = thingsOf(text)
  if (things.length > 1) {
    const reads = things.map((one) => readThing(one, deep, place))
    const { open } = reads.at(-1)!
    return Object.assign(reads.reduce(merge), { open })
  }

  const within = withinOf(text.plain)
  if (within > 0) {
    // "ryba 38 % w tym makrela 20 %"
    const head = readThing(cut(text, 0, within), deep, place)
    const inside = listOf(cut(text, within + 5), deep + 1, 'inside')
    const last = head.items.at(-1)
    if (!last) return merge(head, inside)
    last.parts.push(...inside.items)
    add(last, { ...inside, role: null, additive: null })
    return { ...head, open: null, running: null }
  }

  const found = nothing()
  const words = tidied(takeMarks(text, found.marks))
  const whole = tidied(swap(takeShares(words, found), /\(\s*\)|\[\s*\]/g))
  if (isEmpty(whole)) return found
  // "min. 20 miliardów (20 x 10⁹) jtk", "zawiera 82 % tłuszczu mlecznego"
  if (place !== 'first' && /^zawiera(?:ja)? \d/.test(words.plain)) return { ...nothing(), marks: found.marks, remarks: [words.shown] }
  // "sól, na górę - warzywa (cebula 5 %, papryka)" has a list of its own.
  const hasList = place !== 'inside' && ((whole.plain.match(/[([{][^)\]}]*/g) ?? []).some((bracket) => /\p{L}/u.test(bracket.slice(0, bracket.lastIndexOf(',') + 1))) || /^(?:w|ze?) [^([{,]*:/.test(whole.plain))
  if (isSaid(whole.plain, place) && !hasList) {
    // "wędzona, parzona 40 %" gives a share, "zawartość ryb 70 %" only tells of one.
    return found.percent === null || /[([{]|^(?:zawart|(?:co )?odpowiad)/.test(whole.plain) ? { ...nothing(), marks: found.marks, remarks: [words.shown] } : { ...found, remarks: [...found.remarks, whole.shown] }
  }

  Object.assign(found, nothing())
  // A dash after anything but a role belongs to the name: "semolina - mąka z pszenicy durum". After a share it opens a list: "sos (50 %) - woda, …".
  const dashed = text.plain.replace(/(%\)? |^\s*(?:witaminy|przyprawy|ziola|warzywa|owoce|skladniki mineralne) )[-–—] (?=(\p{L}.*))/u, (all, before: string, after: string) => (isSaid(after, 'inside') ? all : `${before}: `)).replace(/ [-–—](?= )/g, ' −').replace(/=(?= )/g, '−')
  const print = { shown: text.shown, plain: outside(text.plain, dashed) }
  const names: Print[] = []
  const parts: Substance[] = []
  const others: Substance[] = []
  let goesOn = false
  for (const { is, from, to } of bitsOf(print.plain)) {
    const bit = cut(print, from, to)
    if (is === 'words' && names.length > 0 && found.percent !== null && IN_WHAT.exec(bit.plain)?.[0].length === bit.plain.length) found.remarks.push(tidied(bit).shown)
    else if (is === 'words') names.push(swap(takeShares(takeMarks(bit, found.marks), found), /[)\]}%]/g))
    else if (is === 'bracket' && /^\s*(?:i{1,3}|iv|vi{0,3}|ix)\s*$/.test(bit.plain)) names.push({ shown: `(${bit.shown.trim()})`, plain: `(${bit.plain.trim()})` })
    else {
      const inside = listOf(bit, deep + 1, 'inside')
      const head = tidied(glued(names, '')).plain
      const [only] = inside.items
      const isAmid = is === 'bracket' && /^[^([{:]*\p{L}{2}/u.test(print.plain.slice(to + 1))
      if ((is === 'bracket' || /^skrobia(?: \p{L}+)? modyfikowana$/u.test(head)) && inside.items.length === 1 && only!.parts.length === 0 && only!.role === null && E_NUMBER.exec(plainOf(only!))?.[0].length === only!.name.length && head !== '') {
        // "sorbinian potasu (E 202)", "skrobia modyfikowana: E 1422", but "lecytyny (z soi, E 476)" are two.
        if (inside.remarks.length > 0 && only!.additive && ![null, only!.additive].includes(named(head))) others.push(only!)
        else {
          inside.additive = only!.additive
          inside.remarks.push(...(only!.additive ? [] : [only!.name]))
        }
        inside.items = []
      } else if (is === 'bracket' && isRemark(head, inside.items, isAmid)) {
        inside.remarks.unshift(...inside.items.flatMap(({ name, remark }) => (remark === null ? [name] : [name, remark])))
        for (const { marks } of inside.items) merge(found, { ...nothing(), marks })
        inside.items = []
      }
      parts.push(...inside.items)
      merge(found, { ...inside, items: [] })
      // "boczek: 24 % (mięso, sól), woda" and "jogurt: [mleko, śmietanka], płatki" have their whole list in the brackets.
      const start = /^\s*(?:\d[\d.,]* ?%\s*)?(?=[([{])/.exec(bit.plain)?.[0].length
      goesOn = is === 'list' && inside.items.length > 0 && (start === undefined || closing(bit.plain, start) < bit.plain.trimEnd().length - 1)
    }
  }

  let name = nameOf(tidied(glued(names, '')), found)
  const amount = AMOUNT.exec(name.plain)
  if (amount) {
    found.remarks.push(cut(name, amount.index).shown)
    name = tidied(cut(name, 0, amount.index))
  }
  if (isEmpty(name)) {
    if (parts.length !== 1) return { ...found, items: [...parts, ...others] }
    add(parts[0]!, found)
    return { ...nothing(), items: parts }
  }
  const number = E_NUMBER.exec(name.plain)
  if (number) {
    const additive = numbered(name.plain)
    const words = tidied(glued([cut(name, 0, number.index), cut(name, number.index + number[0].length)]))
    const other = named(words.plain)
    // The number says which one it is. A name that has another number leaves it open.
    if (additive && !(other && other !== additive && !additive.name.startsWith(other.name))) {
      found.additive = additive
      if (!isEmpty(words)) name = words
      // "E 202 (sorbinian potasu)"
      const called = found.remarks.findIndex((remark) => named(normaliseText(remark)) === additive)
      if (isEmpty(words) && called >= 0) name = { shown: found.remarks[called]!, plain: normaliseText(found.remarks.splice(called, 1)[0]!) }
    }
  }

  // "erytrytolu (E 968) substancja słodząca"
  const late = found.additive && ROLE.exec(name.plain)
  if (late && late.index > 0 && late.index + late[0].length === name.plain.length) {
    found.role ??= cut(name, late.index).shown
    name = tidied(cut(name, 0, late.index))
  }

  // "lecytyny (z soi): ekstrakt waniliowy": an additive is made of nothing, so its colon stands for a semicolon. "Lecytyny: soja" only says more of it.
  const additive = found.additive ?? (kindOf(name.plain) === null ? null : named(name.plain))
  if (goesOn && additive) {
    const next = parts.splice(0)
    if (next.every((part) => OF_WHAT.test(plainOf(part)) || named(plainOf(part)) === additive)) found.remarks.push(...next.map((part) => part.name))
    else others.unshift(...next)
    goesOn = false
  }

  const item = substance(name.shown, { parts, kind: number ? 'additive' : null })
  // "witaminy A, D i E", "witaminy niacyna, biotyna"
  const [group] = /^(?:witaminy|skladniki mineralne)(?= \p{L})/u.exec(name.plain) ?? []
  const members = group && parts.length === 0 ? [...name.plain.slice(group.length).matchAll(/ (?!(?:i|oraz) )(.+?)(?= (?:i|oraz) |$)/g)] : []
  if (group && members.length > 0 && members.every(({ 1: member }) => VITAMIN_LETTER.test(member!) || ['vitamin', 'mineral'].includes(kindOf(member!) ?? ''))) {
    item.name = name.shown.slice(0, group.length)
    for (const { index, 1: member } of members) item.parts.push(know(substance(cut(name, group.length + index + 1, group.length + index + 1 + member!.length).shown)))
    goesOn = true
  }
  if (item.parts.length > 0) {
    found.remarks.push(...found.ofAll)
    found.ofAll = []
  }
  const { ofAll } = found
  add(item, { ...found, ofAll: [] })
  for (const part of item.parts) settle(item, part)
  // A trade name says nothing, but what stands in its brackets does: "Metafolin® (L-metylofolian wapnia)".
  if (item.kind === null && /[®™]$/.test(name.shown) && parts.length > 0 && parts.every(({ kind }) => kind === parts[0]!.kind)) item.kind = parts[0]!.kind
  return { ...nothing(), items: [item, ...others], ofAll, open: goesOn ? item : null, running: found.running }
}

/** Where "w tym" stands between a thing and its parts, outside brackets; -1: nowhere. */
function withinOf(plain: string): number {
  for (const { index } of plain.matchAll(/(?<=[\p{L}\d%)\]] )w tym(?= \p{L})/gu)) {
    const before = plain.slice(0, index)
    if (!before.includes(':') && (before.match(/[([{]/g)?.length ?? 0) === (before.match(/[)\]}]/g)?.length ?? 0) && /\p{L}{3}/u.test(before)) return index
  }
  return -1
}

/** The name, without what is said after a dash: "laktoza - z mleka". */
function nameOf(words: Print, found: Read): Print {
  const [first = '', ...more] = words.plain.split(/ − ?/)
  let name = cut(words, 0, first.length)
  let at = first.length
  for (const part of more) {
    const from = words.plain.indexOf(part, at)
    at = from + part.length
    const said = cut(words, from, at)
    if (isEmpty(said)) continue
    if (!isEmpty(name) && (isSaid(tidied(said).plain, 'inside') || OF_WHAT.test(tidied(said).plain) || (/^witamina /.test(tidied(said).plain) && named(tidied(name).plain)))) found.remarks.push(tidied(said).shown)
    else name = isEmpty(name) ? said : glued([name, said], ` ${words.shown[words.plain.lastIndexOf('−', from)]} `)
  }
  return tidied(name)
}

/** In "witaminy (C, B6)" a letter is a vitamin, and in "mieszanka minerałów (wodorowęglan magnezu, …)" the salt of a metal a mineral, whether the law has it or not. */
function settle(group: Substance, part: Substance): void {
  if (part.kind !== null) return
  const of = plainOf(group)
  if (/witamin/.test(of)) part.kind = VITAMIN_LETTER.test(plainOf(part)) ? 'vitamin' : null
  else if (/mineral/.test(of) && SALT.test(plainOf(part))) part.kind = 'mineral'
}

/** "lecytyny (z soi) i E 476", "sól i pieprz", "E 450 E 451", "cukier sól": two things, where each half can stand alone. */
function twoOf(text: Print): [Print, Print] | null {
  // "kompleksy miedziowe chlorofili i chlorofilin" is one name.
  if (named(tidied(swap(text, /\([^()]*\)/g)).plain)) return null
  // Up to the first bracket: "mąka pszenna cukier syrop glukozowy", "Limosilactobacillus reuteri** siarczan cynku", where the commas were left out.
  const end = text.plain.search(/[([{:]/)
  for (const { index } of text.plain.slice(0, end < 0 ? undefined : end).matchAll(/ (?=\p{L})/gu)) {
    const halves: [Print, Print] = [cut(text, 0, index), cut(text, index)]
    const [before, next] = [halves[0].plain, halves[1].plain]
    if (BEGINS_NEXT.test(next) && !/^ (?:gluten|laktoza)/.test(next) && isWhole(tidied(takeShares(takeMarks(halves[0], []), nothing())).plain)) return halves
    if (/\p{L}[*¹²³]+$/u.test(before) && ['vitamin', 'mineral', 'amino'].includes(kindOf(next.trim()) ?? '')) return halves
  }
  let depth = 0
  for (const { index, 0: found } of text.plain.matchAll(/[([{:]|[)\]}]| (?:i|oraz) |(?<=e ?-?\d{3,4}[a-f]?)[ /]+(?=e ?-?\d{3})/g)) {
    if (/[([{:)\]}]/.test(found)) {
      if (found === ':') return null
      depth = Math.max(0, depth + ('([{'.includes(found) ? 1 : -1))
      continue
    }
    if (depth > 0) continue
    const halves: [Print, Print] = [cut(text, 0, index), cut(text, index + found.length)]
    const [one, other] = halves.map((half) => {
      const said = nothing()
      const words = tidied(swap(takeShares(takeMarks(swap(half, /\([^()]*\p{L}[^()]*\)/gu), []), said), /[()]/g)).plain
      const kind = kindOf(words)
      return { words, isKnown: E_NUMBER.test(words) || named(words) !== null || (kind !== null && kind !== 'aroma'), hasShare: said.percent !== null }
    }) as [{ words: string, isKnown: boolean, hasShare: boolean }, { words: string, isKnown: boolean, hasShare: boolean }]
    // "truskawek (2 %) i cytryn": the bracket closes the first.
    if (one.hasShare && (other.hasShare || (/%\s*[)\]]\s*$/.test(halves[0].plain) && /^\p{L}{3}/u.test(other.words) && !isSaid(other.words, 'inside')))) return halves
    // "witaminy i składniki mineralne (C, E, wapń)" is one group.
    if (/^(?:witaminy|\p{L}+ mineralne)$/u.test(one.words) && /^(?:witaminy|\p{L}+ mineralne)(?!\p{L})/u.test(other.words)) return null
    if (one.isKnown && (other.isKnown || (/^witamina /.test(one.words) && VITAMIN_LETTER.test(other.words)))) return halves
    // "witaminy A i D"
    if (VITAMIN_LETTER.test(one.words) && VITAMIN_LETTER.test(other.words)) return halves
    const isWord = ({ words }: { words: string }) => /^\p{L}{3,}$/u.test(words) && words !== 'mono'
    if (isWord(one) && isWord(other) && !one.hasShare && !other.hasShare && !TREATED.test(one.words) && !TREATED.test(other.words) && ADJECTIVE.test(one.words) >= ADJECTIVE.test(other.words)) return halves
  }
  return null
}

/** All that stand there one after another, however many: "E 450 E 451 E 452". */
function thingsOf(text: Print): Print[] {
  const things: Print[] = []
  let rest = text
  for (let two = twoOf(rest); two; two = twoOf(rest)) {
    things.push(two[0])
    rest = two[1]
  }
  return [...things, rest]
}

// ---- a role ------------------------------------------------------------------------------------

/** Where the name of a role stands in some words. */
function roleIn(plain: string): { from: number, to: number } | null {
  const end = plain.search(/[([{:]/)
  const words = end < 0 ? plain : plain.slice(0, end)
  const found = ROLE.exec(words)
  if (found) return { from: found.index, to: found.index + found[0].length }
  // "kwas: kwas cytrynowy", "enzym (laktaza)", "aromat - wanilina"
  const first = words.split(/ ?[-–—] | [-–—] ?|[-–—](?=e ?-?\d)/)[0]!.trimEnd()
  const isRole = ALSO_A_ROLE.test(first.trimStart()) && (first.length < words.trimEnd().length || /^:(?!\s*w tym(?!\p{L}))/u.test(plain.slice(end)) || (end >= 0 && !/aromat/.test(first)))
  return isRole ? { from: first.length - first.trimStart().length, to: first.length } : null
}

/** "stabilizator – kwas mlekowy", "regulatory kwasowości (kwas cytrynowy, cytrynian sodu)": the substances themselves, each with the role. */
function readRole(text: Print, at: { from: number, to: number }, deep: number, place: Place): Read {
  let { to } = at
  const closer = /^[^:([{]*?(?=\s*(?:[:([{]|[-–—] |$))/.exec(text.plain.slice(to))![0]
  if (closer.trim() !== '' && CLOSER_ROLE.test(closer)) to += closer.length
  let rest = cut(text, to)
  // "substancje słodzące < 0,1%: izomalt"
  const share = /^\s*[<>~]?\s*\d[\d.,]* ?%(?=\s*:)/.exec(rest.plain)?.[0] ?? ''
  if (share !== '') rest = cut(rest, share.length)
  const joint = /^\s*(?::|=|[-–—])+\s*|^\s*(?=[([{])/.exec(rest.plain)
  if (joint) rest = cut(rest, joint[0].length)
  else if (!isEmpty(rest)) {
    // "regulator kwasowości kwas cytrynowy" without its colon, but not "stabilizator smaku".
    const words = tidied(swap(takeShares(takeMarks(cut(rest, 0, /[([{:]/.exec(rest.plain)?.index), []), nothing()), /[)\]}]/g))
    if (!E_NUMBER.test(words.plain) && !additiveOf(words.plain) && kindOf(words.plain) !== 'additive' && !twoOf(words) && !roleIn(words.plain)) return readThing(text, deep, place)
  }

  const role = tidied(cut(text, at.from, to))
  const read = nothing()
  if (share !== '') read.remarks.push(share.trim())
  let isRunning = joint !== null || SEVERAL.test(role.plain)
  let isClosed = false
  let isOver = false
  const isBracket = /^[([{]/.test(rest.plain)
  if (isBracket) {
    const end = closing(rest.plain, 0)
    merge(read, listOf(cut(rest, 1, end), deep + 1, 'inside'))
    isClosed = OPEN.indexOf(rest.plain[0]!) === CLOSE.indexOf(rest.plain[end]!)
    rest = cut(rest, end + 1)
    isRunning = !isEmpty(rest)
  }
  if (!isEmpty(rest)) merge(read, listOf(swap(rest, /^\s*[:=–—-]+/g), deep + 1, 'inside'))
  for (const item of read.items) {
    // Outside brackets "emulgator: lecytyny ekstrakt z wanilii" has only lost its comma.
    if (item !== read.items[0] && item.kind !== 'additive' && !/nosnik/.test(role.plain)) isOver ||= (!isBracket && !/aromat/.test(role.plain)) || item.kind === 'aroma' || item.kind === 'culture' || NO_ADDITIVE.test(plainOf(item))
    if (item.role === null && (!isOver || item.additive || additiveOf(plainOf(item)))) know(item, role.shown)
  }
  const { items } = read
  const isFood = (item: Substance) => item.additive === null && NO_ADDITIVE.test(plainOf(item))
  if (isClosed && items.length > 1 && (A_MIXTURE.test(role.plain) ? items.some(isFood) : isFood(items[0]!) && items.some((item) => item.role !== null && item.role !== role.shown))) {
    // "polepszacz (mąka pszenna, emulgator: E 472e)": a mixture of its own, sold by the name of what it does.
    for (const item of items) if (item.role === role.shown) know(Object.assign(item, { role: null, kind: null }))
    read.items = [substance(role.shown, { parts: items })]
    add(read.items[0]!, { ...read, role: null, additive: null })
    return { ...nothing(), items: [...readThing(cut(text, 0, at.from), deep, place).items, ...read.items] }
  }
  if (items.length > 0) add(items.at(-1)!, { ...read, role: null, additive: null })
  read.running = isRunning && items.length > 0 ? role.shown : null

  const before = cut(text, 0, at.from)
  if (isEmpty(tidied(before))) return items.length > 0 ? { ...nothing(), items, running: read.running } : { ...read, role: role.shown }
  const first = readThing(before, deep, place)
  const [head] = first.items
  if (!head) return items.length > 0 ? { ...first, items, running: read.running } : { ...first, role: role.shown }
  const isDash = /[-–—:]\s*$/.test(before.plain)
  // "kwas cytrynowy - regulator kwasowości"
  if (items.length === 0) return isDash || head.additive ? (know(head, role.shown), first) : { ...first, items: [...first.items, know(substance(role.shown, { kind: 'additive' }))] }
  if (!isDash) return { ...first, items: [...first.items, ...items], running: read.running }
  // "osłonka jadalna - substancja żelująca: alginian sodu"
  head.parts.push(...items)
  return { ...first, open: head, running: read.running }
}

// ---- a list ------------------------------------------------------------------------------------

/** A compound whose list goes on after the comma, and how far. */
interface Group {
  of: Substance
  /** 'all': until the next compound; 'sort': as long as the things are of its sort. */
  takes: 'all' | 'sort'
}

/** Whether a thing is still one of the sort the group is of. */
function isAlike({ of }: Group, next: Substance): boolean {
  const head = plainOf(of)
  const name = plainOf(next)
  if (/witamin|mineral/.test(head)) return (/witamin/.test(head) && (next.kind === 'vitamin' || VITAMIN_LETTER.test(name))) || (/mineral/.test(head) && next.kind === 'mineral')
  if (of.kind === 'culture') return next.kind === 'culture'
  // "osłonka jadalna - substancja żelująca: alginian sodu, stabilizatory: celuloza, chlorek wapnia"
  if (A_CASING.test(head)) return of.parts[0]!.role !== null && (next.role !== null || named(name) !== null)
  if (next.role !== null || next.kind !== null) return false
  const first = plainOf(of.parts[0]!)
  if (ADJECTIVE.test(first)) return name.split(' ').every((word) => ADJECTIVE.test(word) || TREATED.test(word)) || A_FAT.test(name)
  // "oleje roślinne: olej kokosowy, olej rzepakowy", "mięso (w tym: mięso z kurczaka, mięso z indyka)"
  const word = /^\p{L}{3,}/u.exec(first)?.[0]
  if (word && head.includes(word.slice(0, 4))) return name.startsWith(word.slice(0, 4))
  // "soki z: cytryn, limonek, przecier bananowy"
  if (/^(?:sok|przecier|koncentrat|ekstrakt|wyciag)/.test(name) && /(?<!\p{L})(?:sok|przecier|koncentrat|ekstrakt|wyciag)/u.test(head)) return false
  return !A_STAPLE.test(name) || A_STAPLE.test(plainOf(of.parts.at(-1)!))
}

/** Whether what a role was named for goes on with this thing: "stabilizatory: E 450, E 451", "emulgator: lecytyny, E 476;". */
function isAlsoFor(role: string, item: Substance, last: Substance | undefined, sign: string): boolean {
  const why = normaliseText(role)
  const name = plainOf(item)
  if (/wzbogacaj/.test(why)) return item.kind === 'vitamin' || item.kind === 'mineral'
  if (/enzym/.test(why)) return /az[ay](?!\p{L})/u.test(name)
  if (/barwnik/.test(why) && /^karmel/.test(name)) return true
  if (!SEVERAL.test(why) && sign !== ';') return E_NUMBER.test(name) || /^\d/.test(name)
  if (item.additive !== null || additiveOf(name) !== null) return true
  // "emulgatory: lecytyny, policyrynooleinian poliglicerolu; aromat": the plural promises a second one, and the semicolon ends them.
  return SEVERAL.test(why) && sign === ';' && last?.role === role && item.kind === null && item.parts.length === 0 && !A_STAPLE.test(name)
}

/** Between the commas, and behind a bracket or a share where one is missing: "malina (0,6 %) jeżyna (0,3 %)", "awokado 2,6 % skrobia", "kwas cytrynowy (regulator kwasowości) witamina C". */
function cutsOf(plain: string): Piece[] {
  const whole = [...plain.matchAll(OF_SEVERAL)].map(({ index, 0: { length } }) => ({ from: index, to: index + length }))
  const pieces = apart(plain).reduce<Piece[]>((kept, piece) => {
    const last = kept.at(-1)
    if (last && whole.some(({ from, to }) => from < last.to && last.to < to)) Object.assign(last, { to: piece.to, sign: piece.sign })
    else kept.push(piece)
    return kept
  }, [])
  // Where the shares stand before the things, one begins the next thing. Behind them it ends the last.
  const isShareFirst = /(?:^|;|(?<!\d),|,(?!\d))\s*\d[\d.,]* ?% ?\p{L}/u.test(plain)
  return pieces.flatMap((piece) => {
    const bits = bitsOf(plain.slice(piece.from, piece.to))
    const brackets = bits.filter(({ is }) => is === 'bracket')
    const cuts: Piece[] = []
    let { from } = piece
    const upTo = isShareFirst ? UP_TO_NEXT_SHARE : UP_TO_SHARE
    for (let one = upTo.exec(plain.slice(from, piece.from + (bits[0]?.to ?? 0)))?.[0]; one; one = upTo.exec(plain.slice(from, piece.from + bits[0]!.to))?.[0]) {
      const after = plain.slice(from + one.length, piece.to)
      if (!isShareFirst && !BEGINS_NEXT.test(after) && !HAS_ITS_SHARE.test(after)) break
      cuts.push({ from, to: from + one.length, sign: ',' })
      from += one.length
    }
    for (const bracket of brackets) {
      const to = piece.from + bracket.to + 1
      const before = plain.slice(from, piece.from + bracket.from - 1)
      const after = plain.slice(to, piece.to)
      const role = roleIn(after)
      const hasList = plain.slice(from + before.length, to).includes(',')
      const isNext =
        // a list with no comma at all
        (pieces.length === 1 && (brackets.length > 2 ? /\p{L}/u.test(after) : brackets.length > 1 && IS_UNJOINED.test(after) && brackets.every((one) => /^[\d., ]*%\s*$/.test(plain.slice(piece.from + one.from, piece.from + one.to))))) ||
        (/^\p{L}/u.test(after) && bracket.to - bracket.from > 3) ||
        // "malina (0,6 %) jeżyna (0,3 %)", "czekolada 79 % (cukier, masło kakaowe) migdały 20 %": no thing has two shares
        ((plain[to - 2] === '%' || (/%\s*$/.test(before) && hasList)) && /^[)\]}]* (?!w tym|ze? |we? |i |oraz |do |bez |na |and |with |com |avec )\p{L}[^:]*%/u.test(after)) ||
        // "ciasto [mąka, woda] nadzienie (30 %) [cukier, kakao]"
        (hasList && HAS_ITS_LIST.test(after)) ||
        // "10 % polewa (cukier, …) 10 % nadzienie (cukier, …)"
        (isShareFirst && /^ ?\d[\d.,]* ?% ?\p{L}{3}/u.test(after)) ||
        // "serwatka w proszku (z mleka) emulgator: lecytyny"
        (role !== null && role.from < 2 && /^ ?(?:[:([{]|[-–]? ?\p{L})/u.test(after.slice(role.to))) ||
        kindOf(after.trim()) !== null ||
        (/^ ?\p{L}{4}/u.test(after) && E_NUMBER.test(after)) ||
        // "przyprawy (z selerem) ekstrakt drożdżowy", but "rafinowany (100 %) olej"
        (BEGINS_NEXT.test(after) && (before.split(/ +/).some(isNoun) || named(before.trim()) !== null))
      if (!isNext) continue
      cuts.push({ from, to, sign: ',' })
      from = to
    }
    return [...cuts, { ...piece, from }]
  })
}

/** The pieces between the commas, where a comma stands in the wrong place without it. */
function piecesOf(text: Print): { piece: Print, sign: string }[] {
  const pieces: { piece: Print, sign: string }[] = []
  for (const { from, to, sign } of cutsOf(text.plain)) {
    const piece = cut(text, from, to)
    const before = pieces.at(-1)
    const words = tidied(piece).plain
    const last = before ? tidied(takeShares(before.piece, nothing())).plain : ''
    // "czekolada, (cukier, miazga kakaowa)"
    const isBracket = /^\s*[([{]/.test(piece.plain) && closing(piece.plain, piece.plain.search(/[([{]/)) >= piece.plain.trimEnd().length - 1
    // "15 % marynowane, krojone filety ze śledzia"
    const runsOn = (TREATED.test(last) && !TREATED.test(words) && TREATED.test(/^\p{L}*/u.exec(words)![0])) || (FREED_OF.test(last) && ALSO_FREED_OF.test(words))
    if (before && (isBracket || runsOn)) Object.assign(before, { piece: glued([before.piece, piece], runsOn ? ',' : ' '), sign })
    // "emulgator. lecytyny"
    else if (before && last !== '' && ROLE.exec(last)?.[0] === last && !roleIn(words) && (E_NUMBER.test(words) || additiveOf(words.replace(/ ?\(.*$/, '')))) Object.assign(before, { piece: glued([before.piece, piece], ': '), sign })
    else pieces.push({ piece, sign })
  }
  return pieces
}

/** What stands between commas, in brackets or after a colon. */
function listOf(text: Print, deep: number, where: 'top' | 'inside'): Read {
  const list = nothing()
  if (deep > DEEPEST || (where === 'inside' && (SEE.test(text.plain) || ONLY_CONTAINS.test(text.plain)))) return { ...list, remarks: [tidied(takeMarks(text, list.marks)).shown] }
  const contains = where === 'inside' ? CONTAINS.exec(text.plain)?.[0].length ?? 0 : 0
  if (contains > 0) {
    if (apart(text.plain.slice(contains)).every(({ from, to }) => /^\s*$/.test(text.plain.slice(contains + from, contains + to)) || ALLERGEN.test(text.plain.slice(contains + from, contains + to).trimStart()))) return { ...list, remarks: [tidied(text).shown] }
    text = cut(text, contains)
  }
  let groups: Group[] = []
  let role: string | null = null
  /** The shares of the compounds that stand side by side so far. */
  let shares = 0
  let isWith = false
  const pieces = piecesOf(text)
  pieces.forEach(({ piece, sign }, i) => {
    const last = groups.at(-1)?.of.parts.at(-1) ?? list.items.at(-1)
    const at = roleIn(piece.plain)
    const isMember = last !== undefined && (where === 'inside' || groups.length > 0) && isOneMore(plainOf(last), tidied(piece).plain)
    const place = isMember ? 'first' : where === 'inside' ? (last ? 'amid' : 'inside') : last ? 'between' : 'first'
    const read = at ? readRole(piece, at, deep, place) : readThing(piece, deep, place)
    // "aromaty (z pszenicą, selerem)", "lecytyny (z rzepaku, słonecznika)"
    isWith = where === 'inside' && !last && (i === 0 ? /^\s*ze? /.test(piece.plain) : isWith) && WITH.test(tidied(piece).shown)
    if (isWith && i > 0 && read.items.length === 1 && read.items[0]!.parts.length === 0) Object.assign(read, nothing(), { remarks: [tidied(piece).shown] })
    // "kwas cytrynowy (regulator kwasowości)": a role alone in brackets is that of their head.
    const isOfHead = where === 'inside' && pieces.length === 1
    if (read.items.length === 0 && read.role !== null && !isOfHead) {
      // Nothing follows the role: then it is all the label says.
      const bare = substance(read.role, { kind: 'additive' })
      add(bare, { ...read, role: null })
      read.items.push(bare)
    }
    // "kiełbasa wieprzowa, wędzona, parzona 40 % (mięso, sól)": what has the share and the parts is still the thing before.
    const [still] = read.items
    if (last && still && !isMember && read.items.length === 1 && still.role === null && (last.percent === null || still.percent === null) && last.parts.length === 0 && (TREATED.test(plainOf(still).replace(/ (?:ze?|w|bez) .*$|,/g, '')) || /^(?:w|ze?) (?!.* - )/.test(plainOf(still)))) {
      add(last, { ...nothing(), percent: still.percent, remarks: [still.name, ...(still.remark ? [still.remark] : [])], marks: still.marks })
      last.parts.push(...still.parts)
      if (read.open) groups.push({ of: last, takes: 'all' })
      read.items = []
    }
    if (read.items.length === 0 && read.percent !== null && pieces.length > 1 && last?.percent !== null && read.remarks.some((remark) => !remark.includes('%'))) {
      // "sok (z aronii 2 %, z jagód 1 %)", "soki: jabłkowy (19 %), z marakui (1 %)": what has a share of its own is a thing.
      const [name = '', ...remarks] = read.remarks
      const item = substance(name)
      add(item, { ...read, remarks })
      read.items.push(item)
    } else if (read.items.length === 0 && last) add(last, { ...read, ofAll: [] })
    else merge(list, { ...read, items: [], ofAll: [], role: isOfHead ? read.role : null, running: null })

    const isWithin = last !== undefined && /^\s*w tym(?!\p{L})/u.test(piece.plain)
    for (const item of read.items) {
      // "E 1414, 1422"
      if (/^\d{3,4}[a-f]?$/.test(item.name) && last?.kind === 'additive') Object.assign(item, { additive: numbered(`e${item.name}`), kind: 'additive' })
      const name = plainOf(item)
      // "witamina A, D, E"
      if (item.kind === null && last?.kind === 'vitamin' && VITAMIN_LETTER.test(name)) item.kind = 'vitamin'
      if (item.role === null && role !== null) {
        if (isAlsoFor(role, item, last, sign)) know(item, role)
        else role = null
      }
      if (isWithin) {
        last.parts.push(item)
        groups.push({ of: last, takes: 'sort' })
        continue
      }
      const isSection = item === read.open && (item.percent !== null || i === 0 || A_SECTION.test(name))
      while (groups.length > 0) {
        const { of, takes } = groups.at(-1)!
        // "szpinak w sosie 26 %: szpinak 70 %, sos 30 %, pieczarki 26 %": what has its 100 % takes no more.
        const sum = of.parts.reduce((all, { percent }) => all + (percent ?? 0), 0)
        const isFull = item.percent !== null && sum > 99 && sum + item.percent > 100.5
        // Two compounds stand side by side, unless their shares say that one is in the other.
        const belongs = !isFull && (takes === 'sort' ? item !== read.open && isAlike(groups.at(-1)!, item) : !isSection || (item.percent === null ? of.percent !== null && /mieszank|mix/.test(name) : of.percent !== null && shares + item.percent > 100.5))
        if (isMember || belongs) break
        groups = groups.slice(0, -1)
      }
      const group = groups.at(-1)?.of
      if (group) settle(group, item)
      ;(group?.parts ?? list.items).push(item)
      if (item !== read.open) continue
      if (isSection) shares += item.percent ?? 0
      // "przeciery (25 %) z: jabłek, bananów, cukier" is of fruit alone, whatever its share.
      if (isSection || A_SORT.test(name) || A_CASING.test(name)) groups.push({ of: item, takes: isSection && !(/mineral|witamin| ze?$/.test(name) || (A_SORT.test(name) && item.percent === null)) ? 'all' : 'sort' })
    }

    if (read.ofAll.length > 0) {
      const of = read.items.at(-1) ?? last
      const group = groups.at(-1)?.of
      if (group && group.parts.length > 1 && group.parts.at(-1) === of) add(group, { ...nothing(), remarks: read.ofAll })
      else if (!of || (where === 'inside' && i === pieces.length - 1 && list.items.length > 1)) list.remarks.push(...read.ofAll)
      else add(of, { ...nothing(), remarks: read.ofAll })
    }
    if (read.items.length > 0) role = read.running ?? (at ? null : role)
    if (sign === ';') {
      // "mix przyprawowy (15 %): sól, wzmacniacze smaku (E 621, E 627); por; barwnik: …": next to a role it ends no mix, only "zioła: majeranek, cząber".
      const next = pieces[i + 1]
      const of = groups.at(-1)?.of
      const isMix = of && (!A_SORT.test(plainOf(of)) || /(?<!\p{L})(?:dodatki|skladniki)(?!\p{L})/u.test(plainOf(of)) || of.parts.some((part) => part.role !== null))
      if (role === null && !(isMix && (at || (next && roleIn(next.piece.plain))))) groups = groups.slice(0, -1)
      role = null
    }
  })
  list.running = role
  return list
}

// ---- the whole ---------------------------------------------------------------------------------

/** The marks as the notes print them: "❤" by a thing and "❤️" by its note are one. */
function signed(items: Substance[], signs: Map<string, string>): void {
  for (const item of items) {
    item.marks = item.marks.map((mark) => signs.get(bareSign(mark)) ?? mark)
    signed(item.parts, signs)
  }
}

/** The longest list we have seen has 2000 signs. What is much longer is none, and reading it would hold up the page. */
const LONGEST = 5000

/** The ingredient list as printed, thing by thing. Whatever the text, it answers. */
export function substancesOf(text: string): PrintedList {
  const list: PrintedList = { items: [], notes: [], rest: null }
  if (text.length > LONGEST) return { ...list, rest: text.trim() || null }
  const rest: string[] = []
  for (const { text: clause, is, sign } of clausesOf(text)) {
    const words = clause.shown.replace(/\s+/g, ' ').trim()
    if (is === 'sentence') rest.push(words.replace(/^[\s/,;–-]+|[\s/,;–-]+$/g, ''))
    else if (is === 'note') list.notes.push({ mark: sign, text: words.replace(/^[\s:=–-]+|[\s/.,;]+$/g, '') })
    else {
      const read = listOf(clause, 0, 'top')
      // What is said before the first thing is said of none.
      if (read.items.length === 0) rest.push(words)
      else {
        list.items.push(...read.items)
        rest.push(...read.remarks, ...(read.percent === null ? [] : [percentWords(read.percent)]))
      }
    }
  }
  signed(list.items, new Map(list.notes.map(({ mark }) => [bareSign(mark), mark])))
  const [only] = list.items
  if (only && list.items.length === 1 && only.percent !== null && only.percent < 10 && /^mleko/.test(plainOf(only))) {
    // "Mleko 3,2 %" on a carton of milk says how fat it is.
    only.remark = [percentWords(only.percent), only.remark].filter((said) => said).join(', ')
    only.percent = null
  }
  if (rest.length > 0) list.rest = rest.join(' ')
  return list
}
