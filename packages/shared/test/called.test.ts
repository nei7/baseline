import { describe, expect, it } from 'vitest'
import { areOfAKind, calledBy, chainOfShop, countWords, fitOf, inCommon, kindIn, typedWords } from '../src'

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
  it('is found best in a name that begins with it, then in one with it as a word, then in a part of a word', () => {
    expect(typedWords('  Ser  ŻÓŁTY ')).toEqual(['ser', 'zolty'])
    const words = typedWords('ser')
    expect(['ser gouda', 'serek wiejski', 'tosty ser szynka', 'deser'].map((name) => fitOf(name, words))).toEqual([0, 0, 1, 3])
    expect(fitOf('serwetki i chleb', typedWords('ser leb'))).toBe(2)
    expect(fitOf('cokolwiek', [])).toBe(0)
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
