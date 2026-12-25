import { describe, expect, it } from 'vitest'
import { sortNameOf } from '../src'

const inOrder = (names: string[]) => [...names].sort((a, b) => (sortNameOf(a) < sortNameOf(b) ? -1 : 1))

describe('the order of names', () => {
  it('is that of the Polish alphabet, for whoever compares plain signs', () => {
    const names = ['Lody', 'Łosoś', 'Makaron', 'Śledź', 'Szynka', 'Ser', 'Zupa', 'Źródlana', 'Żurek', 'Ananas', 'Ąęśćż', 'Bułka', 'Ćwikła', 'Cukier']
    expect(inOrder(names)).toEqual([...names].sort(new Intl.Collator('pl').compare))
    expect(inOrder(names).slice(0, 5)).toEqual(['Ananas', 'Ąęśćż', 'Bułka', 'Cukier', 'Ćwikła'])
  })

  it('passes over the size of letters and the signs between words', () => {
    expect(['MLEKO UHT 3,2%', 'Mleko „UHT” (3.2 %)', '  mleko-uht 3 2 '].map(sortNameOf)).toEqual(Array(3).fill('mleko uht 3 2'))
    // Typed on a computer that writes the mark after the letter.
    expect(sortNameOf('Żurek'.normalize('NFD'))).toBe(sortNameOf('Żurek'))
  })

  it('has what begins with a number at the end', () => {
    expect(inOrder(['7 zbóż', 'Żurek', '0% cukru', 'Ananas'])).toEqual(['Ananas', 'Żurek', '0% cukru', '7 zbóż'])
  })
})
