import { type Substance, type SubstanceKind, substancesOf } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { laidOut, linesOf, roleOfOne } from '../../app/utils/substances'

const thing = (name: string, kind: SubstanceKind | null = null, known: Partial<Substance> = {}): Substance => ({ name, percent: null, remark: null, role: null, additive: null, kind, marks: [], parts: [], ...known })

/** The rows and the headings in short: "Witaminy: C, E" as ['vitamin', 'C', 'E']. */
function short(items: Substance[]) {
  const { rows, groups } = laidOut(items)
  return { rows: rows.map(({ name }) => name), groups: groups.map(({ kind, items }) => [kind, ...items.map(({ item, form }) => (form ? `${item.name} (${form})` : item.name))]) }
}

describe('a list of ingredients on the page of a product', () => {
  it('has vitamins, minerals and amino acids side by side, each kind under its heading', () => {
    const minerals = ['wapń', 'żelazo', 'cynk'].map(name => thing(name, 'mineral'))
    const vitamins = ['witamina D', 'biotyna', 'niacyna', 'tiamina'].map(name => thing(name, 'vitamin'))
    expect(short([thing('mleko'), ...minerals, thing('cukier'), ...vitamins])).toEqual({
      rows: ['mleko', 'cukier'],
      groups: [['vitamin', 'witamina D', 'biotyna', 'niacyna', 'tiamina'], ['mineral', 'wapń', 'żelazo', 'cynk']]
    })
  })

  it('leaves one or two of a kind where the label has them: the order says how much there is', () => {
    expect(short([thing('sól'), thing('chlorek potasu', 'mineral'), thing('papryka'), thing('jodan potasu', 'mineral')])).toEqual({ rows: ['sól', 'chlorek potasu', 'papryka', 'jodan potasu'], groups: [] })
    // Next to a mix of the same kind they join it.
    expect(short([thing('sól'), thing('jodan potasu', 'mineral'), thing('składniki mineralne', 'mineral', { parts: [thing('wapń', 'mineral')] })])).toEqual({ rows: ['sól'], groups: [['mineral', 'jodan potasu', 'wapń']] })
  })

  it('takes a mix apart when its name says only that it is one', () => {
    const parts = [thing('C', 'vitamin'), thing('E', 'vitamin'), thing('wapń', 'mineral')]
    for (const name of ['witaminy', 'Mieszanka witamin', 'składnik mineralny', 'mieszanka składników mineralnych', 'mieszanka mineralna', 'witaminy i składniki mineralne', 'mieszanka minerałów']) {
      expect(short([thing('cukier'), thing(name, null, { parts })]), name).toEqual({ rows: ['cukier'], groups: [['vitamin', 'C', 'E'], ['mineral', 'wapń']] })
    }
    // One mix in another, as "składniki mineralne (żelazo, witaminy (C))".
    expect(short([thing('składnik mineralny', 'mineral', { parts: [thing('żelazo', 'mineral'), thing('witaminy', 'vitamin', { parts: [thing('C', 'vitamin')] })] })]).groups).toEqual([['vitamin', 'C'], ['mineral', 'żelazo']])
  })

  it('leaves a mix whole when something would be lost: its share, a note, or what is no vitamin', () => {
    const parts = [thing('C', 'vitamin')]
    for (const known of [{ percent: 2 }, { remark: 'z owoców' }, { marks: ['*'] }, { parts: [...parts, thing('maltodekstryna')] }, { parts: [] }]) {
      expect(short([thing('witaminy', 'vitamin', { parts, ...known })])).toEqual({ rows: ['witaminy'], groups: [] })
    }
    expect(short([thing('sól jodowana', null, { parts: [thing('sól'), thing('jodan potasu', 'mineral')] })]).rows).toEqual(['sól jodowana'])
  })

  it('has the form of a vitamin next to it', () => {
    expect(short([
      thing('Metafolin®', 'vitamin', { parts: [thing('L-metylofolian wapnia', 'vitamin')] }),
      thing('witamina C', 'vitamin', { remark: 'kwas L-askorbinowy' }),
      thing('witamina E', 'vitamin')
    ]).groups).toEqual([['vitamin', 'Metafolin® (L-metylofolian wapnia)', 'witamina C (kwas L-askorbinowy)', 'witamina E']])
  })

  it('keeps a vitamin in its row when it was added for something else, and when it has a share', () => {
    const others = ['witamina E', 'niacyna', 'biotyna'].map(name => thing(name, 'vitamin', { role: 'substancje wzbogacające' }))
    expect(short([thing('witamina C', 'vitamin', { role: 'przeciwutleniacz' }), thing('witamina D', 'vitamin', { percent: 0.5 }), ...others])).toEqual({
      rows: ['witamina C', 'witamina D'],
      groups: [['vitamin', 'witamina E', 'niacyna', 'biotyna']]
    })
  })

  it('loses nothing of a list as it is read', () => {
    const { rows, groups } = laidOut(substancesOf('mleko, cukier, witaminy (C, E), składnik mineralny: wapń, emulgator: lecytyny').items)
    expect(rows.map(({ name }) => name)).toEqual(['mleko', 'cukier', 'lecytyny'])
    expect(groups.map(({ kind, items }) => [kind, items.length])).toEqual([['vitamin', 2], ['mineral', 1]])
  })

  it('knows how long it is, a heading and what is under it being two lines', () => {
    const milk = thing('mleko modyfikowane', null, { parts: [thing('serwatka'), thing('oleje', null, { parts: [thing('rzepakowy')] }), thing('witaminy', 'vitamin', { parts: ['C', 'E', 'A', 'D'].map(name => thing(name, 'vitamin')) })] })
    expect([linesOf(thing('sól')), linesOf(milk)]).toEqual([1, 6])
  })
})

describe('what a substance is there for', () => {
  it('is said of one, though the label names several', () => {
    const said = {
      'Regulatory kwasowości': 'regulator kwasowości',
      'stabilizatory': 'stabilizator',
      'przeciwutleniacze': 'przeciwutleniacz',
      'wzmacniacze smaku': 'wzmacniacz smaku',
      'barwniki': 'barwnik',
      'konserwanty': 'konserwant',
      'kwasy': 'kwas',
      'substancje utrzymujące wilgoć': 'substancja utrzymująca wilgoć',
      'substancie wzbogacające': 'substancja wzbogacająca',
      'sóle emulgujące': 'sól emulgująca',
      'środki do przetwarzania mąki': 'środek do przetwarzania mąki',
      'środki konserwujące': 'środek konserwujący',
      'naturalne aromaty': 'naturalny aromat'
    }
    expect(Object.fromEntries(Object.keys(said).map(role => [role, roleOfOne(role)]))).toEqual(said)
  })

  it('stays as it is when it was said of one', () => {
    for (const role of ['regulator kwasowości', 'emulgator', 'substancja żelująca', 'środek nabłyszczający', 'kwas', 'enzym', 'barwnik osłonki']) expect(roleOfOne(role)).toBe(role)
  })
})
