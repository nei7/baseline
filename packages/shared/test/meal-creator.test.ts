import { describe, expect, it } from 'vitest'
import { type Aisle, TAP_WATER, goesInto, mealsFrom, namesToGet } from '../src'

const answers = (rows: [string, string, Aisle][]) => rows.map(([wanted, name, aisle]) => [wanted, name, goesInto(wanted, { name, aisle })])
const all = (rows: [string, string, Aisle][], answer: boolean) => expect(answers(rows)).toEqual(rows.map(([wanted, name]) => [wanted, name, answer]))

describe('goesInto', () => {
  it('takes another kind of the same thing, where any kind does', () => {
    all([
      ['Makaron spaghetti, suchy', 'Makaron pełnoziarnisty świderki 500 g (Kłosek)', 'dry'],
      ['Kiełbasa wędzona wieprzowo-wołowa', 'kiełbasa śląska', 'meat'],
      ['Ryż biały długoziarnisty, suchy', 'Ryż jaśminowy 500 g', 'dry'],
      ['Łosoś atlantycki hodowlany, surowy', 'Łosoś świeży filet ze skórą kg', 'fish'],
      ['Pomidor podłużny (roma), surowy', 'pomidory malinowe', 'produce'],
      ['Oliwki czarne z zalewy, odsączone', 'Oliwki zielone drylowane 160 g', 'canned']
    ], true)
  })

  it('takes a kind of a family only when it says the same kind', () => {
    all([['Kasza gryczana palona, sucha', 'Kasza gryczana biała 4 x 100 g', 'dry'], ['Kasza jęczmienna perłowa, sucha', 'Kasza pęczak jęczmienny 400 g', 'dry'], ['Jogurt naturalny pełnotłusty', 'Jogurt naturalny typu greckiego 400 g', 'dairy'], ['Serek wiejski pełnotłusty', 'Serek wiejski bez laktozy 200 g', 'dairy']], true)
    all([['Kasza jaglana, sucha', 'Kasza gryczana prażona 400 g', 'dry'], ['Ser feta', 'Ser żółty w plastrach', 'dairy'], ['Sok z cytryny', 'sok jabłkowy', 'drinks'], ['Jogurt naturalny pełnotłusty', 'Jogurt malina granat 280 g', 'dairy'], ['Bułka tarta', 'Bułka kajzerka', 'bakery'], ['Czekolada gorzka 70–85% kakao', 'Czekolada mleczna 90 g', 'sweets']], false)
  })

  it('takes frozen for fresh, but not smoked, pickled or ground for it', () => {
    all([['Truskawki mrożone', 'truskawki', 'produce'], ['Brokuły, surowe', 'brokuły mrożone', 'frozen']], true)
    all([['Łosoś atlantycki hodowlany, surowy', 'Łosoś norweski wędzony plastry 150 g', 'fish'], ['Ogórek ze skórką, surowy', 'ogórki kiszone', 'produce'], ['Papryka czerwona, surowa', 'Papryka słodka mielona 16 g', 'seasoning'], ['Masło niesolone', 'Masło orzechowe smooth 945 g', 'dry'], ['Mleko 2% tłuszczu', 'mleko czekoladowe', 'dairy'], ['Jajko kurze całe, surowe', 'jajko czekoladowe', 'sweets']], false)
  })

  it('knows from the shelf what a name leaves out', () => {
    all([['Ciecierzyca z puszki, odsączona', 'Ciecierzyca 540 g (Bonduelle)', 'canned'], ['Fasola czerwona kidney ciemna z puszki, odsączona', 'Fasola czerwona konserwowa 400 g', 'canned'], ['Pomidory krojone z puszki', 'Pomidory krojone 400 g', 'canned'], ['Koncentrat pomidorowy bez soli', 'Koncentrat pomidorowy 190 g', 'canned'], ['Oregano suszone', 'Oregano 8 g', 'seasoning'], ['Curry w proszku', 'Curry 20 g', 'seasoning']], true)
    all([['Pomidor, surowy', 'Pomidory krojone 400 g', 'canned'], ['Ogórek ze skórką, surowy', 'Ogórki kozackie 850 g', 'canned'], ['Papryka czerwona, surowa', 'Papryka słodka 20 g', 'seasoning'], ['Papryka ostra mielona (cayenne)', 'Papryka słodka 20 g', 'seasoning']], false)
  })

  it('does not take a filled or flavoured thing for a plain one', () => {
    all([['Kiełbasa wędzona wieprzowo-wołowa', 'Kiełbasa śląska z cheddarem 450 g', 'meat'], ['Makaron spaghetti, suchy', 'Makaron na patelnię penne z serem 450 g', 'frozen'], ['Łosoś atlantycki hodowlany, surowy', 'Łosoś atlantycki kawałki w sosie pomidorowym 150 g', 'fish']], false)
    expect(goesInto('Marchew, surowa', { name: '2 x 1', aisle: 'other' })).toBe(false)
  })
})

describe('mealsFrom', () => {
  const leczo = { name: 'Leczo', needs: ['Kiełbasa wędzona wieprzowo-wołowa', 'Papryka czerwona, surowa', 'Cebula, surowa', 'Sól kuchenna jodowana', 'Pieprz czarny'] }
  const pasta = { name: 'Makaron z papryką', needs: ['Makaron spaghetti, suchy', 'Papryka czerwona, surowa', 'Papryka czerwona, surowa', TAP_WATER] }
  const salad = { name: 'Sałatka', needs: ['Papryka czerwona, surowa', 'Ser feta', 'Oliwa z oliwek', 'Cebula, surowa'] }
  const soup = { name: 'Zupa', needs: ['Buraki, surowe'] }
  const recipes = [salad, soup, leczo, pasta]
  const from = (...names: [string, Aisle][]) => mealsFrom(recipes, (recipe) => recipe.needs, names.map(([name, aisle]) => ({ name, aisle }))).map(({ recipe, uses, needs }) => [recipe.name, uses, needs])

  it('puts those that use the most first, then those that need the least, and says what they need', () => {
    expect(from(['papryka żółta', 'produce'], ['kiełbasa śląska', 'meat'])).toEqual([
      ['Leczo', ['kiełbasa śląska', 'papryka żółta'], ['Cebula']],
      ['Makaron z papryką', ['papryka żółta'], ['Makaron spaghetti']],
      ['Sałatka', ['papryka żółta'], ['Ser feta', 'Oliwa z oliwek', 'Cebula']]
    ])
  })

  it('counts a thing once, and two of a kind as one where the dish asks for one', () => {
    expect(from(['papryka żółta', 'produce'], ['papryka czerwona', 'produce'], ['Makaron świderki 500 g', 'dry'])[0]).toEqual(['Makaron z papryką', ['Makaron świderki 500 g', 'papryka żółta'], []])
  })

  it('has nothing for things no recipe uses, or for nothing', () => {
    expect(from(['Cola 1 l', 'drinks'])).toEqual([])
    expect(from()).toEqual([])
  })
})

describe('namesToGet', () => {
  it('leaves out what every kitchen has, and the state of the rest', () => {
    expect(namesToGet(['Sól kuchenna jodowana', 'Marchew, surowa', 'Pieprz czarny', TAP_WATER, 'Marchew, surowa', 'Papryka słodka mielona'])).toEqual(['Marchew', 'Papryka słodka mielona'])
  })
})
