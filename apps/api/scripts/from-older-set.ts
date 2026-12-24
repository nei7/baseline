/**
 * What is unknown of a food of USDA, from one like it. Each food of Foundation Foods was measured
 * anew, but not for everything: carrots have no vitamin A there, and half of the foods no sugars
 * and no fibre. SR Legacy has most of it for the same food, under the same number. For those that
 * are only in the newer set, and for a few that neither has everything of, the nearest food is
 * named here: all were looked through on 2026-12-24.
 *
 * The fibre is by the older method on purpose. The newer one (AOAC 2011.25) counts the starch of
 * raw potatoes as fibre, 13.8 g in 100 g, and boiling turns nearly all of that into plain starch.
 */
import type { Amounts } from './without-additions'

/** The nearest foods of SR Legacy, the first one first: what that has not is taken from the next. */
const NEAREST: Record<string, string[]> = {
  // ---- drinks
  100276: ['14091'], 100275: ['16120'], 100266: ['9135'], 100267: ['9404', '9128'], 12118: ['12117'],
  // ---- fish and seafood
  100412: ['15002'], 100406: ['15019'], 100328: ['15015'], 100324: ['15085'], 100326: ['15261'], 100407: ['15036'], 100402: ['15110'], 100413: ['15127'],
  15266: ['15065'], 100327: ['15149'], 100411: ['15147'], 100408: ['15172'], 100403: ['15175'],
  // ---- meat
  100308: ['13811'], 100309: ['13065'], 100306: ['13853', '13905'], 100307: ['13894'], 100377: ['23340'], 100378: ['23337'], 100379: ['23584'], 100376: ['17330'],
  100304: ['5062'], 100375: ['5057'], 100372: ['5066'], 100305: ['5096', '5071'], 100373: ['5091'], 100374: ['5100'],
  100381: ['10005'], 100380: ['10036'], 100302: ['10062'], 100303: ['10218'], 10896: ['10862'], 10219: ['10972'],
  7129: ['7028'], 100422: ['7028'], 100423: ['7961'], 100421: ['7081'], 100424: ['7072'], 100173: ['7019'],
  // ---- cheese and yoghurt
  100296: ['1025'], 100298: ['1035'], 100295: ['1118'],
  // ---- vegetables; tinned tomatoes not by 11531, with fifteen times the vitamin B1 of all the others
  100346: ['11959'], 100347: ['11011'], 100350: ['11167'], 100263: ['11987'], 100252: ['11282'], 100253: ['11282'], 100255: ['11282'], 100320: ['11308'],
  11951: ['11821'], 100278: ['11951', '11821'], 100397: ['11979'], 100283: ['11353'], 100284: ['11355'], 100285: ['11352'], 100286: ['11507'], 100400: ['11429'],
  100260: ['11457'], 100385: ['11422'], 100331: ['11477'], 100332: ['11467'], 9533: ['9195'], 11966: ['11935'],
  100345: ['11547'], 100342: ['11549'], 100193: ['11693'], 100341: ['11693'], 100261: ['11529'], 100147: ['11529'], 11956: ['11955'],
  // ---- fruit
  9500: ['9003'], 9502: ['9003'], 9503: ['9003'], 9504: ['9003'], 9412: ['9252'], 9415: ['9252'],
  100348: ['9038'], 100254: ['9040'], 100279: ['9132'], 100280: ['9132'], 100357: ['9148'], 100358: ['9218'], 100359: ['9176'], 100360: ['9176'], 100363: ['9279'],
  // ---- pulses: of those in tins, what nobody measured in tins is of boiled ones
  100310: ['16049'], 100311: ['16056'], 100312: ['16069'], 16019: ['16042'], 16144: ['16069'], 16426: ['16427'],
  100314: ['16015'], 100316: ['16326'], 100323: ['16326'], 100315: ['16039'], 100318: ['16145', '16033'], 100319: ['16145', '16033'], 100321: ['16146', '16043'], 100317: ['16359', '16057'], 100416: ['16103'],
  // ---- grain; semolina and couscous by pasta, which is made of nothing else
  100352: ['20140'], 100268: ['20481'], 100251: ['20018'], 100269: ['20466', '20420'], 100270: ['20466', '20420'], 20028: ['20420'], 100274: ['8120'], 100282: ['8120'], 20038: ['8120'],
  20008: ['20011'], 20009: ['20011'], 20031: ['20647'], 20035: ['20137'], 100288: ['20035', '20137'], 100290: ['20065'],
  100419: ['20420'], 100420: ['20124', '20125'], 100349: ['20036'], 100364: ['20036'], 20090: ['20036'], 100445: ['20061'],
  // ---- nuts and seeds
  100273: ['12062'], 100292: ['12100', '12099'], 100294: ['12078'], 100271: ['12166'], 12151: ['12152']
}

const [FAT, WATER] = ['204', '255'] as const
const CARBS = ['205', '205.2']
/** What there is more of with more fat, and with more carbohydrate; the rest goes with everything but the water. Each is one thing under all of its numbers. */
const IN_FAT = [['606'], ['645'], ['646']]
const IN_CARBS = [['291'], ['269', '269.3']]
const IN_THE_REST = [
  ['301'], ['303'], ['304'], ['305'], ['306'], ['307'], ['309'], ['312'], ['315'], ['317'],
  ['320'], ['401'], ['328'], ['323'], ['430'], ['404'], ['405'], ['406'], ['410'], ['415'], ['435', '417'], ['418'], ['601']
]

const amountOf = (amounts: Amounts, numbers: readonly string[]) => numbers.map((number) => amounts.get(number)).find((amount) => amount !== undefined)

/** The amounts of a food, with what is unknown of it from SR Legacy. `of`: the amounts of a food there, if it has it. */
export function withOlder(ndb: string, amounts: Amounts, of: (ndb: string) => Amounts | undefined): Amounts {
  const next = new Map(amounts)
  const [fat, carbs] = [amounts.get(FAT), amountOf(amounts, CARBS)]
  const dry = (one: Amounts) => (one.has(WATER) ? 100 - one.get(WATER)! : undefined)
  const fill = (numbers: readonly string[], amount: number | undefined, most = Infinity) => {
    if (amount !== undefined && amountOf(next, numbers) === undefined) next.set(numbers[0]!, Math.min(amount, most))
  }

  for (const nearest of [ndb, ...(NEAREST[ndb] ?? [])]) {
    const theirs = of(nearest)
    if (!theirs) continue
    const by = (here: number | undefined, there: number | undefined) => (here !== undefined && there ? here / there : 1)
    const parts = [
      [IN_FAT, by(fat, theirs.get(FAT)), fat],
      [IN_CARBS, by(carbs, amountOf(theirs, CARBS)), carbs],
      [IN_THE_REST, by(dry(amounts), dry(theirs)), undefined]
    ] as const
    for (const [things, share, most] of parts) {
      for (const numbers of things) {
        const amount = amountOf(theirs, numbers)
        if (amount !== undefined) fill(numbers, amount * share, most)
      }
    }
  }
  // Nobody measures the sugars of what has no carbohydrate, or the kinds of fat of what has none.
  if (fat === 0) for (const numbers of IN_FAT) fill(numbers, 0)
  if (carbs !== undefined && carbs <= 0) for (const numbers of IN_CARBS) fill(numbers, 0)
  return next
}
