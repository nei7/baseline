/**
 * The words of ingredient lists and what they tell: what an additive is there for, what is only said of
 * a thing, which names open a list of their own, where one thing ends and the next begins. They read
 * small letters without Polish signs, unless they say "as printed".
 *
 * They were put together over 8900 real lists (Biedronka, Lidl, Open Food Facts). Any change here moves
 * many of them, so compare what all of them give before and after.
 */
import { named } from './ingredient-names'
import { NOT_A_SHARE } from './ingredient-text'
import { normaliseText } from './text'

// ---- roles --------------------------------------------------------------------------------------

/** What an additive is there for: the classes of annex VII, part C of regulation (EU) No 1169/2011, and how labels vary them. */
export const ROLE = new RegExp(
  `(?<!\\p{L})(?:(?:naturaln|roslinn|sztuczn|syntetyczn|inn|dodatkow)\\p{L}* )*(?:${[
    'substan\\p{L}* (?:\\p{L}+[aq]c[aey]?[aey] (?:i|oraz) )?\\p{L}+[aq]c[aey](?: (?:wilgo\\p{L}*|kwasowosc|zapach|smak(?: i (?:zapach|aromat))?))?',
    'sro?d(?:ek|ki) (?:\\p{L}+[aq]c[yeia]+|antyplesniow\\p{L}+|do (?:przetwarzania|obrobki|ulepszania|traktowania) maki|do \\p{L}+ania)',
    '(?<!acidity )regulator[ya]?(?: kwas\\p{L}*)?|przeciwutleniacz\\p{L}{0,2}|antyoksydant\\p{L}?|barwnik\\p{L}?|emulgator\\p{L}?|sol\\p{L}? emulgujac\\p{L}|wzmacniacz\\p{L}{0,3}(?: smaku(?: i (?:zapachu|aromatu))?)?',
    'stabilizator\\p{L}?|konserwant\\p{L}?|zagestnik\\p{L}?|zageszczacz\\p{L}?|slodzik\\p{L}?|spulchniacz\\p{L}?|polepszacz\\p{L}?(?: maki)?|nosnik\\p{L}?|sekwestrant\\p{L}?|gaz\\p{L}? (?:nosn\\p{L}+|pakujac\\p{L}+|do pakowania)'
  ].join('|')})(?!\\p{L})`,
  'u'
)
/** These name the thing itself where nothing more is said, and are a role only before a colon or a bracket. */
export const ALSO_A_ROLE = /^(?:(?:naturaln|inn)\p{L}* )*(?:kwasy?|enzymy?|(?:naturaln\p{L}* )?aromat\p{L}{0,2}(?: naturaln\p{L}+)?|substanc\p{L}+ wzbogacajac\p{L})$/u
/** Words that only make a role closer: "barwniki naturalne: …", "regulator kwasowości i stabilizator: …", "barwnik osłonki: …". */
export const CLOSER_ROLE = /^\s*(?:(?:naturaln|roslinn|sztuczn|inn|oslon)\p{L}*|pochodzenia \p{L}+|(?:i|oraz|\/) .*)\s*$/u
/** "stabilizatory: E 450, E 451": a role in the plural goes on after the comma. */
export const SEVERAL = /^(?:(?:naturaln|roslinn|sztuczn|syntetyczn|inn|dodatkow)\p{L}* )*\p{L}+[yie](?: |$)/u

// ---- what is only said of a thing ----------------------------------------------------------------

/** What is said of a thing without being a part of it: where it is from, what it holds, how much of it there is. */
const SAID = new RegExp(
  `^(?:${[
    'ze?|we?|bez|do|od|na|po|przed|dla|przez|pod|wedlug|zgodnie|jako|lacznie|wlacznie|typ|kraj|region|(?:co )?odpowiada|(?:pod)?obszar|miejsce|za pomoca|narzedzi\\p{L}* polow\\p{L}*|kat|klasa|marka|min|minimum|max|maks|ok|okolo|co najmniej|nie mniej|ilosc|razem|ogolem|stosunek|patrz|numer|nr|kod|farba|kwasowosci|ryba (?:swieza|(?:roz)?mrozona)',
    '(?:moze|moga) miec|(?:zawarto|zawiera|pochodz|uzyt|zuzyt|wyprodukowan|wytworzon|otrzyman|uzyskan|wyhodowan|hodowlan|polawian|zlowion|uprawian|odmian|gatun|rainforest)\\p{L}*|\\d+ jaj\\p{L}* na',
    'chronion\\p{L}* (?:oznaczen|nazw)\\p{L}*|certyfikowan\\p{L}*(?: (?:przez|rainforest|upraw\\p{L}*))?(?=$)',
    // "157 g mięsa na 100 g produktu", "10⁸ jtk/g"
    '\\d+(?:[.,]\\d+)? ?(?:k?g|ml|l|saszet\\p{L}*|x)|\\d.*jtk'
  ].join('|')})(?!\\p{L})`,
  'u'
)
/** How it was treated, in words that say nothing else. */
export const TREATED = new RegExp(
  `^(?:(?:nie|czesciowo|calkowicie|delikatnie|drobno|grubo|lekko|srednio|swiezo|wstepnie|dodatkowo|i|oraz|lub|(?:nie)?(?:${[
    'pasteryzowan|sterylizowan|homogenizowan|odtluszczon|odtworzon|zageszczon|skoncentrowan|(?:wy)?suszon|liofilizowan|(?:z|roz)?mielon|rozdrobnion|(?:po)?krojon|siekan|luskan|obran|drylowan|blanszowan|(?:u|pod)?gotowan|parzon|smazon|prazon',
    '(?:pod)?pieczon|grillowan|patroszon|wedzon|solon|marynowan|kwaszon|kiszon|(?:za|roz)?mrozon|chlodzon|swiez|surow|rafinowan|uwodornion|utwardzon|hydrolizowan|fermentowan|granulowan|sproszkowan|ekspandowan|preparowan|panierowan|instant|bezglutenow|pelnoziarnist|razow|ekologiczn|mlod',
    'kandyzowan|gazowan|sypk|plynn|jodowan|(?:o|d)?demineralizowan|modyfikowan|aromatyzowan|barwion|slodzon|tart|palon|ziarnist|peklowan|oczyszczon|rozpuszczon|dojrzewajac'
  ].join('|')})\\p{L}{0,3})(?: |$))+$`,
  'u'
)
/** "zawiera olej palmowy" between commas is a thing; "zawiera soję" is said of the one before. */
const CONTAINS_A_THING = /^zawiera(?:ja)? (?!mlek|laktoz|soj|gluten|pszen|jaj|siarczyn|jeczmie|orze|seler|gorczyc|ryb|zrodlo|naturaln|alergen|bialk|\d)/
/** "(zawiera: mąka pszenna, woda, sól)" lists the parts, "(zawiera: seler, soję)" what one may be allergic to. */
export const CONTAINS = /^\s*zawiera(?:ja)?(?:\s*:| (?=emulgator|przeciwutleniacz|barwnik|stabilizator|regulator|wzmacniacz|substancj))\s*/
/** "(zawierają gorczycę, seler)", with no list after a colon, is said of the thing. */
export const ONLY_CONTAINS = /^\s*(?:zawiera(?:ja)? (?!emulgator|przeciwutleniacz|barwnik|stabilizator|regulator|wzmacniacz|substancj)|contains? )[^:([{%]*$/
export const ALLERGEN = /^(?:mlek|laktoz|soj|gluten|pszenic|jaj|siarczyn|jeczmien|orze|seler|gorczyc|ryb|skorupiak|mieczak|lubin|sezam|zboz|dwutlenek siarki)/
/** "olej roślinny (patrz nadruk: S - sojowy, R - rzepakowy)" */
export const SEE = /^\s*(?:patrz|zob\p{L}*)(?!\p{L})/u
/** "aromaty (z pszenicą, selerem)", "lecytyny (z rzepaku, słonecznika)": with what and of what it is made. */
export const WITH = /(?:ą|em|ami|ym|im)$|^(?:ze? )?(?:mleka|soi|rzepaku|słonecznika|kukurydzy|pszenicy|żyta|jęczmienia|owsa|marchwi|hibiskusa)$/iu
/** What something is made of, not where it grew. */
const FROM = /^ze? (?!(?:upraw|rolnictw|gospodarstw|certyf|zrownowaz|ekolog|chow|hodowl|polow|kraj|pol|unii|dodat|dodan|zawart|uzyci|procesu)\p{L}*|ue(?!\p{L}))\p{L}/u
/** Fats with names of their own among the oils: "palmowy, shea, kokosowy". */
export const A_FAT = /^(?:maslo )?(?:shea|illipe|sal|kokum|mango|karite)(?!\p{L})/u
/**
 * "błonniki (bambusowy, z babki płesznik, ziemniaczany)", "oleje roślinne: kokosowy, shea, z nasion palmowych", "mąka (pszenna typu 0, z pszenicy
 * twardej)": one more of the fibres, of the oils, of the flours. "Śmietana" and "inulina" only sound like such words.
 */
export function isOneMore(before: string, plain: string): boolean {
  const word = before.replace(/ typu? \d+$/, '')
  return (FROM.test(plain) && ADJECTIVE.test(word) && !TREATED.test(word) && !/^smietan|[iy]n[yiae]$/.test(word)) || (/^z (?:nasion|ziaren|ziarna|pestek|jader) /.test(plain) && A_FAT.test(before))
}
/** In brackets one word says what a thing is of, or in what form; between commas it is a thing. */
export const OF_WHAT = new RegExp(
  `^(?:${[
    'przecier|puree|pulpa|kawalki|plastry|mlek[oa](?: w?lacznie z laktoza)?|laktoz[aey]|soj[aei]|soi|gluten\\p{L}*(?: pszenny)?|pszenic[aey]|zyt[oa]|jeczmie\\p{L}+|owies|owsa|orkisz\\p{L}*|zboz[ae]|jaj[aeko]*|ryb[ay]|orzechy?|orzechy ziemne|orzeszki (?:ziemne|arachidowe)|gorczyc[ay]|seler\\p{L}?|sezam\\p{L}?|skorupiaki|mieczaki|lubin\\p{L}?|siarczyny|rzepak\\p{L}?|kukurydz[ay]|slonecznik\\p{L}?|palma|shea|kokos|oslonka'
  ].join('|')})$`,
  'u'
)
/** From where, how much, by which letter on the pack: never a part. */
export const FROM_WHERE = new RegExp(
  `^(?:${[
    // "FAO 27.IIId"
    'i{2,3}[a-d]?|ue|eu|unia europejska|spoza ue|ue ?(?:i|/|/i|lub) ?spoza ue|europa|polska|norwegia|niemcy|wlochy|hiszpania|francja|holandia|grecja|turcja|chiny|ukraina|dania|islandia|austria|wegry|peru|chile|maroko|argentyna|brazylia|usa|kanada|rolnictwo ue|fao.*|pacyfik.*|atlantyk.*|baltyk.*',
    // "10⁸ jtk/g", "20 mg/100 ml", "BB-12", "R"
    '\\d[\\d.,x ⁰¹²³⁴⁵⁶⁷⁸⁹^]*(?: ?(?:mg|g|kg|ml|l|µg|kj|kcal|jtk|jednostek|miliard\\p{L}*|szt)(?!\\p{L}).*)?|\\p{L}{1,4}[ -]?\\d[\\p{L}\\d -]*|\\p{L}'
  ].join('|')})$`,
  'u'
)
/** "Salmo salar": a species by its Latin name, which no Polish "Mąka żytnia" is. In small letters only those that labels name. */
const SPECIES = /^(?:salmo|salvia|clupea|gadus|thunnus|euthynn?u+s|katsuwonus|scomber|sprattus|oncorhynchus|theragra|merluccius|triticum)(?: \p{L}|$)/u
export const isLatin = (name: string) =>
  SPECIES.test(normaliseText(name)) ||
  (/^\p{Lu}\p{Ll}+(?:us|is|um|a|o|es|er|ax|ix|on|os|ys|ops) \p{Ll}+(?:us|is|um|a|i|ae|es|er|or|ex|ens|iss|[ai]le|are)(?: (?:\p{Ll}+|\p{L}\.?))?$/u.test(name) && !/(?:ow|sk|czn|nn)a$/.test(normaliseText(name)))

/** "galaktooligosacharydy (GOS)", "2'-fukozylolaktoza (2'-FL)" */
export const SHORT_NAME = /^(?:\d['’]-)?\p{Lu}{2,4}(?:\/\p{Lu}{2,4})?$/u

/** Where words stand: the first of a list say nothing of a thing before them, those in brackets speak of their head, or of what stands before them there. */
export type Place = 'first' | 'between' | 'inside' | 'amid'

export const isSaid = (plain: string, place: Place) => place !== 'first' && (TREATED.test(plain) || (SAID.test(plain) && (place !== 'between' || !CONTAINS_A_THING.test(plain))))

// ---- shares --------------------------------------------------------------------------------------

/** How fat it is, but "kakao o obniżonej zawartości tłuszczu 3 %" gives a share all the same. */
export const FAT = new RegExp(`(?<!(?:obnizon|zmniejszon|nisk)\\p{L}+ (?:zawartosci )?)(?:(?:o )?zawartosci? )?(?:${NOT_A_SHARE.source})`, 'u')
/** A share, and what may stand before it: "min. 80 %", "10-12 %". The first group is there where nothing does. */
export const SHARE = /(?<![\d.,])(?:(?:(?<!\p{L})(?:min|max|maks|ok)\.?|(?<!\p{L})(?:minimum|co najmniej|nie mniej niz|okolo|ponad|do)|<|>|~)\s*\d{1,3}(?:[.,]\d+)?|\d{1,3}(?:[.,]\d+)?\s*[-–/]\s*\d{1,3}(?:[.,]\d+)?|(\d{1,3}(?:[.,]\d+)?))\s*%/u

/** "ziele mięty pieprzowej 2,16 g": how much of it there is, on the packs of supplements. Not in "wartość odżywcza w 100 g". */
export const AMOUNT = /(?<=\p{L}{3}\S* )(?<!(?:per|pro) )\d[\d.,]* ?(?:mg|µg|μg|mcg|g)$/u

/** "maliny 50 % w sosie" says what the share is of; "mleko 5 % w proszku" is milk powder. */
export const IN_WHAT = /^\s*-?w (?!(?:proszku|platkach|kawalkach|plastrach|kostce|tym|zmienn\p{L}*|roznych)(?!\p{L}))[^([{)\]},;:%\d]+/u

/** In what shares the things of a group are mixed is said of them all. */
export const PROPORTIONS = /(?<!\p{L})(?:w|o) (?:zmienn|roznych|dowoln)\p{L}* proporcj\p{L}*(?: wagow\p{L}*)?/u

// ---- names that open a list of their own ----------------------------------------------------------

/** A name that stands for many things: what follows in brackets are these, even if it is one word. */
export const COLLECTIVE = /(?<!\p{L})(?:przypraw|ziol|warzyw|owoce|orzechy|zboza|ziarna|nasiona|maki|oleje|tluszcze|mieszan|dodatk|bakali|alergen)/u

export const ADJECTIVE = /^\p{L}+(?:ow|sk|ck|dzk|n|cz|sz|st)i?[yiae]$/u

/** Two adjectives of one form: "skrobia (kukurydziana)" says which one, "oleje roślinne (palmowy)" names a member. */
export function sameForm(name: string, word: string): boolean {
  if (!/^\p{L}+(?:ow|sk|ck|dzk|n|cz|sz|z|l|t)[yiae]$/u.test(word)) return false
  const last = name.at(-1) ?? ''
  return /[yi]$/.test(word) ? !/[aeou]/.test(last) : word.endsWith('a') ? last === 'a' : /[eoyi]/.test(last)
}

/** A compound of its own rather than a sort of things: its list goes on until the next one. */
export const A_SECTION = /(?<!\p{L})(?:mieszank|mix|premiks|ciast|farsz|nadzien|sos(?!n)|polew|zalew|krem|panier|makaron|klusk|pyz|pierog|posypk|spod|wafel|wafl|herbatnik|biszkopt|warstw|glazur|lukier|dressing|dip|marynat|kapsulk|otoczk|torebk|saszetk|kotlet|kielbas|burger|bulk|drazetk|cukierk|galaretk|pralin|jogurt|serek|piank|zabielacz|skladniki)/u
/** Things of one sort: "przyprawy: pieprz, czosnek", "przeciery z: marchwi, selera". What does not look like one of them ends the list. */
export const A_SORT = /(?<!\p{L})(?:(?:olej|tluszcz)(?: \p{L}+)? roslinn\p{L}+|maka|chmiele|warzywa|jarzyny|owoce|przyprawy|ziola|nasiona|orzechy|bakalie|oleje|tluszcze|soki|przeciery|koncentraty|ekstrakty|wyciagi|syropy|cukry|maki|zboza|ziarna|platki|kawalki|grzyby|sery|bialka|dodatki|skladniki|witaminy|mineraly|enzymy|kultury|bakterie|preparaty|premiksy)(?!\p{L})/u
/** "osłonka jadalna": the casing of a sausage, and what it is made with. */
export const A_CASING = /^oslonk/
/** What can be no spice, no juice and no vegetable, and is food whatever it was added for. */
export const A_STAPLE = /^(?:woda|cukier|sol|olej|oliwa|tluszcz|skrobia|maka|syrop|glukoza|fruktoza|dekstroza|laktoza|maltodekstryna|bialk[oa]|mleko|serwatka|ocet|drozdze|zelatyna|gluten|blonnik|smietan\p{L}*|maslo|jaj[ao]|mieso|miod|ekstrakt drozdz\p{L}*)(?!\p{L})/u
/** Where a bracket after a role is never closed, the role ends with the first of these: "emulgator (lecytyny (z soi), sól, …". */
export const NO_ADDITIVE = /^(?:woda|cukier|sol(?: morska| jodowana| kuchenna| spozywcza)?$|olej|oliwa|tluszcz|maka|mleko|serwatka|drozdze|syrop|smietan|maslo|jaj[ao]|mieso)(?!\p{L})/u
/** Names of roles that are sold as mixtures. */
export const A_MIXTURE = /polepsz|^srodki? (?:do |wypiek|nabl)/

// ---- where one thing ends and the next begins -----------------------------------------------------

/** Behind a bracket these begin the next thing: their form belongs to no word before it. */
export const BEGINS_NEXT = /^ ?(?:(?:odtluszczon|naturaln|bezwodn|slodk|suszon|zageszczon(?=\p{L}* (?:sok|przecier|koncentrat|mleko|serwatka)))\p{L}* )?(?:sok|przecier|koncentrat|koperek|woda|cukier|sol|olej|tluszcz|skrobia|maka|syrop|glukoza|dekstroza|laktoza|maltodekstryna|bialko|mleko|serwatka|smietanka|ocet|drozdze|zelatyna|gluten|blonnik|maslo|mieso|miod|aromaty?|ekstrakt|przyprawy|czosnek|cebula|papryka|marchew|ziemniaki|pieprz|rodzynki|chrupki|orzechy|truskawka|brzoskwinia|malina|wisnia|ser(?= \p{L}+[yi](?!\p{L}))|kakao(?= (?:w proszku|o obnizon)))(?!\p{L})/u
/** "8 % cebula 4 % czosnek": where the shares stand first, the next one begins the next thing, but not in "3 % ciastka z 21 % nadzieniem". */
export const UP_TO_NEXT_SHARE = /^\s*\d[\d.,]* ?% ?\p{L}[^\d%:]*\p{L}{3}(?= \d[\d.,]* ?% ?(?!we? )\p{L})/u
/** "awokado 2,6 % skrobia": where they stand behind, one ends the thing. */
export const UP_TO_SHARE = /^\s*(?!w tym )\p{L}[^\d%:]*[ –-]\d[\d.,]* ?%\**(?= )/u
/** Behind a share or a bracket: none of the words that join what follows to the thing. */
const UNJOINED = '(?!(?:w tym|ze?|we?|i|oraz|lub|do|bez|na|o|and|with|com|avec|tl\\p{L}*\\.?|zaw\\p{L}*\\.?|alk\\p{L}*\\.?|vol|kwasowosci|masy)(?!\\p{L}))\\p{L}{3}'
export const IS_UNJOINED = new RegExp(`^ ?${UNJOINED}`, 'u')
/** "przecier z jabłek 89 % przecier z malin 11 %": what has a share of its own is a thing of its own … */
export const HAS_ITS_SHARE = new RegExp(`^[)\\]}]* ?${UNJOINED}[^\\d%:,;()[\\]]*[ (–-]\\d[\\d.,]* ?%`, 'u')
/** … and so has what has a list of its own: "ciasto [mąka, woda] nadzienie (30 %) [cukier, kakao]". */
export const HAS_ITS_LIST = new RegExp(`^ ?${UNJOINED}[^,;:()[\\]]*(?:[([][\\d., ]*%[)\\]] ?)?[([][^()[\\]]*,`, 'u')
export const isNoun = (word: string) => /^\p{L}{3,}$/u.test(word) && !ADJECTIVE.test(word) && !TREATED.test(word)
/** "mąka pszenna", "mleko w proszku": a name with nothing left to say. */
export const isWhole = (plain: string) =>
  named(plain) !== null ||
  (!/ (?:i|oraz|lub|albo)(?!\p{L})/u.test(plain) &&
    /^(?:woda|cukier|sol|olej|tluszcz|skrobia|maka|syrop|glukoza|dekstroza|laktoza|maltodekstryna|bialko|mleko|serwatka|smietanka|ocet|drozdze|zelatyna|blonnik|maslo|miod|aromaty?|skladniki mineralne|herbata|pszenica|cebula|marchew|ziemniaki|kalafior|morela)(?!\p{L})/u.test(plain) &&
    plain.replace(/ (?:w proszku|cukru inwertowanego|(?:ze?|bez|o smaku) \p{L}+)/gu, '').split(' ').slice(1).every((word) => ADJECTIVE.test(word) || TREATED.test(word)))

/** Words whose form says that they belong to one before them, and some that may as well be things of their own. */
const OF_IT = '(?:(?:czarn|czerwon|slodki)(?:ego|ej|ych) \\p{L}+|marchwi{1,2}|aronii|winogron|jablek|wisni|malin|truskawek|gruszek|porzeczek|pomaranczy|moreli|bananow|bzu|kartamusa|krokosza(?: barwierskiego)?|burak(?:a|ow)|dyni|cebuli|selera|spiruliny)'
const MAY_BE_OF_IT = `(?:${OF_IT}|cytryn\\p{L}?|jablka|rzodkiewki|papryki|limonki)`
/** "koncentraty z marchwi, aronii i winogron" is one thing. */
export const OF_SEVERAL = new RegExp(`(?<!\\p{L})(?:koncentrat|zageszczon|sok|ekstrakt|przecier|wyciag)\\p{L}* (?:\\p{L}+ ){0,5}?ze? ${MAY_BE_OF_IT}(?:, ${MAY_BE_OF_IT})* (?:i|oraz) ${MAY_BE_OF_IT}(?!\\p{L}| ?[([]? ?\\d)`, 'gu')

/** "boczek bez żeber, chrząstki i skóry": what is not in the thing must not become one. */
export const FREED_OF = /(?<!\p{L})bez (?:zeber|kosci|skory|osci)$/u
export const ALSO_FREED_OF = /^(?:zeber|kosci|skory|osci|chrzastki) i \p{L}+(?= ?[([]|$)/u
