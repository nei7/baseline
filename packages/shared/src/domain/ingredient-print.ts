/**
 * The printed text of an ingredient list, to be read and to be shown at once, and what is what in it:
 * the list, the notes its marks point to, and the sentences around them.
 */
import { CLOSE, OPEN, OVER, SAYS, SHORTENED } from './ingredient-text'
import { normaliseText } from './text'

/** The text as printed, and sign by sign the same in small letters without Polish signs: the one is shown, the other is read. */
export interface Print {
  shown: string
  plain: string
}

export const cut = ({ shown, plain }: Print, from: number, to?: number): Print => ({ shown: shown.slice(from, to), plain: plain.slice(from, to) })

export const glued = (parts: Print[], by = ' '): Print => ({ shown: parts.map(({ shown }) => shown).join(by), plain: parts.map(({ plain }) => plain).join(by) })

/** Both without what is found in the plain one, and with `by` in its place. */
export function swap(text: Print, what: RegExp, by = ' '): Print {
  const kept: Print[] = []
  let from = 0
  for (const { index, 0: found } of text.plain.matchAll(what)) {
    kept.push(cut(text, from, index))
    from = index + found.length
  }
  return kept.length === 0 ? text : glued([...kept, cut(text, from)], by)
}

export const isEmpty = ({ plain }: Print) => !/[\p{L}\d]/u.test(plain)

/** Without quotes, and at both ends without what only joins it to its neighbours: "oraz", "w tym", dashes. */
export function tidied(text: Print): Print {
  let print = swap(text, /["„”“»«\s]+/g)
  print = cut(print, /^(?:[\s:=/.,;–—−•|<>+-]|(?:oraz|i|a takze|w tym|m\.in\.|np\.)(?=[\s:]|$))+/.exec(print.plain)?.[0].length ?? 0)
  return cut(print, 0, /(?:[\s:=/.,;–—−•|<>+'’-]| (?:i|oraz)(?=\s*$))+$/.exec(print.plain)?.index)
}

/**
 * The lines of a shop's page come joined by " / ". Such a line may end inside a name ("1 % mąka / żytnia"),
 * between two things or between two sentences ("askorbinowy. / Może zawierać"); in some lists it is the only comma.
 */
function unbroken(text: string): string {
  const LINES = /(?: \/)+(?= |$)/g
  const commas = text.match(/[,;](?!\d)/g)?.length ?? 0
  if (commas === 0 && (text.match(/ [-–—] /g)?.length ?? 0) > 2) return text.replace(/ [-–—](?= )/g, ',')
  const isComma = (text.match(LINES)?.length ?? 0) > commas
  return text.replace(LINES, (slashes, at: number) => {
    const before = text[at - 1] ?? ''
    const after = text.slice(at + slashes.length).trimStart()
    if (',;:(['.includes(before) || /^[,;.)\]]/.test(after)) return ''
    // "olej / / rzepakowy"
    if (/(?<!\p{L})(?:olej|tłuszcz|mąka|skrobia|syrop|kwas|sok)$/iu.test(text.slice(0, at)) && /^\p{Ll}+(?:[wn]|[sc]k)[yia](?!\p{L})/u.test(after)) return ''
    if ((slashes.length > 2 || isComma) && !'.!'.includes(before)) return ','
    // "640 kJ / 152 kcal", "jtk / 100 g"
    if (/^\d[\d.,]* ?(?!%|\d)/.test(after)) return slashes
    return '.!)]'.includes(before) || /^(?:\p{Lu}\p{Ll}|[*¹²³]|(?:z )?rolnictwa ekolog)/u.test(after) ? '\n' : ''
  })
}

const RAISED = '⁰¹²³⁴⁵⁶⁷⁸⁹'

/** "hereditum®2" is the mark ² printed badly where a note has that figure: "² Limosilactobacillus …", "1Uprawiane …". Nowhere else. */
function raised(text: string): string {
  const NOTE = /(?<=^|[\s.)])(?:([¹²³⁴⁵⁶⁷⁸⁹])(?= ?\p{L})|([1-9])(?=\p{Lu}\p{Ll}{2}))/gu
  const noted = new Set([...text.matchAll(NOTE)].map(([, small, plain]) => (small ? String(RAISED.indexOf(small)) : plain!)))
  if (noted.size === 0) return text
  return text
    .replace(NOTE, (figure) => RAISED[Number(figure)] ?? figure)
    // "por1", "czerwona papryka 1 (2,7 %)", but never "B1"
    .replace(/(?:(?<=\p{L}{3}|[®™])|(?<=\p{L}{4} )(?=\d ?\())[1-9](?![\p{L}\d]|[.,]\d| ?%)/gu, (figure) => (noted.has(figure) ? RAISED[Number(figure)]! : figure))
}

/** "[…, musztarda (woda, gorczyca], bułka": what was left open in a bracket of another sort ends with it. */
function closed(text: string): string {
  const count = (signs: RegExp) => text.match(signs)?.length ?? 0
  // Where none is left open, one sign only stands for another: "[pieczywo (mąka, sól], tłuszcz]".
  if (count(/[([{]/g) <= count(/[)\]}]/g)) return text
  const open: string[] = []
  let whole = ''
  for (const sign of text) {
    if (OPEN.includes(sign)) open.push(sign)
    else if (CLOSE.includes(sign)) {
      const around = open.lastIndexOf(OPEN[CLOSE.indexOf(sign)]!)
      while (around >= 0 && open.length - 1 > around) whole += CLOSE[OPEN.indexOf(open.pop()!)]!
      open.pop()
    }
    whole += sign
  }
  return whole
}

export function printOf(text: string): Print {
  const lines = text
    .normalize('NFC')
    // Hyphens and joiners nobody sees would only break the words.
    .replace(/[\u00AD\u200B-\u200F\u2060\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    // Between numbers of additives a comma is no decimal point: "E471,472".
    .replace(/(?<=(?<!\p{L})e[ -]?\d{3,4}[a-f]?),(?=\d{3})/giu, ', ')
    // … and "55, 5 %" is one number.
    .replace(/(?<=[\s(]\d{1,2}), (?=\d ?%)/g, ',')
    // "szynka (95 %,) sól"
    .replace(/,\s*([)\]])/g, '$1,')
    // "(o,3 %)" has a letter for its nought.
    .replace(/(?<![\p{L}\d])o(?=,\d)/giu, '0')
    // "pleśń z gatunku: Penicillium candidum" is one name.
    .replace(/(?<= z gatunku):(?= ?\p{Lu}\p{Ll})/gu, '')
    // Keys that stand side by side: "substancja glazurującaL szelak", "ananasów (10,2$)", "tłuszcze roślinne; palmowy, shea".
    .replace(/(?<=\p{Ll}[ąa]c[aey])L(?= \p{Ll})|(?<=(?:oleje|tłuszcze) roślinne);(?= \p{Ll}+owy(?!\p{L}))/gu, ':')
    .replace(/(?<=\(\d[\d.,]*)\$(?=\))/g, '%')
    // "6,6% cebula, 6,3 ogórek, 3,1% jabłko": between two shares it is one.
    .replace(/(?<=\d ?% ?\p{L}[^,;%]*, ?\d{1,2},\d)(?= \p{L}[^,;%]*, ?\d{1,2}(?:,\d)? ?%)/gu, '%')
  let shown = ''
  let plain = ''
  for (const sign of raised(unbroken(closed(lines)))) {
    const small = normaliseText(sign)
    shown += sign
    plain += small.length === sign.length ? small : sign
  }
  return { shown, plain }
}

// ---- marks -------------------------------------------------------------------------------------

/** A sign that stands for a note: stars, small raised figures, a heart. */
const MARK = /\*+|⁽?[¹²³⁴⁵⁶⁷⁸⁹⁰]+⁾?|[†‡§]|\^(?!\d)|(?![©®™⚫⚪▪▫◼◻◾◽])\p{Extended_Pictographic}\uFE0F?/gu

interface Mark {
  sign: string
  from: number
  to: number
}

const marksIn = (plain: string): Mark[] =>
  [...plain.matchAll(MARK)]
    // "10⁷ jtk" is a number, not a note.
    .filter(({ 0: sign, index }) => !/^[¹²³⁴⁵⁶⁷⁸⁹⁰]/.test(sign) || !/(?:^|[^\p{L}\d]|\d)\d(?:[.,]\d+)?$/u.test(plain.slice(Math.max(0, index - 8), index)))
    .map(({ 0: sign, index }) => ({ sign, from: index, to: index + sign.length }))

/** The same sign may be printed in brackets, or its heart in colour. */
export const bareSign = (sign: string) => sign.replace(/⁽|⁾|\uFE0F/g, '')

export function takeMarks(text: Print, marks: string[]): Print {
  const kept: Print[] = []
  let from = 0
  for (const mark of marksIn(text.plain)) {
    if (!marks.includes(mark.sign)) marks.push(mark.sign)
    kept.push(cut(text, from, mark.from))
    from = mark.to
  }
  return from === 0 ? text : glued([...kept, cut(text, from)])
}

// ---- the list, its notes, the sentences ----------------------------------------------------------

/** What a note says, as opposed to a thing with its mark in front: "*z upraw ekologicznych", "*cukier trzcinowy". */
const A_NOTE = /^[\s=:–-]*(?:skladnik|rolnictw|surow|ze? |zawart|zawier|produkt|certyf|ekolog|pochodz|procent|udzial|odpowiad|upraw|rainforest|fair|organic|rspo|zgodn|w (?:100|produkcie|wyrobie|gotowym|suchej|przelicz)|referenc|%|rws|dzienn|ilosc|wyprodukowan|moze|nie )/

/** Sentences that end a list wherever they begin. */
const MAY_CONTAIN = new RegExp(
  [
    'zgodnie z przepis|(?:(?:gotowy |ten )?(?:produkt|wyrob|czekolada|baton) )?(?:moze|moga)(?: \\p{L}+)? (?:zawiera|wystepowa|wystapi)|mozliwa (?:obecnosc|zawartosc)|dopuszcza sie |odnosi sie do zawart',
    'czekolad\\p{L}*(?: \\p{L}+)? (?:oprocz tluszczu|zawiera (?:oprocz )?tluszcz)|\\p{L}+[®™] (?:jest|sa) ',
    // the same in the languages that share a pack with Polish
    '(?:(?:(?:the|this|das|le|el) )?(?:pro(?:duct|dukt|duit|ducto)|vyrobek|vyrobok) |it )?(?:may (?:also )?contain|kann spuren|peut contenir|puede contener|m[uo]ze obsahovat)(?!\\p{L})'
  ].join('|'),
  'u'
)

const ENDS = new RegExp(`^(?:${OVER.map(({ source }) => source).join('|')})`, 'u')

/** "Produkt bezglutenowy" tells of the whole, "produkt serwatkowy (z mleka)" is a thing. */
const THE_PRODUCT = /^produkt(?! (?:serwatk|mleczn|ze? (?:serwatk|bialek|mleka)))(?![\p{L}:])/u

/** How a sentence that is no list begins. */
const BEGINS_ONE = new RegExp(
  `^(?:${[
    MAY_CONTAIN.source,
    ...OVER.map(({ source }) => source),
    // of the product as a whole
    'wyrob(?!\\p{L})|(?:z )?rolnictwa ekolog|(?:ze? )?\\d+ ?g [^,:]*(?:uzyt|zuzyt|wyprodukowan|wytworzon|otrzyman|sporzadzon|przygotowan|100 ?g)|zawiera(?:ja)?(?!\\p{L})|nie |bez (?:dodatk|glutenu|konserw|laktozy|barwnik|mleka|cukru|gmo)|zawartosc|naturalnie|\\p{L}+:? ogolem|ogolem|masa netto|suplement diety|konserwa |ten ',
    // "3,7 % zagęszczonego soku owocowego odpowiada 15 % soku owocowego", "Masa jajowa z chowu ściółkowego": of what the list has already named
    '\\d[\\d.,]* ?% [^,:;(]*odpowiada|[^,:;(]{3,50} z chowu [^,:;(]*$|symbol(?!\\p{L})|[^.:;(]{3,60}: ilosc w bilans|[^,.:;(%]{3,40} zawiera(?:ja)? \\d[\\d.,]* ?%[^,;:(]*$',
    '(?:kakao|czekolad\\p{L}*)(?: \\p{L}+)?:? (?:masa|min|zawiera|zawartosc|pochodzi)|skladniki? \\p{L}+: ?\\d|(?:warzywa|owoce|jarzyny)(?: \\p{L}+)?:? (?:ogolem|lacznie|min)',
    // of keeping, using and selling it
    'najlepiej|po (?:otwarciu|zakupie|rozmroz)|(?:miejsce|kraj) pochodz|(?:za|o)?pakowan|pokrojono|spozy|do spozycia|nalezy|jezeli|jesli|pomimo|mimo |data |odpowiedni|ostrzezenie|sposob|warunki|uprawian|chroni|przed |spulchnion',
    'powloka z tworzyw|dystrybutor|importer|wartosci? (?:odzyw|energ)|zalecan|dzienn|referencyjn|porcja|z uwagi|ewentualn|w (?:miejscu|temperaturze|przypadku|trakcie|zakladzie|sklad)',
    // the same in another language
    '(?:may|peut|kann|muze|puo|puede|pode|can|contain|contient|enthalt|obsahuje|moze|ingredient|zutaten|slozeni|zlozeni|osszetev|koostis|sudedam|the|das|le|les|www|tel|ul|e-?mail|info)(?!\\p{Ll})\\p{L}*[ :.]'
  ].join('|')})`,
  'u'
)
/** … and the verb a list never has. */
const HAS_VERB = /^[^:]*(?<!\p{L})(?:jest|sa|mozna|moze|moga|nalezy|powinn\p{L}+|zostal\p{L}*|pochodz[ai]\p{L}*|\p{L}{3,}(?:owano|zono|iono|dzono|czono))(?!\p{L})/u

/** "Farsz: mięso, sól, pieprz", "W skórce: barwnik E 160a", "Farsz (30%): …", "papryka 4 %, zioła 1 %", "Posypka 1,4 % (pieprz, sól)": after sentences only this is a list again, or one with things every kitchen has. */
const LIST_AGAIN = /^[^:,.;]{3,60}(?::[^:,]*,[^:]*,|:[^.]*(?<!\p{L})e ?\d{3}|\(\d[\d.,]* ?%\):|\d[\d.,]* ?%\)?,[^:,.;]{3,60}\d[\d.,]* ?%|\d[\d.,]* ?% ?\([^.]*,)/u
const STAPLES = /(?<=^|[,(;:]) *(?:sol|cukier|woda|mleko|syrop \p{L}+|serwatka|(?:olej|tluszcz|maka|skrobia|bialk[oa]) [^,(;]*)(?= *(?:[,(;]|$))/gu
const hasStaples = (plain: string) => (plain.match(STAPLES)?.length ?? 0) > 2

const isSentence = (plain: string) => THE_PRODUCT.test(plain) || BEGINS_ONE.test(plain) || (HAS_VERB.test(plain) && !hasStaples(plain))

/** Behind the last comma: "…, ze 145 g mięsa wyprodukowano 100 g produktu", "…, nadzienie mleczne zawiera 7 % odtłuszczonego mleka", "…, symbol użytego oleju (S, R) w okienku", "…, cukier, kakao: ilość w bilansie masy …". */
const LAST_WORDS = /^(?:(?:ze? )?\d+ ?g [^,;:]*(?:uzyt|zuzyt|wyprodukowan|wytworzon|otrzyman|sporzadzon|uzyskan)[^,;:.]*(?=\.|$)|[^,.:;(%]{3,40} zawiera(?:ja)? \d[\d.,]* ?%[^,;:.(]*(?=\.|$)|symbol \p{L}+ ole|[^.:;(]{3,60}: ilosc w bilans)/u

/** "Salami Milano - mięso wieprzowe 96 %, sól": a list under its name, with a dash for the colon. */
const UNDER_A_NAME = /^\s*[^,:;.()\d]{3,40} [-–] (?=[^,;]*,)/u

/** How deep in brackets each sign stands. A bracket that is never closed does not count. */
function depthsOf(plain: string): number[] {
  const open: number[] = []
  const paired = new Set<number>()
  for (let at = 0; at < plain.length; at++) {
    if (OPEN.includes(plain[at]!)) open.push(at)
    else if (CLOSE.includes(plain[at]!) && open.length > 0) paired.add(open.pop()!).add(at)
  }
  const depths: number[] = []
  let depth = 0
  for (let at = 0; at < plain.length; at++) {
    if (paired.has(at) && CLOSE.includes(plain[at]!)) depth--
    depths.push(depth)
    if (paired.has(at) && OPEN.includes(plain[at]!)) depth++
  }
  return depths
}

/** The marks that open a note, not those that stand by a thing. */
function notesIn(plain: string): Map<number, Mark> {
  const marks = marksIn(plain)
  /** "mleko*" and "mleko *," stand by a thing; "* z upraw" and ". *z upraw" may begin a note. */
  const opens = ({ from, to }: Mark) =>
    (/[\s([{.,;:/|•–-]/.test(plain[from - 1] ?? ' ') && /^[\s=:–-]*["„(]?[\p{L}\d%]/u.test(plain.slice(to)) && !/^ *\d[\d.,]* ?%\s*[,;]/.test(plain.slice(to))) ||
    // "…)* % - zawartość w wyrobie gotowym", "%* - zawartość …"
    /^[\s%=:–-]+zawartosc w /.test(plain.slice(to))
  const notes = new Map<number, Mark>()
  for (const mark of marks) {
    if (!opens(mark)) continue
    const alike = marks.filter(({ sign }) => bareSign(sign) === bareSign(mark.sign))
    const isLast = !alike.some((other) => other.from > mark.from && opens(other))
    const begins = /(?:^|[.\n(/!]|[%)] ?)\s*$/.test(plain.slice(0, mark.from))
    // Behind a full stop one that nothing points to is a note all the same: "**Ryba świeża lub ryba rozmrożona, …".
    const isAlone = alike.length === 1 && /[.!\n]\s*$/.test(plain.slice(0, mark.from))
    const isNote = A_NOTE.test(plain.slice(mark.to))
      ? isLast || begins
      : isLast && (isAlone || notes.size > 0 || (alike.length > 1 && (begins || alike.every((other) => other === mark || !opens(other)))))
    if (isNote) notes.set(mark.from, mark)
  }
  return notes
}

export interface Clause {
  text: Print
  is: 'list' | 'note' | 'sentence'
  /** The mark of a note. */
  sign: string
}

/** The text cut into the list, the notes under it and the sentences around, in their order. */
function clausesIn(text: Print): Clause[] {
  const { plain, shown } = text
  const depths = depthsOf(plain)
  // In a text all in capitals a capital begins nothing.
  const isLoud = (shown.match(/\p{Lu}/gu)?.length ?? 0) > (shown.match(/\p{L}/gu)?.length ?? 0) * 0.6
  const isCapital = (at: number) => /\p{Lu}/u.test(shown[at] ?? '')
  const notes = notesIn(plain)
  /** "*Zawartość laktozy …": the first word of a note begins nothing else. */
  const isNoted = (at: number) => [...notes.values()].some(({ to }) => to <= at && !/[\p{L}\d]/u.test(plain.slice(to, at)))
  const starts = new Set<number>([0])
  for (const [at] of notes) if (depths[at] === 0) starts.add(at)
  for (let at = 1; at < plain.length; at++) {
    if (depths[at] !== 0) continue
    const sign = plain[at]!
    const next = plain[at + 1] === ' ' ? at + 2 : at + 1
    if (sign === '\n') starts.add(at + 1)
    else if ('.!'.includes(sign) && (isCapital(next) || (next > at + 1 && /[\d"„]/.test(plain[next] ?? '')))) {
      const before = plain.slice(Math.max(0, at - 16), at)
      if (sign === '!' || !SHORTENED.test(before) || /(?<!\p{L})wit(?:amin\p{L}*|\.) ?\p{L}$/u.test(before)) starts.add(next)
    } else if (sign === '.' && plain[at + 1] === ',') {
      // "Najlepiej smakuje schłodzone., olej słonecznikowy, …"
      starts.add(at + 2)
    } else if (/[\p{L}\d]/u.test(sign) && /[^\p{L}\d]/u.test(plain[at - 1]!) && !/^\d[.,]\d/.test(plain.slice(at - 2, at + 1)) && !isNoted(at)) {
      const rest = plain.slice(at, at + 90)
      const isFresh = /[,;.\n]\s*$/.test(plain.slice(Math.max(0, at - 4), at)) || (!isLoud && isCapital(at) && !isCapital(at + 1))
      const may = MAY_CONTAIN.exec(rest)
      const opens = may?.index === 0 ? may : isFresh ? LAST_WORDS.exec(plain.slice(at)) : null
      if (opens || (isFresh && ENDS.test(rest)) || (isFresh && !isLoud && isCapital(at) && (THE_PRODUCT.test(rest) || rest.startsWith('zawartosc ')))) starts.add(at)
      // Nothing begins within these words again.
      if (opens) at += opens[0].length - 1
    }
  }

  const cuts = [...starts].sort((a, b) => a - b)
  const clauses = cuts.map((from, i): Clause => {
    const note = notes.get(from)
    const clause = cut(text, note?.to ?? from, cuts[i + 1])
    return { text: clause, is: note ? 'note' : isSentence(clause.plain.trimStart()) ? 'sentence' : 'list', sign: note?.sign ?? '' }
  }).filter(({ text: clause }) => !isEmpty(clause))

  // "Salami Milano - mięso wieprzowe 96 %, sól. Salami Napoli - mięso wieprzowe 96 %, sól.": several lists, each under its name.
  const headed = clauses.filter(({ is, text: { plain: words } }) => is === 'list' && UNDER_A_NAME.test(words))
  if (headed.length > 1) {
    for (const clause of headed) {
      const { length } = UNDER_A_NAME.exec(clause.text.plain)![0]
      clause.text = glued([cut(clause.text, 0, length - 2), cut(clause.text, length)], ': ')
    }
  }

  // What reads like a sentence is the list all the same where there is no other: "Produkt z owoców: jabłka, gruszki".
  if (!clauses.some(({ is }) => is === 'list')) {
    const only = clauses.find(({ is, text: { plain: words } }) => is === 'sentence' && words.trimStart().search(MAY_CONTAIN) !== 0 && !/^\s*zawartosc/.test(words))
    if (only) only.is = 'list'
  }
  // Under the list stands no second one, unless it says so.
  let hasList = false
  let isUnder = false
  for (const clause of clauses) {
    if (isUnder && clause.is === 'list' && !LIST_AGAIN.test(clause.text.plain.trimStart()) && !hasStaples(clause.text.plain)) clause.is = 'sentence'
    if (clause.is === 'list') hasList = true
    else isUnder = hasList
  }
  return clauses
}

/** A note may stand in brackets inside the list: "olej palmowy* (*certyfikowany), sól". */
const IN_BRACKETS = new RegExp(`[([]\\s*(${MARK.source})\\s*(\\p{L}[^()[\\]]*)[)\\]]`, 'gu')

/** "(Warzywa ogółem 55,3 %)" is of the whole dish, wherever it stands. */
const OF_ALL = /[([]?\s*((?:warzywa|owoce|jarzyny)(?: i \p{L}+)?:? (?:ogolem|lacznie):? ?\d[\d.,]* ?%)\s*[)\]]?/gu

/** "Konserwa rybna. Składniki ryba 38 %, woda", but not "Składniki mleka 19 %". */
const NO_COLON = /(?<=(?:^|[.\n])\s*)skladniki? (?!mineraln|pochodz|mleka|kakao|ekolog|rolnictw|zalew|aktywn|naturaln|suszon|ze? |we? )(?=\p{L})/u

/** "ser (mleko, sól) KETCHUP W SASZETCE Składniki: woda, …": a kit prints a list for every bag, each under its name. A bracket with a list is no part of a name. */
const HEADED = new RegExp(`(?:^|[.,;)\\]\\n])\\s*((?:[^.,;()[\\]\\n]|\\([^(),;]*\\)){3,60}?)[\\s.:–-]*${SAYS.source}`, 'gu')

export function clausesOf(text: string): Clause[] {
  let print = printOf(text)
  const clauses: Clause[] = []
  for (const { index, 0: { length }, 1: sign, 2: words } of print.plain.matchAll(IN_BRACKETS)) {
    const from = index + length - 1 - words!.length
    clauses.push({ text: cut(print, from, from + words!.length), is: 'note', sign: sign! })
  }
  if (clauses.length > 0) print = swap(print, IN_BRACKETS)
  const under = [...print.plain.matchAll(OF_ALL)].map(({ index, 0: whole, 1: words }): Clause => {
    const from = index + whole.indexOf(words!)
    return { text: cut(print, from, from + words!.length), is: 'sentence', sign: '' }
  })
  if (under.length > 0) print = swap(print, OF_ALL)

  const says = SAYS.exec(print.plain) ?? NO_COLON.exec(print.plain)
  if (says) {
    const before = cut(print, 0, says.index)
    if (!hasStaples(before.plain)) {
      // What stands before the word tells of the product.
      if (!isEmpty(before)) clauses.unshift({ text: before, is: 'sentence', sign: '' })
      print = cut(print, says.index + says[0].length)
    }
    const heads = [...print.plain.matchAll(HEADED)]
    if (heads.length > 0) {
      const parts: Print[] = []
      let from = 0
      for (const { index, 0: whole, 1: head } of heads) {
        const at = index + whole.indexOf(head!)
        parts.push(cut(print, from, at), { shown: '\n', plain: '\n' }, cut(print, at, at + head!.length), { shown: ': ', plain: ': ' })
        from = index + whole.length
      }
      print = glued([...parts, cut(print, from)], '')
    }
    print = swap(print, new RegExp(SAYS.source, 'g'), '\n')
  }
  return [...clauses.filter(({ is }) => is === 'sentence'), ...clausesIn(print), ...under, ...clauses.filter(({ is }) => is === 'note')]
}
