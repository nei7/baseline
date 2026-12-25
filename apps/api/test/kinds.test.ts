/** What a shop writes beside a name, and what of it goes into the name. */
import { describe, expect, it } from 'vitest'
import { sizeIn, sized, toldApart, withKind } from '../src/products/kinds'
import { isOfSeveral } from '../src/products/maker-match'

describe('the words beside a name', () => {
  it.each([
    ['Bazylia', 'suszona', 'Bazylia suszona'],
    ['Ser gouda', 'w plastrach; Limit: 6 szt. na klienta', 'Ser gouda w plastrach'],
    ['Ser gouda', 'Limit: 6 szt. na klienta w kawałku', 'Ser gouda w kawałku'],
    ['Mąka tortowa', 'typ 450', 'Mąka tortowa typ 450'],
    ['Czekolada gorzka', '• 74% kakao\n• z Ekwadoru', 'Czekolada gorzka 74% kakao']
  ])('%s, %s: they tell which one it is', (name, beside, whole) => expect(withKind(name, beside)).toBe(whole))

  it.each([
    ['Pomidory', 'klasa I'],
    ['Udziec wołowy', 'doskonały do pieczenia'],
    ['Frytki', 'do przyrządzenia w piekarniku lub na patelni'],
    ['Makaron farfalle', 'z semoliny z pszenicy durum'],
    ['Kiełbasa', 'wieprzowa, wędzona, parzona'],
    ['Sok', 'wyciskany tego samego dnia, w którym trafia na półkę'],
    ['Masło', null]
  ])('%s, %s: they say nothing of that', (name, beside) => expect(withKind(name, beside)).toBe(name))

  it('say that there are several things under one name, so that nobody is told what is in one of them', () => {
    const several = [withKind('Sorbet', 'do wyboru: kokos lub marakuja'), withKind('Baton', 'różne rodzaje'), withKind('Ciastka', 'różne rodzaje: z żurawiną i orzechami włoskimi, z kawałkami białej czekolady, z rodzynkami oraz z karmelem')]
    expect(several).toEqual(['Sorbet (do wyboru: kokos lub marakuja)', 'Baton (różne rodzaje)', 'Ciastka (różne rodzaje)'])
    expect(several.every(isOfSeveral)).toBe(true)
  })

  it('tell apart what would else have one name', () => {
    const bar = (id: string, beside: string, size = '35 g') => ({ tile: { id, name: 'Baton orzechowy', brand: 'ORZESZEK', url: 'https://sklep.example', path: [], size }, beside })
    const names = (...bars: ReturnType<typeof bar>[]) => toldApart(bars).map(({ name }) => name)
    expect(names(bar('1', 'z jagodami, rodzynkami i migdałami; chrupiący'), bar('2', 'z orzechami nerkowca, oblany czekoladą'))).toEqual(['Baton orzechowy z jagodami, rodzynkami i migdałami', 'Baton orzechowy z orzechami nerkowca, oblany czekoladą'])
    expect(names(bar('1', 'z jagodami, rodzynkami i migdałami'), bar('2', 'z orzechami nerkowca', '70 g'), bar('3', 'z jagodami, rodzynkami i migdałami'))).toEqual(Array(3).fill('Baton orzechowy'))
  })
})

describe('the size beside a name', () => {
  it.each([['Opak. 400 g'], ['opak. 400 g - 400 g'], ['6 x 330 ml']])('%s is one', (size) => expect(sized('Napój', size)).toEqual({ name: 'Napój', size }))

  it.each([
    ['Mango', 'sztuka', { name: 'Mango', size: '1 szt.' }],
    ['Mango', ' ', { name: 'Mango', size: null }],
    ['Chrupki (różne rodzaje)', '150-120 g opakowanie', { name: 'Chrupki (różne rodzaje, 150-120 g)', size: null }],
    ['Bigos lub gulasz', 'Słoik 480/500 g', { name: 'Bigos lub gulasz (480/500 g)', size: null }],
    ['Lody (różne rodzaje)', '6 x 75/9 x 45 ml opakowanie', { name: 'Lody (różne rodzaje, 6 x 75/9 x 45 ml)', size: null }]
  ])('%s, %s: a piece, none, or those of several', (name, size, both) => expect(sized(name, size)).toEqual(both))

  it('is that of several things, even where nothing else says that they are', () => {
    const { name } = sized('Kompot', 'Słoik 880/900 g')
    expect(name).toBe('Kompot (różne opakowania, 880/900 g)')
    expect(isOfSeveral(name)).toBe(true)
  })
})

describe('the size in a name', () => {
  it.each([
    ['Miód akacjowy 400 g (20 x 20 g) od pszczelarza', '400 g'],
    ['Miód lipowy (400 g) - BIO', '400 g'],
    ['Mleko świeże 2% 1 litr butelka', '1 litr'],
    ['Jaja od kur z podwórka 63-73g 10 sztuk Gospodarstwo', '10 sztuk'],
    ['Twaróg 25 dag Dobre Pole', '25 dag'],
    ['Krewetki 800gr Dobre Pole', '800gr'],
    ['Szynka 90g + 10g (100g)', '90g + 10g'],
    ['Napój 1,5 l niegazowany + kaucja 50 gr', '1,5 l'],
    ['Gruszka konferencja', null]
  ])('%s: %s', (name, size) => expect(sizeIn(name)).toBe(size))
})
