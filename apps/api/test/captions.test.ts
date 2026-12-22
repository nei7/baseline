/** Which kind of a product a photograph shows, by what is said of it. The captions are made up, in the way of those on the site of Lidl. */
import { describe, expect, it } from 'vitest'
import { showsOnly, showsRather } from '../src/products/captions'

/** The kinds this photograph is sure to show. */
const shown = (caption: string, ...kinds: string[]) => kinds.filter((kind) => showsOnly(caption, kind, kinds.filter((other) => other !== kind)))

describe('a photograph that is said to show one kind', () => {
  it('is of that kind, however the words are inflected', () => {
    const dumplings = ['Łosoś, szpinak i ser', 'Łosoś i twaróg', 'Łosoś i boczek', 'Łosoś i ser kozi']
    expect(shown('Pierogi z łososiem, ziemniakami i boczkiem, 350 g.', ...dumplings)).toEqual(['Łosoś i boczek'])
    expect(shown('Talerz pierogów z łososiem, serem i szpinakiem', ...dumplings)).toEqual(['Łosoś, szpinak i ser'])
    expect(shown('Migdały o smaku truflowym, 150 g', 'Trufle', 'Rozmaryn')).toEqual(['Trufle'])
    expect(shown('Szynka w plastrach z dodatkiem miodu', 'Skórka miodowa', 'chrzan')).toEqual(['Skórka miodowa'])
    expect(shown('Przekąska serowo-salami', 'z serami', 'z czosnkiem')).toEqual(['z serami'])
  })

  it('may say it in another way than the name', () => {
    expect(shown('Cztery butelki napoju bez cukru, 2 l', 'zero', 'regularny')).toEqual(['zero'])
    expect(shown('Beza z sosem toffee i lokami czekoladowymi', 'Malina i biała czekolada', 'Karmel solony')).toEqual(['Karmel solony'])
    expect(shown('Klasyczne mini kiełbaski', 'Classic', 'Czerwony pieprz')).toEqual(['Classic'])
  })

  it('is of none when the words leave a doubt', () => {
    // Curd or goat cheese: nobody knows.
    expect(shown('Pierogi z serem i łososiem', 'Łosoś, szpinak i ser', 'Łosoś i twaróg', 'Łosoś i ser kozi')).toEqual([])
    // It may be a careless word for the other.
    expect(shown('Pierogi z serem', 'Ser', 'Szpinak i ser', 'Boczek')).toEqual([])
    expect(shown('Pierogi ze szpinakiem i serem', 'Ser', 'Szpinak i ser', 'Boczek')).toEqual(['Szpinak i ser'])
    // It has much of the name of another one as well.
    expect(shown('Boczek parzony, wędzony', 'Boczek wędzony', 'Boczek parzony w plastrach')).toEqual([])
    expect(shown('Pasztet w słoiku', 'z grzybami', 'z szalotką')).toEqual([])
    expect(shown('', 'z grzybami', 'z szalotką')).toEqual([])
    // Names with the same words tell nothing apart.
    expect(shown('Ser', 'Ser', 'ser')).toEqual([])
  })

  it('is not of the kind its pack or its background has the colour of', () => {
    expect(shown('Winogrona w czerwonym opakowaniu', 'czerwone', 'jasne')).toEqual([])
    expect(shown('Tabliczka czekolady na ciemnym tle', 'ciemna', 'mleczna')).toEqual([])
    expect(shown('Czarne opakowanie oliwek', 'czarne', 'zielone')).toEqual([])
    expect(shown('Czerwone winogrona w plastikowym pojemniku', 'czerwone', 'jasne')).toEqual(['czerwone'])
  })
})

describe('a photograph the shop shows with several products', () => {
  it('is of the one it speaks of the most, if of any', () => {
    const [bulgur, lentils] = ['Sałatka z kaszy bulgur z żurawiną i humusem', 'Sałatka z soczewicy z kuskusem i humusem']
    const itsOwn = (caption: string) => [showsRather(caption, bulgur, [lentils]), showsRather(caption, lentils, [bulgur])]
    expect(itsOwn('Sałatka z bulguru z ciecierzycą')).toEqual([true, false])
    expect(itsOwn('Sałatka z humusem')).toEqual([false, false])
    expect(itsOwn('')).toEqual([false, false])
  })
})
