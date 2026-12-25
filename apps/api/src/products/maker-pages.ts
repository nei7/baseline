/**
 * What the page of a product on the site of its maker says: its name, its size and barcode, what it
 * is made of, and what 100 g of it has. Every site is written in its own way, so the words are looked
 * for rather than the places: what stands under "Składniki", and the numbers next to the energy. A
 * list is what people with allergies go by, so whatever is in doubt is left out: a text that is cut
 * or praises the product, a recipe, and a page with the lists or the values of several flavours.
 */
import { type OfferUnit, normaliseText } from '@baseline/shared'
import { barcodesOf, packed } from '../leaflets/sources'
import { isWholeList } from '../nutrition/printed-list'
import type { ShopValues } from './facts'
import { type Element, attributeOf, blocksOf, isMark, linesOf, textIn, treeOf, within } from './html'
import { valuesIn } from './labels'
import { brandNamed, linkedData } from './linked-data'

/** What a page says of its product. */
export interface MakerFacts {
  name: string
  /** As the page calls it. */
  brand: string | null
  amount: number | null
  unit: OfferUnit | null
  /** A page may name those of several sizes. */
  barcodes: string[]
  ingredients: string | null
  per100: ShopValues | null
}

/** Where to look on the pages of one maker, when the words alone do not lead there: the first group of each is a piece of the page. */
export interface Hint {
  name?: RegExp
  ingredients?: RegExp
  values?: RegExp
  /** Where it says how much is in a pack. */
  size?: RegExp
  /** The only place its barcode stands: others on the page are of other products. */
  barcode?: RegExp
  /** What a person reads there is only in what the scripts of the page carry, in pieces (Next.js). */
  carried?: true
  /** Its tables are of 100 g, and do not say so. */
  per100?: true
  /** Where a product begins, of the several on a page. The first group is its name. */
  each?: RegExp
}

// ---- the list ---------------------------------------------------------------------------------

/** "Główne składniki" are not all of them. */
const LIST = /^(?:lista |wszystkie |pełny )?(?:sk[lł]adniki|składników|sk[lł]ad)(?: produktu| wyrobu)?(?: i (?:alergeny|opis produktu|wartoś.{0,40}))? ?[^\p{L}\p{N}]*$/iu
/** The same with the list after it. */
const LIST_AFTER = /(?:^|(?<=[.!?;)] ?))(?:lista )?(?:składniki|skład)(?: produktu| wyrobu)? ?: ?(?=\S)/giu
/** The headings that stand next to it, and what comes after a list. */
const NEXT = /^(?:średni|wartoś|tabela|informacj|warunki|sposób|przygot|przechow|najlepiej|należy|opis|kraj|producent|wyprodukow|masa (?:netto|opak)|gramatur|waga|opakow|pojemn|ean|kod|termin|energi|zastosow|dostępn|zobacz|przepis|podobn|sprawdź|pobierz|kup|dodaj|udostępn|alergen|opini|inne|o produkcie|cechy|porcj|liczba|dowiedz|więcej|zawartość netto|trwałość|certyfikat|dane|ilustracj|spróbuj|\*?referenc|(?:w |na )?100 ?(?:g|ml)(?: produktu)? ?:?$)/iu
const VALUES_WORDS = /warto[śs][ćc]i? (?:od[żz]yw|energ)/iu
const MAY_HAVE = /^\*|^(?:produkt |wyrób )?(?:może|mogą|zawiera|alergeny)/iu

const isNext = (line: string) => NEXT.test(line) || VALUES_WORDS.test(line) || LIST.test(bare(line))
/** "+ SKŁAD" */
const bare = (line: string) => line.replace(/^[^\p{L}\p{N}]+/u, '')
/** "- sól", "• sól"; and where each thing has a line, "sól i" has a sign for more about it. */
const unmarked = (line: string, _: number, { length }: string[]) => line.replace(/^[-–•·] ?/, '').replace(length > 1 ? / i$/ : /(?!)/, '')

const joined = (lines: string[]) => lines.map(unmarked).reduce((list, line) => (list === '' ? line : `${list}${/[,;:.(]$/.test(list) ? '' : MAY_HAVE.test(line) ? '.' : ','} ${line}`), '')

/** What stands under a heading, one thing after another. */
interface Under {
  blocks: string[][]
  /** So many of them stand in one place with the heading, and the others only on the same page. */
  together: number
}

/** Longer than this it is a sentence, and no name of a thing. */
const LONGEST_THING = 80

/**
 * The list in what stands under its heading. The first thing with words is the list whole, be it a
 * sentence or a line for everything in it; or it is only the first thing in it, and the next ones
 * stand next to it in the same way. What follows belongs to it only if it is a list as well, of another
 * part of the product. Titles of tabs in between are passed over.
 */
function listAt({ blocks, together }: Under): string {
  const lines: string[] = []
  let isByOne = false
  for (const [at, block] of blocks.entries()) {
    const start = lines.length > 0 ? 0 : block.findIndex((line) => !isNext(line))
    if (start < 0) continue
    const end = block.findIndex((line, which) => which > start && isNext(line))
    const own = block.slice(start, end < 0 ? undefined : end)
    if (lines.length === 0) isByOne = own.length === 1 && !/[,;:.]./.test(own[0]!)
    else {
      const isAnother = isByOne && at < together ? own.length === 1 && own[0]!.length <= LONGEST_THING : own.some((line) => /[,;:]./.test(line)) && isWholeList(joined(own))
      if (isNext(own[0]!) || !(isAnother || own.every((line) => MAY_HAVE.test(line)))) break
    }
    lines.push(...own)
    if (end >= 0) break
  }
  return joined(lines)
}

/** What an element that opens another one points at: a tab, a part that folds out. */
function pointedAt(element: Element, byId: Map<string, Element>): Element | null {
  const ids = ['href', 'aria-controls', 'data-target', 'data-bs-target', 'data-tab', 'data-id'].map((name) => attributeOf(element, name)?.replace(/^[^#]*#/, ''))
  return ids.flatMap((id) => (id ? (byId.get(id) ?? []) : []))[0] ?? null
}

const blocksIn = (children: Element['children']): string[][] => blocksOf(children).map(({ lines }) => lines)
const inOnePlace = (children: Element['children']): Under => {
  const blocks = blocksIn(children)
  return { blocks, together: blocks.length }
}

/** What stands after an element in what holds it or, where there is nothing but other titles, after that. */
function after(element: Element): Under {
  const titles: string[][] = []
  for (let [at, level] = [element, 0]; at.parent && level < 8; at = at.parent, level++) {
    const blocks = blocksIn(at.parent.children.slice(at.parent.children.indexOf(at) + 1))
    if (blocks.some((block) => !block.every(isNext))) return { blocks: [...titles, ...blocks], together: titles.length + blocks.length }
    titles.push(...blocks)
  }
  return { blocks: [], together: 0 }
}

/** What stands under every heading with one of these words. */
function under(page: Element, byId: Map<string, Element>, heading: RegExp): Under[] {
  const texts: Under[] = []
  for (const element of within(page)) {
    const [line, more] = linesOf(element)
    if (line === undefined || more !== undefined || !heading.test(bare(line))) continue
    // Only the innermost one that says it.
    if (element.children.some((child) => typeof child !== 'string' && heading.test(bare(textIn(child))))) continue
    let opened: Element | null = null
    for (let [at, level]: [Element | null, number] = [element, 0]; at && level < 4 && !opened && linesOf(at).length === 1; at = at.parent, level++) opened = pointedAt(at, byId)
    texts.push(opened ? inOnePlace(opened.children) : after(element))
  }
  return texts
}

/** What stands after "Składniki:" in a text. */
function* inText(page: Element): Generator<Under> {
  for (const element of [page, ...within(page)]) {
    if (isMark(element)) continue
    for (const { lines, to, isText } of blocksOf(element.children)) {
      if (!isText) continue
      for (const [at, line] of lines.entries()) {
        const marks = [...line.matchAll(LIST_AFTER)]
        for (const [which, { index, 0: mark }] of marks.entries()) {
          const next = marks[which + 1]
          const own = line.slice(index + mark.length, next?.index)
          const over = own.search(VALUES_WORDS)
          const rest = over >= 0 || next ? [] : blocksIn(element.children.slice(to))
          yield { blocks: [[over >= 0 ? own.slice(0, over) : own, ...(over >= 0 || next ? [] : lines.slice(at + 1))], ...rest], together: 1 + rest.length }
        }
      }
    }
  }
}

/** What it is in words may stand before the list itself. */
const KEPT = /(?<=[.;,!)] ?)(?:przechowywać|po otwarciu|chronić przed|najlepiej spożyć)(?!\p{L}).*$/iu
const tidied = (text: string) => text.replace(/^.*?(?<!\p{L})s?kładniki ?: ?/iu, '').replace(/^skład(?:nik)? ?: ?/iu, '').replace(KEPT, '').replace(/\s+/g, ' ').replace(/^[\s:–-]+|[\s,;]+$/g, '').trim()
const same = (list: string) => normaliseText(list).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Of a page, or of a part of one: nothing, one thing, or several that say different things, which is as good as nothing and worse. */
type Said<T> = T | null | 'several'

/** So many things after each other are a list, whether or not it can be read. */
const LIKE_A_LIST = /^(?:[^,;]{2,60}[,;]){3}/

/** What is dissolved in a water is called its "skład" as well. */
const OF_WATER = /(?<!\p{L})mg ?\/ ?(?:l|dm)(?!\p{L})/iu

function theOne(texts: string[]): Said<string> {
  const lists = new Map<string, string>()
  let unread = false
  for (const text of texts.map(tidied)) {
    if (OF_WATER.test(text)) continue
    if (isWholeList(text)) lists.set(same(text), lists.get(same(text)) ?? text)
    else unread ||= LIKE_A_LIST.test(text)
  }
  const [longest, ...others] = [...lists.keys()].sort((a, b) => b.length - a.length)
  if (longest === undefined) return null
  return !unread && others.every((other) => longest.includes(other)) ? lists.get(longest)! : 'several'
}

const ingredientsOn = (page: Element, byId: Map<string, Element>): Said<string> => theOne([...under(page, byId, LIST), ...inText(page)].map(listAt))

// ---- the values -------------------------------------------------------------------------------

const PER_100 = /100 ?(?:g|gram\p{L}*|ml)(?!\p{L})/iu
const PORTION = /porcj|sztuk|baton|kostk|saszet|szklank|opakowan|(?<!\p{L})(?:rws|dzs|gda)(?!\p{L})/iu
/** Of what comes out of the packet, not of what is in it. */
const PREPARED = /po (?:przyrz[aą]dz|przygotow|ugotow|rozpuszcz|zaparz)|przyrz[aą]dzon|przygotowan(?:ego|ej) (?:produkt|nap|zup|dani|galaret|budyn|zgodnie|według|wg)|gotowego (?:do spoż|nap|dani|produkt)/iu
/** The same said of a whole table, in the first cell of its first row. "Gotowego do spożycia" may be said there of what is only ready to eat. */
const COOKED = /po (?:przyrz[aą]dz|przygotow|ugotow|rozpuszcz|zaparz)/iu
const ENERGY = /energ|kcal|kalor/iu
/** Next to those of the dish, a column of what is in the packet. */
const OF_POWDER = /100 ?g (?:such\p{L}* |produktu w )?(?:proszk|mieszank|produktu suchego)/iu

/** The first and so the greatest thing in it is dry, and nothing says water was added. */
const IS_DRY = /^(?:cukier|skrobi\p{L}*|mąka|żelatyna|maltodekstryna|glukoza|suszon\p{L}*|(?:\p{L}+ ){1,2}w proszku)(?!\p{L})/iu
const WATER = /(?<!\p{L})wod[aąyę](?!\p{L})/iu
/** What a dry thing is made of besides water, in 100 g: from 50 g for powders that fizz or sour, 12 to 31 g for what the same makers cooked of theirs. */
const LEAST_DRY_G = 40

/** Numbers of the pudding next to the list of its powder, where the page does not say so. */
function isOfTheDish(list: string, { proteinG, fatG, carbsG, fiberG, saltG }: ShopValues): boolean {
  return IS_DRY.test(list) && !WATER.test(list) && proteinG + fatG + carbsG + (fiberG ?? 0) + (saltG ?? 0) < LEAST_DRY_G
}

/** The rows of a table with their names and only the column of 100 g. null where nothing says which one that is. */
function columnOf100(table: Element, isPer100: boolean): string | null {
  const rows = [...within(table)].filter(({ tag }) => tag === 'tr').map((row) => row.children.flatMap((cell) => (typeof cell === 'string' || !['td', 'th'].includes(cell.tag) ? [] : [linesOf(cell)])))
  const isPer = (cell: string[]) => PER_100.test(cell.join(' '))
  const head = rows.find((cells) => cells.length > 1 && cells.some((cell, at) => at > 0 && isPer(cell)))
  if (!head && !(isPer100 && rows.every(({ length }) => length <= 2))) return null
  const powder = head?.findIndex((cell) => OF_POWDER.test(cell.join(' '))) ?? -1
  const at = powder > 0 ? powder : (head?.findIndex((cell, index) => index > 0 && isPer(cell)) ?? 1)
  if (head && (PREPARED.test(head[at]!.join(' ')) || (powder <= 0 && COOKED.test(head[0]!.join(' '))))) return null
  return rows
    .filter((cells) => cells !== head || /\d ?kcal/i.test(cells[at]!.join(' ')))
    // Two names in one cell, and next to them their two numbers.
    .map(([names = [], ...cells]) => (names.length > 1 && cells[at - 1]?.length === names.length ? names.map((name, which) => `${name} ${cells[at - 1]![which]!}`).join(' ; ') : [...names, ...(cells[at - 1] ?? [])].join(' ')))
    .join(' ; ')
}

/** "Tłuszcz, w tym: 100 g: 0,8 g": the numbers next to their names, as valuesIn reads them. */
const asRows = (text: string) => `Wartość odżywcza w 100 g ${text}`.replace(/(?<=\p{L}.*)(?:w |na )?100 ?(?:g|ml) ?:/giu, ' ').replace(/\s+/g, ' ')

/** A part is not more than the whole. */
function valuesOfRows(text: string): ShopValues | null {
  const values = valuesIn(asRows(text))
  return values && (values.satFatG ?? 0) <= values.fatG && (values.sugarsG ?? 0) <= values.carbsG ? values : null
}

/** How far from the energy the rest of a table may stand, and how far above it what it is for. */
const [TABLE_LINES, HEAD_LINES] = [44, 8]
const ROW = /(?<!\p{L})(?:tłuszcz|węglowod|białk|cukr|sól|soli|błonnik|nasycon).*\d/iu
/** What is over the numbers is short. */
const LONGEST_HEAD = 90

/** What stands over the numbers of a table, up to a table above it. */
function headOf(lines: string[], at: number): string {
  const head: string[] = []
  for (let above = at - 1; above >= Math.max(0, at - HEAD_LINES); above--) {
    const line = lines[above]!
    if (ROW.test(line)) break
    if (line.length <= LONGEST_HEAD && (PREPARED.test(line) || PER_100.test(line) || PORTION.test(line) || VALUES_WORDS.test(line))) head.unshift(line)
    if (VALUES_WORDS.test(line)) break
  }
  return head.join(' ')
}

/** Each time the energy is named: the lines from there on are its table, whatever it is made of. */
function valuesInLines(lines: string[], isPer100: boolean): ShopValues[] {
  const found: ShopValues[] = []
  for (let at = 0; at < lines.length; at++) {
    if (!ENERGY.test(lines[at]!) || !/\d ?kca?l|kJ ?\/ ?kcal/i.test(lines.slice(at, at + 4).join(' '))) continue
    const own = lines.slice(at, at + TABLE_LINES)
    const text = own.filter((line, index) => line !== own[index - 1]).join(' ')
    const head = `${headOf(lines, at)} ${text.slice(0, Math.max(0, text.search(/\d[\d ,.]*(?:kcal|kJ)/i)))}`
    const [portion, hundred] = [head.search(PORTION), head.search(PER_100)]
    if (PREPARED.test(head) || (hundred < 0 ? !isPer100 || portion >= 0 : portion >= 0 && portion < hundred && !/porcj\S* ?:? ?100 ?(?:g|ml)/i.test(head))) continue
    const values = valuesOfRows(text)
    if (!values) continue
    found.push(values)
    // The rows of this one name the energy as well.
    at += 8
  }
  return found
}

function valuesOn(page: Element, isPer100: boolean): Said<ShopValues> {
  let found: ShopValues[] = []
  for (const table of within(page)) {
    if (table.tag !== 'table') continue
    const text = textIn(table)
    const above = table.parent ? textIn({ children: table.parent.children.slice(0, table.parent.children.indexOf(table)) }).slice(-200) : ''
    if (!/kcal/i.test(text) || PREPARED.test(above)) continue
    const rows = columnOf100(table, isPer100 || PER_100.test(`${above} ${text}`))
    const values = rows === null ? null : valuesOfRows(rows)
    if (values) found.push(values)
  }
  if (found.length === 0) found = valuesInLines(linesOf(page), isPer100)
  const [one, ...others] = new Set(found.map((values) => JSON.stringify(values)))
  return one === undefined ? null : others.length > 0 ? 'several' : (JSON.parse(one) as ShopValues)
}

// ---- which product ----------------------------------------------------------------------------

const CODES = /(?<!\p{L})(?:EAN|kod(?:y|u)? kreskow\p{L}*|GTIN)(?!\p{L})\D{0,40}((?:\d[\d ]{6,16}\d\D{0,3})+)/giu
const SIZE_SAID = /(?<!\p{L})(?:masa netto|zawartość netto|gramatura|pojemność|waga(?: netto)?|masa|opakowanie|wielkość opakowania)\D{0,30}?(\d+(?:[.,]\d+)? ?(?:kg|g|ml|l))(?!\p{L})/iu

function barcodesOn(text: string, html: string): string[] {
  const linked = linkedData(html)
  const said = linked ? [linked.gtin13, linked.gtin, linked.gtin14, linked.gtin8, linked.sku].flat().filter((code) => code !== undefined).map(String) : []
  const printed = [...text.matchAll(CODES)].flatMap(([, codes]) => codes!.match(/\d[\d ]{6,16}\d/g) ?? [])
  return [...new Set(barcodesOf([...said, ...printed].map((code) => code.replace(/ /g, ''))))]
}

/** "Majonez Dekoracyjny | WINIARY": what comes after the last bar, or dash between spaces, is the site. */
const withoutSite = (title: string) => title.replace(/\s+[|–—-]\s+[^|–—]*$/, '')
const LONGEST_NAME = 160

function nameOn(page: Element, html: string): string | null {
  const [heading] = [...within(page)].filter(({ tag }) => tag === 'h1').map(textIn).filter((text) => /\p{L}{2}/u.test(text))
  const shared = [...html.matchAll(/<meta\b([^>]*)>/gi)].map(([, attributes]): Element => ({ tag: 'meta', attributes: attributes!, parent: null, children: [] })).find((meta) => attributeOf(meta, 'property') === 'og:title')
  const title = (shared && attributeOf(shared, 'content')) ?? textIn(treeOf(/<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? ''))
  const name = linkedData(html)?.name ?? heading ?? withoutSite(title)
  return name !== '' && name.length <= LONGEST_NAME ? textIn(treeOf(name)) : null
}

/** A piece may be a text in the data of a script, with its signs written as there. */
const unquoted = (piece: string) => piece.replace(/\\u([\da-f]{4})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16))).replace(/\\[nrt]/g, ' ').replace(/\\(.)/g, '$1')
const pieceOf = (html: string, place: RegExp | undefined): Element | null => {
  const piece = place?.exec(html)?.[1]
  return piece === undefined ? null : treeOf(unquoted(piece))
}

/** The text its scripts carry, put together: each piece is a string of JSON. */
export const carriedIn = (html: string): string => [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map(([, piece]) => JSON.parse(piece!) as string).join('')

/** A long text stands apart from its product there, which has only the number of it: "$4b" is what follows "4b:T5f0,", so many bytes of it. */
export function inPlace(value: unknown, carried: string): string {
  if (typeof value !== 'string') return ''
  const number = /^\$([0-9a-f]+)$/.exec(value)?.[1]
  if (number === undefined) return value
  const row = new RegExp(`(?<![0-9a-f])${number}:T([0-9a-f]+),`).exec(carried)
  return row ? Buffer.from(carried.slice(row.index + row[0].length)).subarray(0, parseInt(row[1]!, 16)).toString() : ''
}

function productOn(html: string, name: string, brand: string | null, hint: Hint): MakerFacts {
  const page = treeOf(html)
  const byId = new Map([...within(page)].flatMap((element): [string, Element][] => {
    const id = attributeOf(element, 'id')
    return id ? [[id, element]] : []
  }))
  const [listed, table] = [pieceOf(html, hint.ingredients), pieceOf(html, hint.values)]
  const ingredients = listed ? theOne([listAt(inOnePlace(listed.children))]) : ingredientsOn(page, byId)
  const values = valuesOn(table ?? page, hint.per100 === true)
  const said = hint.size?.exec(html)?.[1]
  const size = said === undefined ? packed(name) : packed(said)
  const text = textIn(page)
  const barcodes = hint.barcode ? barcodesOf([hint.barcode.exec(html)?.[1] ?? '']) : barcodesOn(text, html)
  // The one list may be of the flavour that is not in the one table.
  const isOfSeveral = ingredients === 'several' || values === 'several'
  const per100 = isOfSeveral || (ingredients && values && isOfTheDish(ingredients, values)) ? null : values
  return { name, brand, ...(size.amount === null ? packed(SIZE_SAID.exec(text)?.[1]) : size), barcodes, ingredients: isOfSeveral ? null : ingredients, per100 }
}

/** The products a page tells of, mostly one. None where it does not say which. */
export function readMakerPage(html: string, hint: Hint = {}): MakerFacts[] {
  const linked = linkedData(html)
  const called = (linked && brandNamed(linked)) ?? null
  // "-20% z kodem": a shop may keep what it promotes in the place of its brands.
  const brand = called?.includes('%') ? null : called
  const body = hint.carried ? carriedIn(html) : html.slice(Math.max(0, html.search(/<body\b/i)))
  if (hint.each) {
    const starts = [...body.matchAll(hint.each)]
    return starts.map(({ index, 1: name = '' }, at) => productOn(body.slice(index, starts[at + 1]?.index), textIn(treeOf(name)), brand, hint)).filter(({ name }) => name !== '')
  }
  const named = pieceOf(html, hint.name)
  const name = named ? textIn(named) : nameOn(treeOf(body), html)
  if (!name) return []
  const facts = productOn(body, name, brand, hint)
  // What is meant for search engines may stand before the page itself.
  return [hint.barcode ? facts : { ...facts, barcodes: [...new Set([...facts.barcodes, ...barcodesOn('', html)])] }]
}
