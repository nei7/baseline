/**
 * Reads the ingredient list of a pack, as the shops and Open Food Facts write it out: in order of
 * weight, with a percentage here and there, compounds with their own list in brackets or after a
 * colon, additives after the name of what they do, and sentences about allergens at the end. The
 * writing is seldom tidy (brackets of two kinds that do not match, no spaces, commas in numbers),
 * so nothing here throws: what cannot be read is left out.
 */
import { normaliseText } from '@baseline/shared'

export interface Ingredient {
  /** Small letters, no Polish signs, no percentage: "maka pszenna". */
  name: string
  /** As printed. Inside a compound it may be a share of the whole product or of the compound. */
  percent: number | null
  /** What a compound is made of, or what is said more closely: "tluszcze roslinne" of "palmowy" and "shea". */
  parts: Ingredient[]
  /** "emulgator: lecytyny": the name says what it does, and the parts what it is. */
  additive: boolean
}

/** What an additive does, as the law names it (annex VII, part C of regulation 1169/2011). */
const DOES = /^(emulgator|stabilizator|regulator|przeciwutleniacz|barwnik|konserwant|wzmacniacz|zageszczacz|zagestnik|aromat|aroamt|naturaln\S* aro|(zywe )?kultur|kwas$|kwasy$|sol emulgujaca|sole emulgujace|substanc|srod(ek|ki) |sztuczn|slodzik|gaz |nosnik|enzym|kultur|bakteri|podpuszczk|witamin|skladnik mineraln|spulchniacz|polepszacz|izotonik)/

/** Where the list is over: what may be in it by accident, and how much went into a pound of it. */
const OVER = [
  /(produkt |wyrob |czekolada |moga? |moze )*(moze|moga)( \S+)? (zawierac|wystepowac|wystapic)/,
  /mozliwa (obecnosc|zawartosc)/,
  /(alergeny|alergen|informacj\S+|uwaga|przechowyw\S+|wartosc\S* odzywcz\S*|producent|kraj pochodzenia|pochodzenie|opakowan\S+ \S+ atmosfer)( |:|$)/,
  /(pakowan\S+|zapakowan\S+) w atmosfer/,
  /(sporzadzon|wyprodukowan|przygotowan|wytworzon|uzyt)\S* (z|ze|na|w)( |$)/,
  /do (wytworzenia|produkcji|przygotowania|wyprodukowania) /,
  /na 100 ?g (produktu|gotowego|wyrobu)/,
  /100 ?g (produktu|wyrobu|gotowego)/,
  /(laczna|calkowita|ogolna) zawartosc/,
  /zawartosc (owocow|cukr|kakao|ekstraktu|tluszcz|miesa|soku|masy)/,
  /oprocz tluszczu/,
  /zawiera (tluszcz\S* roslinn|naturalnie|lukrecj|kofein|zrodlo|\S+ \S+ kakaow)/,
  /(czekolad\S*|czekolada \S+): masa kakaowa/,
  /masa (kakaowa|kakaowej)( w czekoladzie)?( \S+)?:? (min|co)/,
  /masa kakaowa .{0,30}(minimum|min\.)/,
  /wysoka zawartosc/,
  /w produkcie( |$)/,
  /spozyw\S+ w nadmiar/,
  /\*+ ?(skladnik|z |zawartosc|produkt|certyf|w |ekolog|pochodz|jaj|procent|udzial)/
]

const OPEN = '([{'
const CLOSE = ')]}'

/** What stands in brackets without being a thing: how it was treated, where it is from, a mark. */
const NOT_A_THING = /^(zawartosc|zawieraj?a?( |$)|certyfikowan|rainforest|\d+ ?(g|ml|saszet|x )|min\. |\d.*jtk|produkt|zlowion|obszar|chronion|ze? zrownowaz|uprawian|homogeniz|peklowan|delikatnie|wedzon\S*( parzon\S*)?$|parzon\S*$|suszon\S*$|prazon\S*$|odtluszczon\S*$|gotowan\S*$|mrozon\S*$|w zmiennych|w roznych|bez gmo|z (chowu|ekolog|upraw|polow)|kwasowosci|rozdrobnion\S*$|swiez\S*$|patrz|kat\.|klas|rafinowan\S*$|calkowicie|czesciowo|nieutwardz|stosunek|por\d|farba|marka|kraj)/

/** The end of the list in the text. */
function untilOver(text: string): string {
  let end = text.length
  for (const mark of OVER) {
    const at = text.search(new RegExp(`(?<![\\p{L}\\d])${mark.source}`, 'u'))
    // A list does not begin with its end: then the words are a part of a name.
    if (at > 3 && at < end) end = at
  }
  return text.slice(0, end)
}

const PERCENT = /(?:min\.?|minimum|co najmniej|ok\.?|okolo)?\s*(\d{1,3}(?:[.,]\d+)?)\s*%/

const numberOf = (text: string): number | null => {
  const value = Number(text.replace(',', '.'))
  return value > 0 && value <= 100 ? value : null
}

/** Cuts at commas, semicolons and full stops that stand outside brackets and outside numbers. */
function apart(text: string): string[] {
  const pieces: string[] = []
  let depth = 0
  let from = 0
  for (let at = 0; at < text.length; at++) {
    const sign = text[at]!
    if (OPEN.includes(sign)) depth++
    else if (CLOSE.includes(sign)) depth = Math.max(0, depth - 1)
    else if (depth === 0 && ',;.•|'.includes(sign)) {
      if (',.'.includes(sign) && /\d/.test(text[at - 1] ?? '') && /\d/.test(text[at + 1] ?? '')) continue
      // "wit. C", "ok. 5 %", "min. 80 %"
      if (sign === '.' && /(^|[^\p{L}])(wit|ok|min|max|m\.in|np|tzw|ew|zaw|nat|rosl|szt|ang|spp?|subsp|var|\p{L})$/u.test(text.slice(from, at))) continue
      pieces.push(text.slice(from, at))
      from = at + 1
    }
  }
  pieces.push(text.slice(from))
  return pieces.map((piece) => piece.trim()).filter((piece) => /\p{L}{2}|e ?\d{3}/u.test(piece))
}

/** Where the brackets do not match, one of the wrong kind closes, and those never closed close at the end. */
function closing(text: string, open: number): number {
  let depth = 0
  for (let at = open; at < text.length; at++) {
    if (OPEN.includes(text[at]!)) depth++
    else if (CLOSE.includes(text[at]!) && --depth === 0) return at
  }
  return text.length
}

const tidied = (name: string) =>
  name
    .replace(/["„”'’*¹²³°†]/g, ' ')
    .replace(/^(\s|w tym|zawiera|oraz|i|np\.|m\.in\.|:|-|–|\/)+(?=\s|$)/, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:/–-]+|[\s:/–.-]+$/g, '')

/** One item: "ser topiony (26 %) [ser, preparat serwatkowy (z mleka)]". */
function itemOf(text: string): Ingredient | null {
  let name = ''
  let percent: number | null = null
  const parts: Ingredient[] = []
  let rest = text
  const takePercent = (from: string): string => {
    const found = PERCENT.exec(from)
    if (!found) return from
    percent ??= numberOf(found[1]!)
    return from.replace(PERCENT, ' ')
  }
  while (rest !== '') {
    const open = rest.search(/[([{]/)
    const colon = /:| [-–] /.exec(rest)
    if (colon && (open < 0 || colon.index < open)) {
      name += ` ${takePercent(rest.slice(0, colon.index))}`
      parts.push(...listOf(rest.slice(colon.index + colon[0].length)))
      break
    }
    if (open < 0) {
      name += ` ${takePercent(rest)}`
      break
    }
    name += ` ${takePercent(rest.slice(0, open))}`
    const end = closing(rest, open)
    const inside = rest.slice(open + 1, end)
    // "(69 %)" is a percentage; the rest of the brackets says what it is or what it is made of.
    const left = /^[^\p{L}]*%?[^\p{L}]*$/u.test(inside.replace(PERCENT, '')) ? takePercent(inside) : inside
    parts.push(...listOf(left))
    rest = rest.slice(end + 1)
  }
  const plain = tidied(name)
  if (NOT_A_THING.test(plain)) return null
  if (plain === '') return parts.length === 1 ? parts[0]! : null
  return { name: plain, percent, parts, additive: DOES.test(plain) }
}

/** "kluski (85 %): maka, olej, sol, przyprawy (15 %): ser, sol": what follows such a name belongs to it, up to the next. */
function listOf(text: string): Ingredient[] {
  const items: Ingredient[] = []
  let section: Ingredient | null = null
  for (const piece of apart(text)) {
    const item = itemOf(piece)
    if (!item) continue
    const opens = !item.additive && item.parts.length > 0 && /^[^([{]*(?:[([{][^)\]}]*[)\]}])?\s*(?::| [-–] )/.test(piece) && !/^[^:]*(:| [-–] )\s*$/.test(piece)
    if (opens) {
      section = item
      items.push(item)
    } else (section?.parts ?? items).push(item)
  }
  return items
}

/** How fat the milk is, or how strong the vinegar, is not how much of it there is. */
const NOT_A_SHARE = /((?<![a-z])(min\.? ?|o ))?(zawartosci? )?\d+([.,]\d+)? ?% ?(zaw[a-z.]* )?(tl(uszczu)?\b\.?|kwasowosci|alk[a-z.]*|vol\b)|\btl(uszczu|\.) (min\.? )?\d+([.,]\d+)? ?%/g

const SAYS = /(?<![a-z])sk?l?ad(niki)?\s*:/
/** "(147 g pomidorow na 100 g produktu)": how much went in, which is not a part of the thing. */
const WENT_IN = /[([][^()[\]]*(\d+([.,]\d+)? ?g |wyprodukowan|wytworzon|sporzadzon|zuzyt)[^()[\]]*[)\]]/g

/** The list as a tree; empty where there is none. */
export function readIngredients(text: string): Ingredient[] {
  const plain = normaliseText(text).replace(/\s+/g, ' ').replace(NOT_A_SHARE, ' ').replace(WENT_IN, ' ')
  // What stands before "skladniki:" tells about the meat or the taste, not what is in it.
  const start = plain.search(SAYS)
  const lists = plain.slice(Math.max(0, start)).replace(new RegExp(SAYS, 'g'), ' ').replace(/^\s*skladniki\s+/, '')
  return listOf(untilOver(lists.replace(/ \/ /g, ' . ').trim()))
}

/** Every name in the list, of every depth. */
export const everyIngredient = (list: Ingredient[]): Ingredient[] => list.flatMap((item) => [item, ...everyIngredient(item.parts)])
