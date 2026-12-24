/**
 * How the printed text of an ingredient list is cut up. The one place that knows how such lists are
 * written: both what the health score reads (ingredient-list.ts) and what a person sees
 * (ingredients.ts) are made from these cuts.
 *
 * Everything here reads small letters without Polish signs and answers with places in the text, so
 * whoever holds the printed text of the same length cuts that one at the same places.
 */

export const OPEN = '([{'
export const CLOSE = ')]}'

export interface Cut {
  from: number
  to: number
}

/** One item of a list, and the sign it ended with: '' at the end of the text. */
export interface Piece extends Cut {
  sign: string
}

/** A full stop after these ends no item: "wit. C", "ok. 5 %", "min. 80 %". */
export const SHORTENED = /(^|[^\p{L}])(wit|ok|min|max|m\.in|np|tzw|ew|zaw|nat|rosl|szt|ang|spp?|subsp|var|\p{L})$/u

/** Cuts at commas, semicolons and full stops that stand outside brackets and outside numbers. */
export function apart(text: string): Piece[] {
  const pieces: Piece[] = []
  let depth = 0
  let from = 0
  for (let at = 0; at < text.length; at++) {
    const sign = text[at]!
    if (OPEN.includes(sign)) depth++
    else if (CLOSE.includes(sign)) depth = Math.max(0, depth - 1)
    else if (depth === 0 && ',;.•|'.includes(sign)) {
      if (',.'.includes(sign) && /\d/.test(text[at - 1] ?? '') && /\d/.test(text[at + 1] ?? '')) continue
      if (sign === '.' && SHORTENED.test(text.slice(from, at))) continue
      pieces.push({ from, to: at, sign })
      from = at + 1
    }
  }
  pieces.push({ from, to: text.length, sign: '' })
  return pieces
}

/** Where the brackets do not match, one of the wrong kind closes, and those never closed close at the end. */
export function closing(text: string, open: number): number {
  let depth = 0
  for (let at = open; at < text.length; at++) {
    if (OPEN.includes(text[at]!)) depth++
    else if (CLOSE.includes(text[at]!) && --depth === 0) return at
  }
  return text.length
}

/** What an item is made of: its words, what stands in its brackets, and the list after its colon or dash. */
export interface Bit extends Cut {
  is: 'words' | 'bracket' | 'list'
}

/** One item cut up: "ser topiony (26 %) [ser, preparat serwatkowy (z mleka)]". */
export function bitsOf(text: string): Bit[] {
  const bits: Bit[] = []
  let at = 0
  while (at < text.length) {
    const rest = text.slice(at)
    const open = rest.search(/[([{]/)
    const colon = /:| [-–] /.exec(rest)
    if (colon && (open < 0 || colon.index < open)) {
      bits.push({ is: 'words', from: at, to: at + colon.index }, { is: 'list', from: at + colon.index + colon[0].length, to: text.length })
      break
    }
    if (open < 0) {
      bits.push({ is: 'words', from: at, to: text.length })
      break
    }
    const end = closing(rest, open)
    bits.push({ is: 'words', from: at, to: at + open }, { is: 'bracket', from: at + open + 1, to: at + end })
    at += end + 1
  }
  return bits
}

/** Where the list is over: what may be in it by accident, and how much went into a pound of it. */
export const OVER = [
  /(produkt |wyrob |czekolada |moga? |moze )*(moze|moga)( \S+)? (zawierac|wystepowac|wystapic)/,
  /mozliwa (obecnosc|zawartosc)/,
  // "Kasza z pszenicy orkisz. gluten, jęczmień, żyto, soja": the same sentence with its beginning lost.
  /(?<=[a-z]\. ?)gluten, (jeczmien|zyto|owies|pszenic|soj|mlek|jaj|orzech|sezam)/,
  /(alergeny|alergen|informacj\S+|uwaga|przechowyw\S+|wartosc\S* odzywcz\S*|producent|kraj pochodzenia|pochodzenie|opakowan\S+ \S+ atmosfer)( |:|$)/,
  /(pakowan\S+|zapakowan\S+) w atmosfer/,
  /(sporzadzon|wyprodukowan|przygotowan|wytworzon|uzyt)\S* (z|ze|na|w)( |$)/,
  /do (wytworzenia|produkcji|przygotowania|wyprodukowania) /,
  /na 100 ?g (produktu|gotowego|wyrobu)/,
  /100 ?g (produktu|wyrobu|gotowego)/,
  /(laczna|calkowita|ogolna) zawartosc/,
  /zawartosc (owocow|cukr|kakao|ekstraktu|tluszcz|miesa|soku|masy)/,
  /oprocz tluszczu/,
  // "witamina C Zgodnie z przepisami prawa nie zawiera substancji konserwujących i barwników". Only where it runs into
  // a name: as a piece of its own the health score has always read it as one more unknown thing.
  /(?<=\p{L} )zgodnie z przepis/u,
  /zawiera (tluszcz\S* roslinn|naturalnie|lukrecj|kofein|zrodlo|\S+ \S+ kakaow)/,
  /(czekolad\S*|czekolada \S+): masa kakaowa/,
  /masa (kakaowa|kakaowej)( w czekoladzie)?( \S+)?:? (min|co)/,
  /masa kakaowa .{0,30}(minimum|min\.)/,
  /wysoka zawartosc/,
  /w produkcie( |$)/,
  /spozyw\S+ w nadmiar/,
  /\*+ ?(skladnik|z |zawartosc|produkt|certyf|w |ekolog|pochodz|jaj|procent|udzial)/
]

/** What stands in brackets without being a thing: how it was treated, where it is from, a mark. */
export const NOT_A_THING = /^(zawartosc|zawieraj?a?( |$)|certyfikowan|rainforest|\d+ ?(g|ml|saszet|x )|min\. |\d.*jtk|produkt|zlowion|obszar|chronion|ze? zrownowaz|uprawian|homogeniz|peklowan|delikatnie|wedzon\S*( parzon\S*)?$|parzon\S*$|suszon\S*$|prazon\S*$|odtluszczon\S*$|gotowan\S*$|mrozon\S*$|w zmiennych|w roznych|bez gmo|z (chowu|ekolog|upraw|polow)|kwasowosci|rozdrobnion\S*$|swiez\S*$|(luskan|blanszowan|patroszon|pasteryzowan|termizowan|mikrofiltrowan|formowan|ekologiczn|ziarnist)\S*$|spulchnion\S* azotem|grub[aeyi]$|polowki$|rozmiar |(filet|porcja) ze skora$|chrzastki i skory$|patrz|kat\.|klas|rafinowan\S*$|calkowicie|czesciowo|nieutwardz|stosunek|por\d|farba|marka|kraj)/

export const PERCENT = /(?:min\.?|minimum|co najmniej|ok\.?|okolo)?\s*(\d{1,3}(?:[.,]\d+)?)\s*%/

export const percentOf = (text: string): number | null => {
  const value = Number(text.replace(',', '.'))
  return value > 0 && value <= 100 ? value : null
}

/** How fat the milk is, or how strong the vinegar, is not how much of it there is. */
export const NOT_A_SHARE = /((?<![a-z])(min\.? ?|o ))?(zawartosci? )?\d+([.,]\d+)? ?% ?(zaw[a-z.]* )?(tl(uszczu)?\b\.?|kwasowosci|alk[a-z.]*|vol\b)|\btl(uszczu|\.) (min\.? )?\d+([.,]\d+)? ?%/g

export const SAYS = /(?<![a-z])sk?l?ad(niki)?\s*:/
/** "(147 g pomidorow na 100 g produktu)": how much went in, which is not a part of the thing. */
export const WENT_IN = /[([][^()[\]]*(\d+([.,]\d+)? ?g |wyprodukowan|wytworzon|sporzadzon|zuzyt)[^()[\]]*[)\]]/g
