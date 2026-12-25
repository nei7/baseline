/**
 * What the smaller shops say of a product in words, in much the same way in all of them: a price with "zł" behind it, and a
 * list and values typed by hand into a description, each time a little differently.
 */
import { normaliseText } from '@baseline/shared'
import { isWholeList } from '../../nutrition/printed-list'
import { linesOf, treeOf } from '../html'
import { textOf } from '../labels'
import { type Hint, readMakerPage } from '../maker-pages'
import type { PageSays, Tile } from '../tiles'

/** A piece of a page from behind one mark up to another, or to its end. '' where the first is not there. */
export function pieceOf(html: string, from: RegExp, upto: string): string {
  const mark = from.exec(html)
  if (!mark) return ''
  const start = mark.index + mark[0].length
  const end = html.indexOf(upto, start)
  return html.slice(start, end < 0 ? undefined : end)
}

export const tablesIn = (html: string): string => (html.match(/<table[\s\S]*?<\/table>/g) ?? []).join('')
/** Of a shop that has the cells of one, and not the table. */
export const tableOf = (rows: readonly (readonly string[])[]): string => `<table>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</table>`

/** "1 234,50 zł" */
export function groszeIn(text: string | null | undefined): number | null {
  const [, whole, parts] = /(\d[\d\s]*),(\d\d)(?!\d)/.exec(textOf(text ?? '')) ?? []
  return whole === undefined ? null : Number(whole.replace(/\s/g, '')) * 100 + Number(parts)
}

/** "12x Napój owsiany 1l" */
const IN_A_BOX = /^(\d+) ?x (?=\p{Lu})/u
/** What is in a box, and how much of it there is in all, as the price is that of the box. */
export function boxOf(name: string, size: string | null): Pick<Tile, 'name' | 'size'> {
  const [front, count] = IN_A_BOX.exec(name) ?? []
  if (front === undefined || size === null) return { name, size }
  // "12x Sok 12x250ml" says it twice. Of "8x Spody do pizzy 2 x 150g" nobody could tell.
  const inAll = size.replace(/\s/g, '').startsWith(`${count}x`) ? size : size.includes('x') ? null : `${count} x ${size}`
  return { name: name.slice(front.length).replace(size, ' ').replace(/\s+/g, ' ').trim(), size: inAll }
}

/** What goes with food and stands among it: what sushi is rolled and eaten with, filters, sets with a cup. */
const THINGS = /torba termiczn|mata bambusow|mieszadełko|pałeczki (?:\d par|(?:do sushi )?bambusow)|naczynie do|filtry? do kawy|zestaw prezentowy.*kubek|^shaker /iu
/** What is swallowed for one's health, where nothing says that it is a supplement. */
const REMEDIES = /supplements|primabiotic|vital power|r-weiler|chela-?mag|gold[- ]?vit |vita-?min (?:multiple|one|plus)|extreme (?:speed )?shot/iu
const SWALLOWED = /kapsuł|\d ?kaps|table(?:tk|tek)/iu
/** Coffee, sweeteners and drinks come in capsules and tablets as well. */
const DISSOLVED = /kaw(?:[aęy](?!\p{L})|ow)|coffee|espresso|caff?[eéè]|lungo|latte|cappuccino|dolce gusto|słodzik|stewi|stevi|ksylitol|erytrytol|herbat|iso plus|izotoni|hydrotabs/iu
/** What the shop itself calls one, in its name or in what is told of it. */
export const isSupplement = (text: string): boolean => /suplement(?:y|u|em)? diety/i.test(text)
/** What these shops have among their food and is none, by its name. */
export const isNoFood = (name: string): boolean => THINGS.test(name) || REMEDIES.test(name) || (SWALLOWED.test(name) && !DISSOLVED.test(name))

// ---- a description ------------------------------------------------------------------------------

/** What is typed about a product: the list of what is in it, and all the rest, a paragraph for each line. */
export interface Typed {
  list: string | null
  rest: string
}

/** Headings that somebody typed in the middle of a line, or right behind a full stop. In "tylko trzy składniki: jogurt" there is none. */
const WITHIN_LINE = /(?:\s|(?<=[.;)]))(?=(?:Składniki|Skład|Dodatkowy opis|Opis|Alergeny|Informacja alergiczna|Warunki przechowywania|Sposób \p{Ll}+|(?:Wartość odżywcza|WARTOŚĆ ODŻYWCZA)(?: produktu| PRODUKTU)?(?: (?:na|w|NA|W) 100 ?[gG])?) ?:)/gu
const LIST = /^[^\p{L}\p{N}]*sk[łl]ad(?:niki)?(?: produktu)?\s*(?::|$)/iu
/** "SKŁADNIKI olej słonecznikowy, masło" */
const SHOUTED = /^SKŁAD(?:NIKI)? (?=[\p{Ll}\d])/u
/** The headings that come after a list. */
const NEXT = /^[^\p{L}\p{N}*]*(?:(?:możliwe )?alergen|zalecenia dla|informacj[ae](?!\p{L})|warto[śs][ćc]|energia|waga|masa|objętość|ilość|opakowani|spos[óo]b|przechowyw|warunki|zalecane|adres|dane|producent|dystrybutor|importer|kraj|pochodzenie|cer(?:ty)?fi|konfekcj|(?:produkt )?(?:naturaln|weg|bio|bez)[^:,]*: ?(?:tak|nie)(?!\p{L})|pkwiu|termin|data|nazwa|ean|(?:dodatkowy )?opis|uwaga|przygotow|zastosowan|porada|najlepiej|zawartość (?:zestawu|kofeiny))/iu
/** What stands under a list and belongs to it: what may be in it, and what its stars mean. */
const MAY_HAVE = /^(?:może|mogą|produkt (?:może|zawiera)|zawiera|ostrzeżenie)(?!\p{L})/iu
const NOTE = /^\*+ ?(?=\p{L})/u
const OF_STARS = /eko|certyf|upraw|rolnict|fair ?trade/iu
/** What stands there and does not belong: "Produkt bezglutenowy", "Sporządzono z 42 g owoców na 100 g produktu", "20 saszetek". */
const BESIDE_THE_POINT = /^(?:produkt (?:naturaln|weg|bio|bez|spulchni)|żywność przeznaczon|nie zawiera|bez |% |(?:łączna )?zawartość|sporządzon|do (?:wytworzenia|wyprodukowania|przygotowania)|użyto|ze? \d+ ?g|z jedne|jedno opak|około \d|\d+ (?:toreb|saszet|sztuk|porcj|kostek)|masa (?:mleczna|kakaowa)|litera )/iu
const COMMA_OUTSIDE = /,(?![^([]*[)\]])/
const ENDS = /[\s.;,]+$/

/** A list is typed as one text, broken into lines anywhere, or with a line for each thing in it and no commas. '' where it says nothing of its own. */
function inOnePiece(lines: readonly string[]): string {
  // Where the first line begins with a star, that is of the first thing: "*Bio mąka pszenna, *Bio cukier".
  const isNote = (line: string) => NOTE.test(line) && line !== lines[0]
  const isBeside = (line: string) => MAY_HAVE.test(line) || isNote(line)
  const said = lines.filter((line) => !BESIDE_THE_POINT.test(line) && (!isNote(line) || OF_STARS.test(line)))
  const own = said.filter((line) => !isBeside(line))
  if (own.length === 0) return ''
  const isText = own.filter((line) => COMMA_OUTSIDE.test(line)).length * 2 >= own.length
  return said
    .reduce((all, line) => (isBeside(line) ? `${all.replace(ENDS, '')}. ${line}` : `${all}${isText || /[.,;:([]$/.test(all) ? '' : ','} ${line}`))
    // "sos sojowy (składniki: soja, woda)"
    .replace(/\((?:składniki|skład) ?: ?/giu, '(')
    .replace(ENDS, '')
}

const lettersOf = (list: string): string => normaliseText(list).replace(/[^a-z0-9]/g, '')
/** Some descriptions say the same list twice, once shorter. Several lists that differ are those of a set, and say nothing of any of its things: undefined. */
function theOne(lists: readonly string[]): string | null | undefined {
  const [longest = null, ...others] = lists.toSorted((a, b) => b.length - a.length)
  return longest === null || others.every((other) => lettersOf(longest).includes(lettersOf(other))) ? longest : undefined
}

/** Words of one style after another are spans in these descriptions, also in the middle of a word. */
const withoutStyles = (html: string): string => html.replace(/<\/?(?:span|font)\b[^>]*>/gi, '')

/** A description typed by hand. */
export function typedIn(html: string): Typed {
  const lists: string[][] = []
  const rest: string[] = []
  let open: string[] | null = null
  for (const line of linesOf(treeOf(withoutStyles(html))).flatMap((text) => text.split(WITHIN_LINE))) {
    const mark = (LIST.exec(line) ?? SHOUTED.exec(line))?.[0]
    if (mark !== undefined) lists.push((open = [line.slice(mark.length).trim()].filter((text) => text !== '')))
    else if (open && !NEXT.test(line)) open.push(line)
    else {
      open = null
      // "2,6 gw tym nasycone" are two rows.
      rest.push(`<p>${line.replace(/(?<=\d ?(?:kcal|g))(?=\p{Lu}|w tym)/gu, ' ')}</p>`)
    }
  }
  const list = theOne(lists.map(inOnePiece).filter((text) => text !== ''))
  return list === undefined ? { list: null, rest: '' } : { list, rest: rest.join('\n') }
}

/** The rows of a table in the words the app reads: without the stars that lead to a note and what the note says a day needs, with the unit behind the number, and salt in grams. */
const legible = (html: string): string =>
  html
    .replace(/\*/g, '')
    .replace(/8[\s.]?400 ?kJ ?\/ ?2[\s.]?000 ?kcal/gi, '')
    .replace(/weglowodany/gi, 'węglowodany')
    .replace(/bialko/gi, 'białko')
    .replace(/\(kcal\)((?:[\s:]|<[^>]*>)*)(\d+(?:[.,]\d+)?)(?![\d.,]*\s*k)/gi, '$1$2 kcal')
    .replace(/(\d+(?:[.,]\d+)?)\s*mg(?!\p{L})/giu, (_, count: string) => `${Number(count.replace(',', '.')) / 1000} g`)

/**
 * What a product is made of and what 100 g of it has, by the same rules as on the pages of the makers: the values of a pudding next
 * to the list of its powder are left out, and those of a portion.
 */
export function insideOf({ list, rest }: Typed, hint?: Hint): Pick<PageSays, 'ingredients' | 'per100'> {
  const whole = list !== null && isWholeList(list) ? list : null
  const page = `<h1>Produkt</h1>${whole === null ? '' : `<h2>Składniki</h2><p>${whole}</p>`}<h2>Wartość odżywcza</h2><div>${legible(rest)}</div>`
  const { ingredients = null, per100 = null } = readMakerPage(page, hint)[0] ?? {}
  return { ingredients, per100 }
}
