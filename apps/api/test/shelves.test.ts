/** Where a product of any shop stands with us: by the words of its shelf and of its name, for no two shops call their shelves the same. */
import { type Aisle, FOOD_CATEGORIES, type FoodCategory } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { placeOn } from '../src/products/shelves'

const CHILDREN = { category: null, aisle: 'other', forChildren: true }

/** [a name, the category, the aisle], as a shop writes it that says no shelf. */
const BY_NAME: [string, FoodCategory, Aisle][] = [
  ['Pomidory malinowe 500 g', 'vegetables', 'produce'],
  ['Ogórki konserwowe 900 g', 'vegetables', 'canned'],
  ['Oliwki zielone bez pestek 340 g', 'vegetables', 'canned'],
  ['Podgrzybki suszone 40 g', 'vegetables', 'dry'],
  ['Banany luz', 'fruits', 'produce'],
  ['Ananas w syropie plastry 565 g', 'fruits', 'canned'],
  ['Śliwki suszone bez pestek 200 g', 'fruits', 'dry'],
  ['Mleko UHT 3,2% 1 l', 'dairy_eggs', 'dairy'],
  ['Jaja z wolnego wybiegu M 10 szt.', 'dairy_eggs', 'dairy'],
  ['Jogurt typu greckiego 400 g', 'dairy_eggs', 'dairy'],
  ['Filet z piersi kurczaka ok. 600 g', 'poultry', 'meat'],
  ['Antrykot wołowy bez kości', 'beef', 'meat'],
  ['Karkówka wieprzowa w plastrach', 'pork', 'meat'],
  ['Udziec jagnięcy 1 kg', 'lamb_game', 'meat'],
  ['Kiełbasa śląska 500 g', 'sausages', 'meat'],
  ['Szynka gotowana w plastrach 120 g', 'sausages', 'meat'],
  ['Pasztet drobiowy w puszce 155 g', 'sausages', 'canned'],
  ['Łosoś atlantycki wędzony 100 g', 'fish', 'fish'],
  ['Tuńczyk kawałki w sosie własnym 170 g', 'fish', 'canned'],
  ['Ciecierzyca 400 g', 'legumes', 'dry'],
  ['Fasola czerwona w puszce 400 g', 'legumes', 'canned'],
  ['Orzechy włoskie łuskane 200 g', 'nuts_seeds', 'dry'],
  ['Masło orzechowe kremowe 350 g', 'nuts_seeds', 'dry'],
  ['Płatki owsiane górskie 500 g', 'grains', 'dry'],
  ['Makaron świderki 500 g', 'grains', 'dry'],
  ['Mąka pszenna typ 550 1 kg', 'grains', 'dry'],
  ['Chleb żytni krojony 450 g', 'baked', 'bakery'],
  ['Wafle ryżowe naturalne 130 g', 'baked', 'bakery'],
  ['Olej rzepakowy 1 l', 'fats_oils', 'seasoning'],
  ['Margaryna do pieczenia 250 g', 'fats_oils', 'dairy'],
  ['Baton z orzechami 40 g', 'sweets', 'sweets'],
  ['Czekolada mleczna 100 g', 'sweets', 'sweets'],
  ['Lody śmietankowe 1 l', 'sweets', 'frozen'],
  ['Chipsy ziemniaczane o smaku papryki 140 g', 'snacks', 'sweets'],
  ['Sok pomarańczowy 1 l', 'beverages', 'drinks'],
  ['Kawa mielona 250 g', 'beverages', 'drinks'],
  ['Ketchup łagodny 480 g', 'soups_sauces', 'seasoning'],
  ['Mleczko kokosowe 400 ml', 'soups_sauces', 'canned'],
  ['Pieprz czarny mielony 20 g', 'spices', 'seasoning'],
  ['Bazylia świeża w doniczce', 'spices', 'produce'],
  ['Drożdże piekarskie 100 g', 'spices', 'dairy'],
  ['Pierogi z kapustą i grzybami 400 g', 'meals', 'other'],
  ['Hummus klasyczny 200 g', 'meals', 'other']
]

describe('a name alone', () => {
  it.each(BY_NAME)('%s: %s, %s', (name, category, aisle) => {
    expect(placeOn([], name)).toEqual({ category, aisle })
  })

  it('knows every category', () => {
    expect(new Set(BY_NAME.map(([, category]) => category))).toEqual(new Set(FOOD_CATEGORIES))
  })

  it('is read by its head, not by what is in the thing or what it tastes of', () => {
    expect(placeOn([], 'Sos pomidorowy z bazylią')?.category).toBe('soups_sauces')
    expect(placeOn([], 'Zupa krem z pomidorów')?.category).toBe('meals')
    expect(placeOn([], 'Chipsy o smaku zielonej cebulki')?.category).toBe('snacks')
    expect(placeOn([], 'Jogurt truskawkowy')?.category).toBe('dairy_eggs')
  })

  it('that begins with those who made the thing is read further', () => {
    expect(placeOn([], 'Kowalski i Synowie sos czosnkowy 250 ml')?.category).toBe('soups_sauces')
  })

  it('says the animal, and what was made of it', () => {
    expect(placeOn([], 'Mięso mielone z indyka 400 g')?.category).toBe('poultry')
    expect(placeOn([], 'Mięso mielone 400 g')).toEqual({ category: null, aisle: 'meat' })
    expect(placeOn([], 'Schab wieprzowy bez kości')?.category).toBe('pork')
    expect(placeOn([], 'Schab pieczony w plastrach')?.category).toBe('sausages')
    expect(placeOn([], 'Kurczak w sosie słodko-kwaśnym z ryżem 350 g')?.category).toBe('meals')
    expect(placeOn([], 'Bezmięsne mielone 200 g')?.category).toBe('meals')
  })

  it('of nuts or fruits in chocolate is of sweets', () => {
    expect(placeOn([], 'Migdały w czekoladzie 100 g')?.category).toBe('sweets')
    expect(placeOn([], 'Śliwki w mlecznej czekoladzie')?.category).toBe('sweets')
  })

  it('without a word we know has no category', () => {
    expect(placeOn([], 'Fantazja 200 g')).toEqual({ category: null, aisle: 'other' })
  })
})

describe('a shelf', () => {
  it('says what a name does not', () => {
    expect(placeOn(['Napoje', 'Wody gazowane'], 'Źródełko 1,5 l')).toEqual({ category: 'beverages', aisle: 'drinks' })
    expect(placeOn(['Mięso', 'Wieprzowina'], 'Łopatka bez kości')).toEqual({ category: 'pork', aisle: 'meat' })
  })

  it('that says nothing leaves it to the wider one, and then to the name', () => {
    expect(placeOn(['Nabiał', 'Bez laktozy'], 'Wiejskie 200 g')?.category).toBe('dairy_eggs')
    expect(placeOn(['Produkty świeże', 'Bio'], 'Marchew 1 kg')?.category).toBe('vegetables')
    expect(placeOn(['Boże Narodzenie', 'Promocje'], 'Pierniki w lukrze')?.category).toBe('sweets')
  })

  it('is right about a taste in a name, and wrong about a plain noun', () => {
    expect(placeOn(['Słodycze', 'Żelki'], 'Kwaśne jabłuszka i wiśnie')?.category).toBe('sweets')
    expect(placeOn(['Warzywa i owoce'], 'Hummus z suszonymi pomidorami')?.category).toBe('meals')
    expect(placeOn(['Przyprawy'], 'Ketchup pikantny')?.category).toBe('soups_sauces')
  })

  it('named after what its things are for says nothing of what they are', () => {
    expect(placeOn(['Dodatki', 'Do zup i sosów'], 'Śmietanka 18%')?.category).toBe('dairy_eggs')
    expect(placeOn(['Do pieczenia'], 'Rodzynki 100 g')?.category).toBe('fruits')
  })

  it('of frozen things is in the frozen aisle, whatever is on it', () => {
    expect(placeOn(['Mrożonki', 'Warzywa'], 'Brokuły różyczki 450 g')).toEqual({ category: 'vegetables', aisle: 'frozen' })
    expect(placeOn(['Mrożonki'], 'Pizza z szynką')).toEqual({ category: 'meals', aisle: 'frozen' })
    expect(placeOn(['Mrożonki'], 'Fantazja 200 g')).toEqual({ category: null, aisle: 'frozen' })
    expect(placeOn(['Napoje', 'Herbata mrożona'], 'Herbata cytrynowa 1,5 l')).toEqual({ category: 'beverages', aisle: 'drinks' })
  })

  it('of tins and jars is in their aisle', () => {
    expect(placeOn(['Konserwy'], 'Groszek zielony 400 g')).toEqual({ category: 'vegetables', aisle: 'canned' })
    expect(placeOn(['Ryby', 'Konserwy rybne'], 'Szprot po gdańsku')).toEqual({ category: 'fish', aisle: 'canned' })
    expect(placeOn(['Ryby', 'Przetwory rybne'], 'Śledź w śmietanie')).toEqual({ category: 'fish', aisle: 'fish' })
  })

  it('of things to bake at home has powders, not cakes', () => {
    expect(placeOn(['Ciasta w proszku'], 'Sernik na zimno 200 g')).toEqual({ category: 'grains', aisle: 'dry' })
    expect(placeOn(['Cukiernia'], 'Sernik krakowski')).toEqual({ category: 'baked', aisle: 'bakery' })
  })
})

describe('no food', () => {
  it.each([
    ['Piwo jasne pełne 0,5 l'],
    ['Wino czerwone wytrawne 0,75 l'],
    ['Wódka czysta 0,5 l'],
    ['Papierosy cienkie'],
    ['Karma dla kota z łososiem 400 g'],
    ['Przysmak dla psa z kurczakiem'],
    ['Suplement diety magnez 60 tabletek'],
    ['Odżywka białkowa czekoladowa 700 g'],
    ['Szampon do włosów z miodem 400 ml'],
    ['Pasta do zębów miętowa 75 ml'],
    ['Płyn do mycia naczyń cytrynowy 900 ml'],
    ['Patelnia ceramiczna 28 cm'],
    ['Zabawka pluszowa'],
    ['Kwiaty cięte tulipany 9 szt.'],
    ['Karta podarunkowa 100 zł']
  ])('%s', (name) => {
    expect(placeOn([], name)).toBeNull()
  })

  it('by its shelf, though the name could be of food', () => {
    expect(placeOn(['Alkohole', 'Piwa'], 'Jasne pełne 0,5 l')).toBeNull()
    expect(placeOn(['Kosmetyki', 'Mydła'], 'Miód i mleko 100 g')).toBeNull()
    expect(placeOn(['Dla zwierząt', 'Psy'], 'Wołowina z marchewką 400 g')).toBeNull()
  })

  it('is not said of beer without alcohol, of chocolates with it, of vinegar and of herbs in a pot', () => {
    expect(placeOn(['Alkohole', 'Piwa bezalkoholowe'], 'Jasne 0,0% 0,5 l')).toEqual({ category: 'beverages', aisle: 'drinks' })
    expect(placeOn([], 'Piwo bezalkoholowe alk. do 0,5% obj.')).toEqual({ category: 'beverages', aisle: 'drinks' })
    expect(placeOn(['Słodycze', 'Bombonierki'], 'Wiśnie w likierze czekoladki')?.category).toBe('sweets')
    expect(placeOn([], 'Ocet winny 500 ml')?.category).toBe('spices')
    expect(placeOn(['Owoce i warzywa', 'Zioła'], 'Bazylia w doniczce')).toEqual({ category: 'spices', aisle: 'produce' })
  })
})

describe('food for small children', () => {
  it('is known by its shelf, by the age and by those who make nothing else', () => {
    expect(placeOn(['Dziecko', 'Obiadki dla niemowląt'], 'Marchewka z ryżem 125 g')).toEqual(CHILDREN)
    expect(placeOn([], 'Deserek jabłko z bananem po 6. miesiącu 125 g')).toEqual(CHILDREN)
    expect(placeOn([], 'Mleko następne 2 800 g')).toEqual(CHILDREN)
  })

  it('is not all that is made for them', () => {
    expect(placeOn(['Dla dzieci'], 'Jogurt truskawkowy z żyrafą')).toEqual({ category: 'dairy_eggs', aisle: 'dairy' })
    expect(placeOn(['Dla dzieci'], 'Fantazja 200 g')).toEqual(CHILDREN)
    expect(placeOn(['Dziecko', 'Pieluchy'], 'Pieluchy od 6 miesięcy')).toBeNull()
  })
})
