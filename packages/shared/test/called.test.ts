import { describe, expect, it } from 'vitest'
import { type OfferUnit, areOfAKind, calledBy, chainOfShop, countWords, findable, fitOf, inCommon, isAnswer, isOfferFor, kindIn, plainWords, typedWords } from '../src'

const things = ['Łaciate masło ekstra 82%', 'Masło klarowane', 'Masło roślinne z oliwą', 'Bułka z masłem', 'Ser gouda w plastrach', 'Ser edamski', 'Mleko 2%'].map((name) => ({ category: name.startsWith('Bułka') ? 'baked' : 'dairy_eggs', called: calledBy(name) }))
const counts = countWords(things)
const [laciate, clarified, , roll, gouda, edam] = things.map(({ category, called }) => ({ called, kind: kindIn(category, called, counts) }))

describe('how things are called', () => {
  it('says apart what a thing is and what it has in it, and keeps how much fat it says it has', () => {
    const { words, itself } = calledBy('Bułka maślana z serem 30 %')
    expect([...itself]).toEqual(['bulk', 'maslan'])
    expect([...words]).toEqual(['bulk', 'maslan', 'serem', '30%'])
  })

  it('takes for the kind the word most names of the category begin with, as the first one may be a brand', () => {
    expect([laciate, clarified, gouda, roll].map((one) => one!.kind)).toEqual(['masl', 'masl', 'ser', 'bulk'])
    expect(kindIn('dairy_eggs', calledBy('2 l'), counts)).toBeNull()
  })

  it('finds of a kind what one is in what the other is called, not what is in it', () => {
    expect(areOfAKind(laciate!, clarified!)).toBe(true)
    expect(areOfAKind(gouda!, edam!)).toBe(true)
    expect(areOfAKind(laciate!, gouda!)).toBe(false)
    expect(areOfAKind(laciate!, roll!)).toBe(false)
  })

  it('counts a word the more, the fewer things have it', () => {
    const common = (a: string, b: string) => inCommon(calledBy(a), calledBy(b), counts)
    expect(common('Ser gouda', 'Ser gouda')).toBe(1)
    expect(common('Ser gouda', 'Gouda')).toBeGreaterThan(common('Ser gouda', 'Ser'))
    expect(common('Ser gouda', 'Mleko')).toBe(0)
  })
})

describe('what somebody typed', () => {
  const thing = (name: string, brand: string | null = null, amount: number | null = null, unit: OfferUnit | null = null) => findable({ names: [name], brand, chain: 'Lidl', amount, unit, loose: false })
  const finds = (typed: string, ...of: Parameters<typeof thing>) => isAnswer(thing(...of), typedWords(typed))

  it.each([
    ["Lay's Chipsy", 'lays chipsy'],
    ['M&M’s', 'mms'],
    ['Jabłko&mięta', 'jablko mieta'],
    ['Coca-Cola ZERO', 'coca cola zero'],
    ['Budyń Dr.Oetker (waniliowy)', 'budyn dr oetker waniliowy'],
    ['Woda 6 x 1,5 L.', 'woda 6x1.5l'],
    ['Mleko 3,2 % 500 ml', 'mleko 3.2% 500ml'],
    ['Jaja 10 sztuk', 'jaja 10szt'],
    ['Pasta 1:2, 5 lat', 'pasta 1 2 5 lat']
  ])('%s is %s in plain words', (written, plain) => expect(plainWords(written)).toBe(plain))

  it('is there in another form of the word, in the brand or the chain, and as the size', () => {
    expect(typedWords(' Ser  ŻÓŁTY 2% ')).toEqual([{ word: 'ser', stem: 'ser' }, { word: 'zolty', stem: 'zolt' }, { word: '2%', stem: null }])
    for (const [typed, name] of [['jajka', 'Jaja z wolnego wybiegu'], ['jogurty', 'Jogurt naturalny'], ['ogórek', 'Ogórki kiszone'], ['pomid', 'Pomidory'], ['coca-cola', 'Coca Cola Zero']] as const) expect(finds(typed, name)).toBe(true)
    expect(finds('masło', 'Bułka maślana')).toBe(false)
    expect(finds('lays lidl', 'Chipsy solone', "Lay's")).toBe(true)
    for (const typed of ['woda 1,5l', 'woda 1.5 l', 'woda 1500 ml']) expect(finds(typed, 'Woda niegazowana', null, 1500, 'ml')).toBe(true)
    expect(finds('woda 1 l', 'Woda niegazowana', null, 1500, 'ml')).toBe(false)
    expect(finds('jajka 10 szt.', 'Jaja klasa M', null, 10, 'piece')).toBe(true)
    // How much of what is weighed its price is for says nothing about a pack.
    expect(findable({ names: ['Jabłka'], brand: null, chain: 'Lidl', amount: 1000, unit: 'g', loose: true }).text).toBe('| jablka | lidl |')
  })

  it('is answered best by a name that says just that, then by its own words, by one that begins so, by a part of one, and in each first by what begins with it', () => {
    const words = typedWords('ser')
    expect(['Ser 1 kg', 'Ser gouda', 'Tosty ser szynka', 'Serek wiejski', 'Biały serek', 'Deser'].map((name) => fitOf(thing(name), words))).toEqual([0, 2, 3, 4, 5, 7])
    // The brand begins a name as well, wherever the shop has it.
    expect([thing('Skyr naturalny', 'Piątnica'), thing('Piątnica skyr naturalny')].map((one) => fitOf(one, typedWords('piątnica skyr')))).toEqual([2, 2])
    expect(fitOf(thing('Skyr', 'Piątnica'), typedWords('skyr piątnica'))).toBe(0)
    expect(fitOf(thing('Świeże jaja'), typedWords('jajka'))).toBe(0)
    expect(fitOf(thing('Coca-Cola'), typedWords('cola'))).toBe(3)
    // A number that was typed has to be there, but it is no name.
    expect([fitOf(thing('Mleko 2%'), typedWords('mleko 2%')), fitOf(thing('Sok 100%'), typedWords('100%'))]).toEqual([0, 3])
    expect(fitOf(thing('cokolwiek'), [])).toBe(0)
  })

  it('says nothing of the thing with how many are in a pack', () => {
    expect(isOfferFor('Jajka 10 szt.', 'Jaja klasa M')).toBe(true)
  })
})

describe('the chain of a shop', () => {
  it.each([
    ['Carrefour Express', 'Carrefour'],
    ['Carrefour', 'Carrefour'],
    ['Centre Commercial E.Leclerc', 'E.Leclerc'],
    ['Żabka Długa', 'Żabka'],
    ['PSS Społem Lux', 'Społem'],
    ['EUROSPAR', 'Spar'],
    ['Polomarket', 'POLOmarket'],
    // Not everything that begins like a chain is one of its shops.
    ['Dinozaur', 'Dinozaur'],
    ['U Zosi', 'U Zosi']
  ])('%s: %s', (shop, chain) => expect(chainOfShop(shop)).toBe(chain))
})
