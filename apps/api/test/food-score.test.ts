/** What a product is made of, what 100 g of it has, and how good it is for health: from the words on its page. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BAND_FROM, type ListedIngredient, SCORE_BANDS, SCORE_REASONS, readIngredients, scoreBand } from '@baseline/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { COMPOSITION_KEYS, type IngredientCatalog, knownAs, knownByNumber } from '../src/nutrition/composition'
import { additivesIn, hasNitrites, ofFactories, processingOf } from '../src/nutrition/food-processing'
import { type ScoredFood, foodScore } from '../src/nutrition/food-score'
import { type LabelValues, asOnLabel, sharesOf } from '../src/nutrition/ingredient-shares'
import { INGREDIENTS } from '../src/nutrition/ingredient-table'
import { replaceProductCatalog } from '../src/nutrition/product-catalog'
import { examine } from '../src/nutrition/product-rating'
import { canHave, plainFood } from '../src/nutrition/plain-food'
import { scoreOf } from '../src/nutrition/rated'
import { ingredientsIn, textOf, valuesIn } from '../src/products/labels'
import { PRODUCTS } from './setup/products'

beforeAll(() => replaceProductCatalog(PRODUCTS))
afterAll(() => replaceProductCatalog(null))

const label = (kcal: number, proteinG: number, fatG: number, carbsG: number, rest: Partial<LabelValues> = {}): LabelValues => ({ kcal, proteinG, fatG, carbsG, fiberG: null, sugarsG: null, satFatG: null, saltG: null, ...rest })

describe('the words on a page', () => {
  const values = { kcal: 256, proteinG: 8.2, fatG: 1.3, carbsG: 51.2, fiberG: 3.3, sugarsG: 2.1, satFatG: 0.3, saltG: 0.97 }

  it('say what 100 g has, in every layout the makers send', () => {
    const layouts = [
      '<p>Średnia wartość odżywcza i energetyczna na 100 g:<br /> Średnia wartość energetyczna: 1084 kJ / 256 kcal&nbsp;<br /> Tłuszcz (g): 1,3<br /> w tym kwasy tłuszczowe nasycone (g): 0,3<br /> Węglowodany (g): 51,2<br /> w tym cukry (g): 2,1<br /> Błonnik (g): 3,3<br /> Białko (g): 8,2<br /> S&oacute;l (g): 0,97</p>',
      '<p>Wartość odżywcza na 100 g produktu: Wartość<br /> energetyczna: 1084 kJ/ 256 kcal;&nbsp;<br /> Tłuszcz: 1,3 g,&nbsp;<br /> w tym kwasy tłuszczowe nasycone: 0,3 g; Węglowodany: 51,2 g,<br /> w tym cukry: 2,1 g; Błonnik: 3,3 g; Białko: 8,2 g; S&oacute;l: 0,97 g</p>',
      '<p>Średnia wartość odżywcza na 100 g:<br /> Energia (kJ/kcal) &nbsp; &nbsp;1084/ 256<br /> Tłuszcz (g) &nbsp;1,3<br /> w tym nasycone kasy tłuszczowe (g) 0,3<br /> Węglowodany(g) 51,2<br /> w tym cukier (g) 2,1<br /> Błonnik (g) 3,3<br /> Białko (g) 8,2<br /> S&oacute;l (g) 0,97</p>',
      '<p>Wartość odżywcza 100 g produktu<br /> Wartość energetyczna 1084/256 kJ/kcal<br /> Tłuszcz, w tym: 1,3 g<br /> - kwasy nasycone 0,3 g<br /> Węglowodany w tym 51,2 g<br /> - cukry 2,1 g<br /> Błonnik 3,3 g<br /> Białko 8,2 g<br /> Sól 0,97 g</p>',
      '<p>Wartości odżywcze w 100g produktu:<br /> Wartość energetyczna -256kcl<br /> Tłuszcz ogółem -1,3g<br /> -w tym kwasy nasycone 0,3g<br /> Węglowodany -51,2g<br /> -cukry ogółem -2,1g<br /> Błonnik -3,3g<br /> Białko -8,2g<br /> Sól -0,97g</p>'
    ]
    for (const html of layouts) expect(valuesIn(textOf(html))).toEqual(values)
  })

  it('are not believed when they are of a portion, of nothing, or cannot be true', () => {
    const table = (kcal: string, fat: string, of = 'na 100 g') => `Wartość odżywcza ${of}: energia ${kcal} kcal, tłuszcz ${fat} g, węglowodany 51,2 g, białko 8,2 g`
    expect(valuesIn(table('256', '1,3'))).toMatchObject({ kcal: 256, fatG: 1.3, saltG: null })
    expect(valuesIn(table('256', '1,3', 'w porcji 50 g'))).toBeNull()
    expect(valuesIn(table('256', '33'))).toBeNull()
    expect(valuesIn(table('25', '1,3'))).toBeNull()
    expect(valuesIn('Wartość odżywcza na 100 g: energia 0 kcal, tłuszcz 0 g, węglowodany 0 g, białko 0 g')).toBeNull()
    expect(valuesIn('Chrupiący chleb na zakwasie.')).toBeNull()
  })

  it('say what it is made of, up to where the values begin', () => {
    const html = '<p>Pieczywo na zakwasie, 430 g:<br /> Składniki: 55 % mąka <strong>pszenna</strong>, woda, s&oacute;l.<br /> <strong>Może zawierać: mleko.</strong></p> <p>Średnia wartość odżywcza na 100 g: 256 kcal</p>'
    expect(ingredientsIn(textOf(html))).toBe('55 % mąka pszenna, woda, sól. / Może zawierać: mleko.')
    for (const text of ['Składniki: brak', 'Składniki: nie dotyczy.', 'Składniki:', 'Chrupiący chleb.']) expect(ingredientsIn(text)).toBeNull()
  })
})

describe('a list of ingredients', () => {
  const names = (list: ListedIngredient[]): string[] => list.map(({ name, percent, parts }) => `${name}${percent === null ? '' : ` ${percent}`}${parts.length > 0 ? ` (${names(parts).join(', ')})` : ''}`)
  const read = (text: string) => names(readIngredients(text))

  it('is read with its percentages, its compounds, and what an additive is', () => {
    expect(read('69 % mąka pszenna, woda, zakwas pszenny (mąka pszenna, woda), olej rzepakowy, sól, środek do przetwarzania mąki: kwas askorbinowy.')).toEqual(['maka pszenna 69', 'woda', 'zakwas pszenny (maka pszenna, woda)', 'olej rzepakowy', 'sol', 'srodek do przetwarzania maki (kwas askorbinowy)'])
    expect(read('nadzienie 30%: jabłka (60%), cukier; mąka PSZENNA 1,5 %')).toEqual(['nadzienie 30 (jablka 60, cukier, maka pszenna 1.5)'])
    expect(readIngredients('woda, emulgator: lecytyny').map(({ additive }) => additive)).toEqual([false, true])
  })

  it('ends where the sentences about allergens and percentages begin', () => {
    expect(read('Składniki: mleko, sól. Może zawierać: orzechy, jaja.')).toEqual(['mleko', 'sol'])
    expect(read('truskawki, cukier. Sporządzono z 45 g owoców na 100 g produktu. Łączna zawartość cukru 60 g na 100 g.')).toEqual(['truskawki', 'cukier'])
    expect(read('ser (z mleka), masło 82 % tłuszczu')).toEqual(['ser (z mleka)', 'maslo'])
    // The sentence about allergens with its beginning lost.
    expect(read('Kasza z pszenicy orkisz. gluten, jęczmień, żyto, soja')).toEqual(['kasza z pszenicy orkisz'])
  })

  it('has nothing in it that only says how a thing was treated, or how it was cut', () => {
    expect(read('orzechy włoskie, łuskane, połówki')).toEqual(['orzechy wloskie'])
    expect(read('ser pleśniowy, termizowany')).toEqual(['ser plesniowy'])
    expect(read('indyk, filet ze skórą, sól')).toEqual(['indyk', 'sol'])
    // Where the word is part of a name, it stays.
    expect(read('mleko pasteryzowane, kultury bakterii')).toEqual(['mleko pasteryzowane', 'kultury bakterii'])
  })

  it('that is written badly gives what can be read of it', () => {
    expect(read('ser [mleko, sól, szynka (mięso wieprzowe 90 %, woda')).toEqual(['ser (mleko, sol, szynka (mieso wieprzowe 90, woda))'])
    for (const text of ['', ',,;', ')))', '100 %', 'brak danych :']) expect(() => readIngredients(text)).not.toThrow()
  })

  it('tells how much of each there is: never more than what stands before it, and as printed', () => {
    const shares = sharesOf(readIngredients('mąka pszenna, cukier 20 %, olej rzepakowy, jaja, sól'))!
    const grams = shares.map((share) => share.grams)
    expect(grams.every((some, at) => at === 0 || some <= grams[at - 1]! + 0.01)).toBe(true)
    expect(shares[1]!.grams).toBeCloseTo(20, 0)
    expect(shares[4]!.grams).toBeLessThan(3)
    expect(sharesOf([])).toBeNull()
  })

  describe('with compounds in it', () => {
    const grams = (text: string, values: LabelValues | null = null) => Object.fromEntries(sharesOf(readIngredients(text), values)!.map((share) => [share.name, share.grams]))

    it('has the parts of each in an order of their own', () => {
      const dish = 'sos 46 % [woda, cukier 4,5 %, papryka, sól, przyprawy]; ryż gotowany 39 %; mięso z kurczaka 15 %'
      for (const values of [null, label(120, 4.7, 1.1, 22, { sugarsG: 5.6 })]) {
        const shares = grams(dish, values)
        // Salt in the sauce does not make a pinch of the rice that is listed after it.
        expect(shares['ryz gotowany']).toBeCloseTo(39, 0)
        expect(shares['mieso z kurczaka']).toBeCloseTo(15, 0)
        expect(shares.sol).toBeLessThan(2)
        // The parts are together as much as the sauce.
        expect(shares.woda! + shares.cukier! + shares.papryka! + shares.sol! + shares.przyprawy!).toBeCloseTo(46, 0)
      }
    })

    it('has the compounds in the order too: what stands after one is no more than it', () => {
      const shares = grams('mąka pszenna, cukier, 4 % skórka pomarańczowa (skórka pomarańczowa, woda), kakao, sól', label(349, 5.2, 17.9, 40.9, { sugarsG: 22 }))
      expect(shares.kakao).toBeLessThan(5)
      expect(shares['maka pszenna']).toBeGreaterThan(shares['skorka pomaranczowa']!)
    })

    it('takes a percentage in one for a part of the product, unless it does not fit there', () => {
      expect(grams('mąka (pszenna 53 %, żytnia 8 %), woda, sól')).toMatchObject({ pszenna: expect.closeTo(53, 0) as number, zytnia: expect.closeTo(8, 0) as number })
      // Of 40 % of filling 60 % is apple.
      expect(grams('nadzienie 40 % (jabłka 60 %, cukier), mąka pszenna, sól').jablka).toBeCloseTo(24, 0)
    })
  })

  it('and what 100 g has tell it better together', () => {
    const list = readIngredients('mąka pszenna, cukier, olej słonecznikowy')
    const sugar = (values: LabelValues) => sharesOf(list, values)!.find(({ name }) => name === 'cukier')!.grams
    expect(sugar(label(480, 6, 20, 68, { sugarsG: 32 }))).toBeGreaterThan(27)
    expect(sugar(label(420, 9, 10, 73, { sugarsG: 12 }))).toBeLessThan(16)
  })
})

describe('the table of ingredients', () => {
  const catalog = JSON.parse(readFileSync(join(import.meta.dirname, '../data/ingredient-catalog.json'), 'utf8')) as IngredientCatalog

  it('has the composition of every food it names, and of no other', () => {
    const named = new Set(INGREDIENTS.flatMap(([, { ndb }]) => (ndb === null ? [] : [String(ndb)])))
    expect(Object.keys(catalog.foods).toSorted()).toEqual([...named].toSorted())
    expect(catalog.meta.columns).toEqual(['name', ...COMPOSITION_KEYS])
    for (const row of Object.values(catalog.foods)) expect(row).toHaveLength(COMPOSITION_KEYS.length + 1)
  })

  it('tells one state of a thing from another', () => {
    const [fresh, dried, juice, thick] = ['jablka', 'jablka suszone', 'sok jablkowy', 'zageszczony sok jablkowy'].map((name) => knownAs(name)!)
    expect(fresh!.groups.fruit).toBeGreaterThan(0)
    expect(dried!.groups).toMatchObject({ driedFruit: expect.any(Number) as number })
    expect(dried!.composition.kcal).toBeGreaterThan(5 * fresh!.composition.kcal)
    // Without fibre it is not counted as fruit, and boiled down it is a sweetener of factories.
    expect(juice!.groups).toEqual({})
    expect([thick!.industrial, thick!.groups.addedSugar! > 40]).toEqual([true, true])
    expect(knownAs('sok jablkowy z zageszczonego soku')!.groups).toEqual({})
  })

  it('does not take one word for another', () => {
    const kcal = (name: string) => Math.round(knownAs(name)?.composition.kcal ?? -1)
    expect(kcal('cukier')).toBeGreaterThan(380)
    // Sweets are not sugar, glaze is not blue cheese, and an acid is not a sour fruit.
    expect(knownAs('cukiernia')).toBeNull()
    expect(knownAs('glazura')?.groups.cheese).toBeUndefined()
    expect(knownAs('kwasek cytrynowy')!.most).toBe(1)
    expect(knownAs('cos zupelnie innego')).toBeNull()
    // Cream cheese and a creamy gouda, the mould on a cheese and a cheese with mould.
    expect(kcal('serek smietankowy')).not.toBe(kcal('ser gouda smietankowy'))
    expect(knownAs('plesn z gatunku penicillium candidum')).toBeNull()
    expect(knownAs('ser z niebieska plesnia')!.groups.cheese).toBe(100)
    // A cut of pork named after the fish it looks like, pasta named after its eggs, and sprouts, which are no longer beans.
    expect(knownAs('poledwica lososiowa')!.groups).toMatchObject({ redMeat: expect.any(Number) as number })
    expect(knownAs('filet z lososia')!.groups).toMatchObject({ seafood: expect.any(Number) as number })
    expect(knownAs('makaron 4-jajeczny')!.groups).toMatchObject({ refinedGrain: expect.any(Number) as number })
    expect(knownAs('kielki fasoli mung')!.groups).toEqual({ vegetable: expect.any(Number) as number })
    // Olives are not their oil, and candied peel is mostly sugar.
    expect(kcal('oliwki zielone')).toBeLessThan(200)
    expect(knownAs('kandyzowana skorka pomaranczowa')!.groups.addedSugar).toBeGreaterThan(50)
  })

  it('knows that grain and pulses which were boiled hold their own weight of water and more', () => {
    for (const name of ['ciecierzyca', 'fasola biala', 'soczewica czerwona', 'ryz', 'kasza peczak']) {
      const [dry, boiled] = [knownAs(name)!, knownAs(`${name} gotowana`)!]
      expect(boiled.composition.water, name).toBe(68)
      expect(boiled.composition.kcal / dry.composition.kcal, name).toBeLessThan(0.45)
      expect(boiled.composition.iron / dry.composition.iron, name).toBeCloseTo(boiled.composition.kcal / dry.composition.kcal, 1)
    }
    // Meat and vegetables have as much after as before.
    expect(knownAs('mieso z kurczaka gotowane')!.composition.water).toBe(knownAs('mieso z kurczaka')!.composition.water)
  })

  it('takes an extract for the pinch it is', () => {
    expect(knownAs('ekstrakt z marchwi')!.most).toBe(1)
    expect(knownAs('marchew')!.most).toBeUndefined()
  })

  it('tells grain that goes into the pot from flour, by its name and by its number', () => {
    for (const name of ['ryz', 'ryz bialy', 'kasza manna', 'kuskus', 'kasza jeczmienna', 'makaron pszenny']) expect(knownAs(name)!.boiled, name).toBe(true)
    for (const name of ['maka ryzowa', 'maka pszenna', 'maka jeczmienna', 'chleb']) expect(knownAs(name)!.boiled, name).toBeUndefined()
    for (const number of [20005, 20028, 20133, 20409, 20420, 20444, 20466]) expect(knownByNumber(number)!.boiled, String(number)).toBe(true)
    for (const number of [20481, 20018, 20061]) expect(knownByNumber(number)!.boiled, String(number)).toBeUndefined()
  })

  it('says which vitamins nobody has measured, and which are not there', () => {
    // Water and sugar hold none, plants have no D and B12, and what drying leaves of C nobody can tell.
    for (const name of ['woda', 'cukier', 'ryz', 'marchew']) expect(knownAs(name)!.unknown, name).toEqual([])
    expect(knownAs('cebula suszona')).toMatchObject({ unknown: ['vitaminC'], composition: { vitaminC: 0 } })
    expect(knownAs('papryka liofilizowana')!.unknown).not.toContain('vitaminC')
  })
})

describe('how far a food has been processed', () => {
  const group = (text: string) => processingOf(readIngredients(text))

  it('is one of the four groups of NOVA', () => {
    expect(group('jabłka')).toBe(1)
    expect(group('cukier')).toBe(2)
    expect(group('mleko, sól, kultury bakterii')).toBe(3)
    expect(group('mąka pszenna, woda, sól, drożdże')).toBe(3)
    expect(group('mąka pszenna, woda, syrop glukozowo-fruktozowy, aromat')).toBe(4)
  })

  it('names every substance that puts it in the last one, and pectin does not', () => {
    expect(group('truskawki, cukier, substancja żelująca: pektyny')).toBe(3)
    expect(ofFactories('mleko, białka mleka, emulgator: E471, barwniki: karmel, kurkumina, substancja zagęszczająca: pektyny, sól')).toEqual(['białka mleka', 'e471', 'karmel', 'kurkumina'])
    expect(ofFactories('mąka pszenna, emulgatory, aromat (mleko), sole emulgujące: cytryniany sodu, kwas cytrynowy')).toEqual(['emulgatory', 'aromat', 'cytryniany sodu'])
  })

  it('does not take a vitamin or a mineral for the colour with its number', () => {
    expect(ofFactories('mąka pszenna, węglan wapnia, witaminy (ryboflawina, niacyna), aromat')).toEqual(['aromat'])
    expect(ofFactories('woda, cukier, barwnik: ryboflawina')).toEqual(['ryboflawina'])
  })

  it('counts the additives the score takes points for, each kind once, and sees nitrites', () => {
    expect(additivesIn(readIngredients('woda, aromat, barwnik: E150d, słodziki: aspartam, wzmacniacz smaku: glutaminian monosodowy'))).toBe(2)
    expect(additivesIn(readIngredients('woda, sól'))).toBe(0)
    expect(hasNitrites(readIngredients('mięso wieprzowe, sól, konserwant: azotyn sodu'))).toBe(true)
    expect(hasNitrites(readIngredients('mięso wieprzowe, sól, konserwant: E250'))).toBe(true)
    expect(hasNitrites(readIngredients('mięso wieprzowe, sól'))).toBe(false)
  })
})

describe('the score', () => {
  const alone = (name: string) => examine({ name, ingredients: null, per100: null })?.score?.value

  it('is near the published one for foods that are one thing', () => {
    // Food Compass 2.0, supplementary table: raw or as sold, without anything added.
    const published: Record<string, number> = { jabłko: 95, brokuł: 100, banan: 83, masło: 21, cukier: 1, 'mleko 3,2%': 54, jaja: 73, łosoś: 100, marchew: 100, migdały: 100, 'oliwa z oliwek': 78, soczewica: 100, 'jogurt naturalny': 76, szpinak: 100 }
    for (const [name, value] of Object.entries(published)) expect(Math.abs(alone(name)! - value), name).toBeLessThanOrEqual(7)
  })

  it('has three bands, and a word for everything that moves it', () => {
    expect([100, 70, 69, 31, 30, 1].map(scoreBand)).toEqual(['often', 'often', 'moderate', 'moderate', 'seldom', 'seldom'])
    expect(SCORE_BANDS.map((band) => scoreBand(BAND_FROM[band]))).toEqual([...SCORE_BANDS])
    const { points } = examine({ name: 'Baton', ingredients: 'cukier, syrop glukozowo-fruktozowy, tłuszcz palmowy, mąka pszenna, aromat, sól', per100: null })!.score!
    for (const reason of Object.keys(points)) expect(SCORE_REASONS).toContain(reason)
    expect(points).toMatchObject({ sugar: expect.any(Number) as number, processed: expect.any(Number) as number })
    expect(points.sugar).toBeLessThan(-10)
  })

  it('goes down with sugar, salt and additives, and up with whole grain', () => {
    const of = (ingredients: string, per100: LabelValues | null = null) => examine({ name: 'Produkt', ingredients, per100 })!.score!.value
    expect(of('mleko, kultury bakterii')).toBeGreaterThan(of('mleko, cukier 10 %, kultury bakterii') + 10)
    expect(of('mleko, cukier 10 %, kultury bakterii')).toBeGreaterThan(of('mleko, cukier 10 %, aromat, barwnik: karminy, kultury bakterii') + 5)
    expect(of('mąka pszenna pełnoziarnista, woda, sól')).toBeGreaterThan(of('mąka pszenna, woda, sól') + 15)
    const bread = 'mąka pszenna, woda, sól, drożdże'
    expect(of(bread, label(250, 8, 1.5, 50, { saltG: 0.6 }))).toBeGreaterThan(of(bread, label(250, 8, 1.5, 50, { saltG: 2.6 })))
  })

  it('is not counted for what has hardly any energy, nor for what is used by the pinch', () => {
    const nothing: ScoredFood = { per100: { ...knownAs('woda')!.composition }, groups: {}, processing: 1, additives: 0, dairy: false, fried: false, fermented: 0, nitrites: 0 }
    expect(foodScore(nothing)).toBeNull()
    expect(alone('sól')).toBeUndefined()
    expect(examine({ name: 'Przyprawa do kurczaka', ingredients: 'sól, papryka słodka, czosnek, kurkuma', per100: null })!.score).toBeNull()
    expect(examine({ name: 'Ciastka z przyprawami', ingredients: 'mąka pszenna, cukier, masło, przyprawy, sól', per100: null })!.score).not.toBeNull()
  })

  it('takes the values of the label for what they say, and the ingredients for the rest', () => {
    const { composition } = examine({ name: 'Ser gouda', ingredients: 'mleko, sól, kultury bakterii', per100: label(356, 25, 27, 2, { satFatG: 18, saltG: 1.6 }) })!
    expect(composition).toMatchObject({ kcal: 356, protein: 25, fat: 27, satFat: 18, sodium: 640 })
    expect(composition.calcium).toBeGreaterThan(500)
  })
})

describe('refined grain', () => {
  const grain = (name: string, ingredients: string | null = null, per100: LabelValues | null = null) => examine({ name, ingredients, per100 })!.brings.groups.refinedGrain
  const score = (name: string, ingredients: string | null = null, per100: LabelValues | null = null) => examine({ name, ingredients, per100 })!.score!.value

  it('costs nothing in rice, groats and pasta that go into the pot', () => {
    for (const name of ['Ryż basmati', 'Kasza manna', 'Kuskus', 'Kasza jęczmienna perłowa', 'Makaron świderki']) expect(grain(name), name).toBe(0)
    // Of pasta the list says flour.
    expect(grain('Makaron świderki', 'mąka makaronowa pszenna')).toBe(0)
    expect(grain('Makaron muszelki', 'semolina z pszenicy durum', label(355, 12, 1.5, 72))).toBe(0)
    // White rice is in the middle: neither praised nor marked down.
    const basmati = score('Ryż basmati długoziarnisty', null, label(352, 7.8, 0.8, 78, { sugarsG: 0.3, satFatG: 0.2, saltG: 0.01 }))
    expect(basmati).toBeGreaterThanOrEqual(45)
    expect(basmati).toBeLessThan(70)
    expect(score('Ryż brązowy')).toBeGreaterThan(basmati + 15)
  })

  it('costs nothing in a dish that was boiled, or that is still to be', () => {
    expect(grain('Kurczak z ryżem', 'ryż gotowany 50 %, kurczak 30 %, woda, sól', label(130, 9, 2, 19))).toBe(0)
    expect(grain('Ryż z warzywami', 'ryż 60 %, marchew, groszek, sól', label(340, 8, 1, 74))).toBe(0)
    // The flour in the same dish does cost.
    expect(grain('Kurczak z ryżem w sosie', 'ryż gotowany 40 %, kurczak 30 %, woda, mąka pszenna 5 %, sól', label(140, 9, 2, 20))).toBeGreaterThan(0)
  })

  it('costs as much as in the paper in flour, bread, puffed grain and breakfast cereals', () => {
    expect(grain('Mąka pszenna')).toBeGreaterThan(5)
    expect(grain('Bułka', 'mąka pszenna, woda, sól, drożdże')).toBeGreaterThan(3)
    expect(grain('Wafle ryżowe', 'ryż biały, sól', label(385, 8, 3, 80))).toBeGreaterThan(3)
    expect(grain('Chrupki kukurydziane', 'kasza kukurydziana', label(380, 7, 1, 85))).toBeGreaterThan(3)
    expect(grain('Musli chrupiące', 'płatki ryżowe, cukier, olej słonecznikowy', label(420, 6, 10, 76))).toBeGreaterThan(1)
  })

  it('is whole grain when the name says so, and pulses when they were milled', () => {
    const whole = examine({ name: 'Mąka orkiszowa pełnoziarnista', ingredients: 'mąka orkiszowa', per100: null })!.brings.groups
    expect([whole.refinedGrain, whole.wholeGrain! > 5]).toEqual([0, true])
    const lentils = examine({ name: 'Makaron z soczewicy czerwonej', ingredients: 'mąka z czerwonej soczewicy', per100: label(340, 25, 2, 50, { fiberG: 6 }) })!
    expect([lentils.brings.groups.refinedGrain, lentils.brings.groups.legume! > 1]).toEqual([0, true])
    expect(lentils.score!.value).toBeGreaterThan(85)
  })
})

describe('what was made of something wetter or drier than its list says', () => {
  const has = (name: string, ingredients: string, per100: LabelValues) => examine({ name, ingredients, per100 })!.brings

  it('is tofu, and not the soya and the water it was pressed out of', () => {
    const { composition, groups } = has('Tofu naturalne', 'woda, ziarna soi 40 %, substancja zestalająca: siarczan wapnia', label(130, 14, 8, 1.5))
    expect(composition.iron).toBeLessThan(4)
    expect(composition.calcium).toBeGreaterThan(200)
    expect(groups.legume).toBeGreaterThan(0)
  })

  it('is cheese, with what was added to it', () => {
    const plain = has('Ser gouda', 'mleko, sól, kultury bakterii', label(356, 25, 27, 2))
    const withNuts = has('Ser gouda z orzechami', 'mleko, orzechy włoskie 5 %, sól, kultury bakterii', label(370, 24, 29, 2))
    expect([plain.milk, plain.fermented]).toEqual([1, 1])
    expect(plain.composition.calcium).toBeGreaterThan(500)
    expect(withNuts.groups.nuts).toBeGreaterThan(0.1)
    expect(withNuts.composition.calcium).toBeGreaterThan(400)
    // Yoghurt stays as wet as its milk.
    expect(has('Jogurt naturalny', 'mleko, kultury bakterii', label(61, 4.3, 3, 4.7)).composition.calcium).toBeLessThan(200)
  })

  it('is milk with its proteins, which hold calcium, and of their vitamins nobody knows', () => {
    const plain = has('Koktajl waniliowy', 'mleko odtłuszczone, aromat', label(35, 3.6, 0, 5))
    const strong = has('Koktajl waniliowy', 'mleko odtłuszczone, białka mleka 7 %, aromat', label(60, 10, 0, 5))
    expect(strong.composition.calcium).toBeGreaterThan(plain.composition.calcium + 80)
    expect(plain.unknown.vitaminB12).toBeLessThan(0.01)
    expect(strong.unknown.vitaminB12).toBeGreaterThan(0.2)
    // Yoghurt is known by its name also with more protein in it.
    const yoghurt = has('Jogurt wysokobiałkowy', 'mleko odtłuszczone, białka mleka 7 %, kultury bakterii', label(60, 10, 0, 5))
    expect([yoghurt.milk, yoghurt.unknown.vitaminB12]).toEqual([1, 0])
  })

  it('is as fat as its label says, and has the vitamins of that fat', () => {
    const [skimmed, full] = [0, 9].map((fatG) => has('Twaróg', 'mleko, kultury bakterii', label(70 + 9 * fatG, 18, fatG, 3)).composition)
    expect(skimmed!.vitaminA).toBe(0)
    expect(full!.vitaminA).toBeGreaterThan(50)
    expect(full!.vitaminB2).toBe(skimmed!.vitaminB2)
  })

  it('is beans from a tin, though the list says beans and no more', () => {
    const tin = label(98, 6.5, 0.5, 13, { fiberG: 6 })
    const dry = has('Fasola biała', 'fasola biała', label(333, 23, 0.9, 45, { fiberG: 15 }))
    for (const list of ['fasola biała', 'fasola biała, woda, sól']) {
      const boiled = has('Fasola biała', list, tin)
      expect(boiled.composition.potassium, list).toBeLessThan(dry.composition.potassium / 2)
      expect(boiled.groups.legume, list).toBeLessThan(dry.groups.legume! / 2)
    }
  })

  it('knows of how much of it nobody has measured a vitamin', () => {
    const { unknown } = has('Suszona cebula z olejem', 'cebula suszona 90 %, olej rzepakowy', label(420, 8, 10, 74))
    expect(unknown.vitaminC).toBeGreaterThan(0.5)
    expect(unknown.potassium).toBe(0)
  })
})

describe('a food that needs no list', () => {
  const plain = (name: string, category: string | null, ingredients: string | null = null) => {
    const food = plainFood({ name, category, ingredients })
    return food && [Math.round(asOnLabel(food.known.composition).kcal), food.fresh]
  }

  it('is fruit, vegetables, meat and fish, and what kitchens keep', () => {
    expect(plain('Banan', 'fruits')).toEqual([89, true])
    expect(plain('Papryka czerwona słodka', 'vegetables')![0]).toBeLessThan(40)
    expect(plain('Filet z piersi kurczaka bez skóry', 'poultry')![0]).toBeLessThan(140)
    expect(plain('Karkówka bez kości', null)).toMatchObject([expect.any(Number), true])
    expect(plain('Mąka pszenna typ 450', 'grains')).toMatchObject([expect.any(Number), false])
    expect(plain('Makaron świderki', 'grains')![0]).toBeGreaterThan(330)
    expect(plain('Woda gazowana', 'beverages')).toEqual([0, false])
    // A bunch of herbs is a vegetable, though it stands with the spices.
    expect(plain('Bazylia w doniczce', 'spices')![0]).toBeLessThan(60)
  })

  it('is not one that has more in it than its name says', () => {
    for (const [name, category] of [['Kurczak w panierce', 'poultry'], ['Szynka wieprzowa pieczona', 'pork'], ['Pomidory 400/240 g', 'vegetables'], ['Makaron carbonara', 'meals'], ['Jajko Kinder', 'sweets'], ['Mleko czekoladowe', 'dairy_eggs'], ['Woda o smaku cytrynowym', 'beverages'], ['Papryka słodka mielona', 'spices']] as const) expect(plain(name, category), name).toBeNull()
    // Of salmon, and with salmon.
    expect(plain('Filet z łososia', 'fish')).not.toBeNull()
    for (const [name, category] of [['Pierogi z łososiem', 'fish'], ['Pierogi, łosoś i szpinak', 'fish'], ['Ryż z kurczakiem', 'poultry'], ['Pierś z kurczaka z szynką', 'poultry']] as const) expect(plain(name, category), name).toBeNull()
  })

  it('is not ham or fish that comes cured, smoked or fried without the name saying so', () => {
    for (const [name, category] of [['Szynka wykwintna', 'pork'], ['Polędwica sopocka', 'pork'], ['Polędwica surowa wędzona', 'pork'], ['Boczek wędzony', 'pork'], ['Filety śledziowe', 'fish'], ['Frytki karbowane', 'vegetables'], ['Karkówka prosto do piekarnika', 'pork']] as const) expect(plain(name, category), name).toBeNull()
    for (const [name, category] of [['Szynka wieprzowa bez kości', 'pork'], ['Polędwica wołowa', 'beef']] as const) expect(plain(name, category), name).not.toBeNull()
    // So little of it is slices for bread.
    const ham = (amount: number) => plainFood({ name: 'Szynka wieprzowa', category: 'pork', ingredients: null, amount, unit: 'g' })
    expect([ham(150), ham(1000)?.fresh]).toEqual([null, true])
  })

  it('cannot have nothing in it, nor when dry what it has once cooked', () => {
    const has = (kcal: number, carbsG: number) => ({ kcal, proteinG: 0, fatG: 0, carbsG })
    const can = (name: string, category: string, kcal: number, carbsG = kcal / 4) => canHave(has(kcal, carbsG), { name, category })
    expect([can('Pinsa z szynką', 'baked', 0), can('Cola zero', 'beverages', 0), can('Sól morska', 'spices', 0), can('Kawa mielona', 'beverages', 0), can('Erytrytol', 'sweets', 0, 99)]).toEqual([false, true, true, false, true])
    // Only the energy is missing.
    expect([can('Cola', 'beverages', 0, 10.6), can('Śmietanka do kawy', 'dairy_eggs', 0, 4.5)]).toEqual([false, false])
    expect([can('Makaron penne', 'grains', 156), can('Makaron penne', 'grains', 350), can('Kasza gryczana prażona', 'grains', 104), can('Płatki owsiane', 'grains', 60)]).toEqual([false, true, false, false])
    expect([can('Makaron konjac', 'grains', 6), can('Ryż basmati gotowy w 2 minuty', 'grains', 150), can('Kaszanka', 'sausages', 175), can('Makaron z sosem', 'meals', 120)]).toEqual([true, true, true, true])
    expect([can('Posiłek w formie batona', 'meals', 100), can('Batonik daktylowy', 'sweets', 330), can('Szynkowa baton', 'sausages', 160), can('Batonada', 'beverages', 40)]).toEqual([false, true, true, true])
    expect(plain('Kasza gryczana prażona', 'grains')![0]).toBeGreaterThan(330)
  })

  it('may have a list that says no more than the name', () => {
    expect(plain('Migdały', null, 'migdały')).not.toBeNull()
    expect(plain('Orzechy włoskie', 'nuts_seeds', 'orzechy włoskie, olej rzepakowy, sól')).toBeNull()
  })
})

describe('the score a screen shows', () => {
  const wanted = { brand: null, ingredients: null, per100: null, category: null, estimated: false }

  it('says why, and which ingredients are of factories, in the words of the list', () => {
    const score = scoreOf({ ...wanted, name: 'Ciastka maślane', ingredients: 'mąka PSZENNA, Syrop glukozowo-fruktozowy, tłuszcz palmowy, cukier, aromaty, sól', per100: label(490, 6, 23, 64, { sugarsG: 25, satFatG: 11, saltG: 0.8 }) })!
    expect(score.basis).toBe('counted')
    expect(scoreBand(score.value)).toBe('seldom')
    expect(score.lowers).toContain('sugar')
    expect(score.lowers.length).toBeLessThanOrEqual(3)
    expect(score.industrial).toEqual(['syrop glukozowo-fruktozowy', 'aromaty'])
  })

  it('names a substance and not what it is there for, with the marks it is printed with', () => {
    const score = scoreOf({ ...wanted, name: 'Chipsy', ingredients: "ziemniaki, olej słonecznikowy, sól, wzmacniacze smaku: glutaminian monosodowy, 5'-rybonukleotydy disodowe; barwnik: ekstrakt z papryki, emulgator (E471)", per100: label(530, 6, 32, 53, { sugarsG: 2, satFatG: 3, saltG: 1.5 }) })!
    expect(score.industrial).toEqual(['glutaminian monosodowy', "5'-rybonukleotydy disodowe", 'ekstrakt z papryki', 'e471'])
  })

  it('says when the values were an estimate, or there were none', () => {
    const bread = { ...wanted, name: 'Chleb', ingredients: 'mąka pszenna, woda, sól' }
    expect(scoreOf({ ...bread, per100: label(250, 8, 1.5, 50), estimated: true })!.basis).toBe('estimated')
    expect(scoreOf(bread)!.basis).toBe('estimated')
    expect(scoreOf({ ...wanted, name: 'Banan', category: 'fruits' })).toMatchObject({ basis: 'counted', industrial: [] })
  })

  it('is not given to water, coffee, tea, spices, food for babies and what is taken by the dose', () => {
    const not: [string, string | null, string | null][] = [
      ['Woda mineralna gazowana', 'beverages', null],
      ['Kawa mielona', 'beverages', null],
      ['Herbata czarna', 'beverages', null],
      ['Ceylon Premium Tea', 'beverages', null],
      ['Pieprz czarny mielony', 'spices', null],
      ['Przyprawa do gyrosa', 'spices', 'sól, papryka, czosnek, kurkuma, kolendra'],
      ['Deserek dla dzieci jabłko', null, 'jabłka'],
      ['Magnez 400 mg', null, 'magnez, cukier, skrobia']
    ]
    for (const [name, category, ingredients] of not) expect(scoreOf({ ...wanted, name, category, ingredients }), name).toBeNull()
  })
})
