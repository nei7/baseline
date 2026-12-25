/** The pages of makers, in the shapes theirs had on 2026-12-22. What they say is made up. */
import { describe, expect, it } from 'vitest'
import { readLisekPage } from '../src/products/lisek'
import { readMakerPage } from '../src/products/maker-pages'
import { lisekPageWith } from './setup/makers'

const page = (body: string, head = '') => `<!DOCTYPE html><html><head><title>Sklep | Mleczarnia</title>${head}</head><body><nav><a href="/">Produkty</a><a href="/przepisy">Przepisy</a></nav>${body}<footer>Skład redakcji: Anna i Jan</footer></body></html>`
const linked = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`
const listOf = (body: string) => readMakerPage(page(`<h1>Ser</h1>${body}`))[0]?.ingredients
const valuesOf = (body: string) => readMakerPage(page(`<h1>Ser</h1>${body}`))[0]?.per100

const LIST = 'mleko, sól, podpuszczka mikrobiologiczna, barwnik: annato'
const ROWS: [string, string, string][] = [['Wartość energetyczna', '1470 kJ / 351 kcal', '441 kJ / 105 kcal'], ['Tłuszcz', '27 g', '8,1 g'], ['w tym kwasy tłuszczowe nasycone', '18 g', '5,4 g'], ['Węglowodany', '0,1 g', '0 g'], ['w tym cukry', '0,1 g', '0 g'], ['Białko', '27 g', '8,1 g'], ['Sól', '1,6 g', '0,48 g']]
const PER_100 = { kcal: 351, proteinG: 27, fatG: 27, carbsG: 0.1, fiberG: null, sugarsG: 0.1, satFatG: 18, saltG: 1.6 }
const table = (head: string[], cell: (row: (typeof ROWS)[number]) => string[]) => `<table><tr>${head.map((text) => `<th>${text}</th>`).join('')}</tr>${ROWS.map((row) => `<tr><td>${row[0]}</td>${cell(row).map((text) => `<td>${text}</td>`).join('')}</tr>`).join('')}</table>`

describe('the page of a product of a maker', () => {
  it('says which product it is, with its size and barcode, to search engines or to people', () => {
    const data = { '@graph': [{ '@type': 'WebPage', name: 'Sklep' }, { '@type': ['Product'], name: 'Ser Gouda 150 g', brand: { name: 'Mleczarnia' }, gtin13: '5902057001748' }] }
    expect(readMakerPage(page(`<h2>Składniki</h2><p>${LIST}</p>`, linked(data)))).toEqual([{ name: 'Ser Gouda 150 g', brand: 'Mleczarnia', amount: 150, unit: 'g', barcodes: ['5902057001748'], ingredients: LIST, per100: null }])
    expect(readMakerPage(page(`<h1>Ser Gouda</h1><ul><li>Masa netto: 150 g</li><li>Kod EAN: 5902057001748</li></ul><h2>Składniki</h2><p>${LIST}</p>`))).toEqual([{ name: 'Ser Gouda', brand: null, amount: 150, unit: 'g', barcodes: ['5902057001748'], ingredients: LIST, per100: null }])
    // What a shop promotes, in the place of its brand.
    expect(readMakerPage(page('', linked({ '@type': 'Product', name: 'Ser Gouda', brand: { name: '-20% z kodem: ZIMA' } })))[0]).toMatchObject({ name: 'Ser Gouda', brand: null })
    // A number that is no barcode, as its last digit is wrong.
    expect(readMakerPage(page('<h1>Ser Gouda</h1><p>EAN: 5902057001749</p>'))[0]!.barcodes).toEqual([])
  })

  it('has the list under its heading, wherever that is', () => {
    expect(listOf(`<h3>Skład:</h3><div><p>${LIST}</p></div><h3>Przechowywanie</h3><p>W lodówce, w suchym, chłodnym miejscu</p>`)).toBe(LIST)
    expect(listOf(`<p><strong>Składniki:</strong> ${LIST}. <strong>Wartość odżywcza w 100 g:</strong> energia 351 kcal</p>`)).toBe(`${LIST}.`)
    // Tabs: the titles stand together, and what they open elsewhere.
    expect(listOf(`<ul><li><a href="#opis">Opis</a></li><li><a href="#sklad">Skład</a></li></ul><div id="opis"><p>Pyszny, żółty, dojrzewający ser</p></div><div id="sklad"><p>${LIST}</p></div>`)).toBe(LIST)
    expect(listOf(`<button aria-controls="#b">Opis</button><button aria-controls="#a">Składniki</button><div id="b"><p>Pyszny, żółty ser</p></div><div id="a">${LIST}</div>`)).toBe(LIST)
    expect(listOf('<h3>Składniki</h3><ul><li>mleko</li><li>sól</li><li>podpuszczka mikrobiologiczna</li></ul>')).toBe('mleko, sól, podpuszczka mikrobiologiczna')
  })

  it('has the whole of a list, with things nobody has heard of and what may be in it, or none', () => {
    // Each thing in a paragraph of its own, and one of them unknown.
    expect(listOf('<h4>Skład</h4><p>mleko</p><p>sól</p><p>kultury bakterii termofilnych</p><p>podpuszczka</p><h4>Wartości</h4>')).toBe('mleko, sól, kultury bakterii termofilnych, podpuszczka')
    expect(listOf(`<h4>Skład</h4><p>${LIST}</p><p>Może zawierać orzechy.</p><p>Nasz ser powstaje z pasją</p>`)).toBe(`${LIST}. Może zawierać orzechy.`)
    expect(listOf(`<h4>Skład</h4><p>Składnik: ${LIST}. Przechowywać w suchym, chłodnym miejscu.</p>`)).toBe(`${LIST}.`)
    // Cut by the site.
    expect(listOf('<h4>Skład</h4><p>mleko, sól, mieszanka przypraw (papryka, czosnek, …</p>')).toBeNull()
    expect(listOf('<h4>Skład</h4><p>mleko, sól, mieszanka przypraw (papryka, czosnek</p>')).toBeNull()
    expect(listOf('<h4>Skład</h4><p>mleko, sól, barwnik:</p>')).toBeNull()
  })

  it('is not believed where it praises the product, cooks with it, or names only the main things', () => {
    expect(listOf('<h4>Skład</h4><p>Nasz ser powstaje z mleka, soli i podpuszczki</p>')).toBeNull()
    expect(listOf('<h4>Składniki</h4><ul><li>200 g sera</li><li>2 jajka</li><li>1 łyżka masła</li><li>sól, pieprz</li></ul>')).toBeNull()
    expect(listOf('<h4>Główne składniki</h4><p>mleko, sól</p>')).toBeNull()
    expect(listOf('<p>Ser bez zbędnych dodatków.</p>')).toBeNull()
    expect(listOf('<h4>Skład</h4><p>mg/l, Suma składników mineralnych, 213,4, Magnez, 5,3, Wapń, 36,3, Sód, 7,8</p>')).toBeNull()
    expect(listOf('<h4>Skład</h4><p>Tłuszcz, g, w tym kwasy tłuszczowe, g, Węglowodany, g, w tym cukry, g, Białko, g, Sól, g</p>')).toBeNull()
  })

  it('has the values of 100 g, not those of a portion or of what is cooked from it', () => {
    expect(valuesOf(table(['', 'w 100 g', 'w porcji 30 g'], ([, all, portion]) => [all, portion]))).toEqual(PER_100)
    expect(valuesOf(table(['', 'w porcji 30 g', 'w 100 g'], ([, all, portion]) => [portion, all]))).toEqual(PER_100)
    expect(valuesOf(table(['', 'w porcji 30 g'], ([, , portion]) => [portion]))).toBeNull()
    expect(valuesOf(`<p>Wartości po przygotowaniu</p>${table(['', 'w 100 g'], ([, all]) => [all])}`)).toBeNull()
    expect(valuesOf(table(['Wartości odżywcze produktu po przygotowaniu:', 'w 100 g', 'w 1 porcji (180 g)'], ([, all, portion]) => [all, portion]))).toBeNull()
    expect(valuesOf(`<p>Wartość odżywcza w 100 ml napoju przygotowanego zgodnie z instrukcją:</p><p>${ROWS.map(([name, all]) => `${name} ${all}`).join(', ')}</p>`)).toBeNull()
    // The powder and the dish next to each other.
    expect(valuesOf(table(['', 'w 100 g produktu', 'w 1 porcji (235 g)', 'w 100 g proszku'], ([, all, portion]) => [portion, portion, all]))).toEqual(PER_100)
    // Nothing says of how much it is, unless the maker is known to mean 100 g.
    const bare = page(`<h1>Ser</h1>${table(['', 'Wartość'], ([, all]) => [all])}`)
    expect(readMakerPage(bare)[0]!.per100).toBeNull()
    expect(readMakerPage(bare, { per100: true })[0]!.per100).toEqual(PER_100)
    // No table at all.
    expect(valuesOf(`<div>Wartość odżywcza w 100 g</div>${ROWS.map(([name, all]) => `<div><span>${name}</span><span>${all}</span></div>`).join('')}`)).toEqual(PER_100)
    // Fewer than its sugars: a slip somewhere.
    expect(valuesOf(table(['', 'w 100 g'], ([name, all]) => [name === 'Węglowodany' ? '0 g' : name === 'w tym cukry' ? '5 g' : all]))).toBeNull()
  })

  it('has no values where they are of the pudding and the list is of its powder', () => {
    const rows = (carbs: string, kcal: string) => `<table><tr><th></th><th>w 100 g</th></tr><tr><td>Wartość energetyczna</td><td>${kcal}</td></tr><tr><td>Tłuszcz</td><td>1,7 g</td></tr><tr><td>Węglowodany</td><td>${carbs}</td></tr><tr><td>Białko</td><td>3 g</td></tr></table>`
    const of = (list: string, carbs = '16 g', kcal = '92 kcal') => readMakerPage(page(`<h1>Budyń</h1><h3>Skład</h3><p>${list}</p>${rows(carbs, kcal)}`))[0]!
    expect(of('skrobia ziemniaczana, skrobia kukurydziana, aromat, barwnik: kurkumina')).toMatchObject({ ingredients: 'skrobia ziemniaczana, skrobia kukurydziana, aromat, barwnik: kurkumina', per100: null })
    expect(of('suszone warzywa (cebula, czosnek), skrobia, sól').per100).toBeNull()
    // Ready to eat, and dry as the list says.
    expect(of('mleko, cukier, skrobia kukurydziana, aromat').per100).toMatchObject({ kcal: 92 })
    expect(of('mąka pszenna, woda, ziemniaki, sól').per100).toMatchObject({ kcal: 92 })
    expect(of('skrobia ziemniaczana, aromat, barwnik: kurkumina', '86 g', '372 kcal').per100).toMatchObject({ carbsG: 86 })
  })

  it('of several products says nothing of any, unless it is known where each begins', () => {
    const kinds = `<h1>Sery</h1><h2>Gouda</h2><h3>Skład</h3><p>${LIST}</p><h2>Gouda z chili</h2><h3>Skład</h3><p>mleko, sól, papryka chili, podpuszczka</p>`
    expect(readMakerPage(page(kinds))).toEqual([{ name: 'Sery', brand: null, amount: null, unit: null, barcodes: [], ingredients: null, per100: null }])
    expect(readMakerPage(page(kinds), { each: /<h2>([^<]*)<\/h2>/g }).map(({ name, ingredients }) => [name, ingredients])).toEqual([['Gouda', LIST], ['Gouda z chili', 'mleko, sól, papryka chili, podpuszczka']])
    // The second list cannot be read, so nobody knows whose the first one is.
    expect(listOf(`<h3>Skład</h3><p>${LIST}</p><h3>Skład</h3><p>lait, sel, présure, colorant, épices</p>`)).toBeNull()
    // The same twice, for a small screen and a large one.
    expect(listOf(`<h3>Skład</h3><p>${LIST}</p><h3>SKŁAD</h3><p>${LIST}.</p>`)).toBe(LIST)
  })

  it('is read where its maker is known to put things, when the words do not lead there', () => {
    expect(readMakerPage(page(`<h1>Oferta</h1><div class="nazwa">Ser <b>Gouda</b></div><div class="co">${LIST}</div>`), { name: /class="nazwa">([\s\S]*?)<\/div>/, ingredients: /class="co">([\s\S]*?)<\/div>/ })[0]).toMatchObject({ name: 'Ser Gouda', ingredients: LIST })
    // Nothing where the maker is known to give the values of something else: of the infusion on the pages of its teas, and only on those.
    const of = (shelf: string) => readMakerPage(page(`<div class="${shelf}"><h1>Malina</h1>${table(['', 'w 100 ml'], ([, all]) => [all])}</div>`), { values: /class="herbaty"()/ })[0]!.per100
    expect([of('herbaty'), of('syropy')]).toEqual([null, PER_100])
  })
})

describe('the page of a product of Lisek', () => {
  const CODE = '5900000000206'
  const valuesOf = (values: string, name = 'Ser Gouda 150g') => readLisekPage(lisekPageWith(CODE, { name, list: LIST, values }), CODE)?.per100

  it('has a table of 100 g, whether it says so or not', () => {
    expect(readLisekPage(lisekPageWith(CODE, { name: 'Ser Gouda 150g', list: LIST }), CODE)).toMatchObject({ name: 'Ser Gouda 150g', amount: 150, unit: 'g', ingredients: LIST, per100: { kcal: 60 } })
    expect(valuesOf(table([], ([, all]) => [all]))).toEqual(PER_100)
    expect(valuesOf(`<p>${ROWS.map(([name, all]) => `${name}: ${all}`).join('<br>')}</p>`)).toEqual(PER_100)
  })

  it('has no values where they are of a portion, or of the drink made of a powder', () => {
    expect(valuesOf(table(['', 'w porcji 30 g'], ([, , portion]) => [portion]))).toBeNull()
    expect(valuesOf(table(['', 'w 100 g', 'w porcji 30 g'], ([, all, portion]) => [all, portion]))).toEqual(PER_100)
    expect(valuesOf(table(['', 'w 100 ml'], ([, all]) => [all]))).toBeNull()
    expect(valuesOf(table(['', 'w 100 ml'], ([, all]) => [all]), 'Napój 330ml')).toEqual(PER_100)
  })
})
