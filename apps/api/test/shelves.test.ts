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
  ['Jagody goji 100 g', 'fruits', 'dry'],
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
  ['Dynia pestki 100 g', 'nuts_seeds', 'dry'],
  ['Płatki owsiane górskie 500 g', 'grains', 'dry'],
  ['Makaron świderki 500 g', 'grains', 'dry'],
  ['Mąka pszenna typ 550 1 kg', 'grains', 'dry'],
  ['Chleb żytni krojony 450 g', 'baked', 'bakery'],
  ['Wafle ryżowe naturalne 130 g', 'baked', 'bakery'],
  ['Olej rzepakowy 1 l', 'fats_oils', 'seasoning'],
  ['Margaryna do pieczenia 250 g', 'fats_oils', 'dairy'],
  ['Baton z orzechami 40 g', 'sweets', 'sweets'],
  ['Jajko z mlecznej czekolady z niespodzianką 20 g', 'sweets', 'sweets'],
  ['Ferrero Rocher jajko 100 g', 'sweets', 'sweets'],
  ['Czekolada mleczna 100 g', 'sweets', 'sweets'],
  ['Lody śmietankowe 1 l', 'sweets', 'frozen'],
  ['Chipsy ziemniaczane o smaku papryki 140 g', 'snacks', 'sweets'],
  ['Sok pomarańczowy 1 l', 'beverages', 'drinks'],
  ['Kawa mielona 250 g', 'beverages', 'drinks'],
  ['Ketchup łagodny 480 g', 'soups_sauces', 'seasoning'],
  ['Mleczko kokosowe 400 ml', 'soups_sauces', 'canned'],
  ['Produkt kokosowy 18% tłuszczu 400 ml', 'soups_sauces', 'canned'],
  ['Pasta zielone curry 100 g', 'soups_sauces', 'seasoning'],
  ['Pieprz czarny mielony 20 g', 'spices', 'seasoning'],
  ['Bazylia świeża w doniczce', 'spices', 'produce'],
  ['Drożdże piekarskie 100 g', 'spices', 'dairy'],
  ['Pierogi z kapustą i grzybami 400 g', 'meals', 'other'],
  ['Frytki karbowane 750 g', 'meals', 'frozen'],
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

  it('is what two of its words are together, not what the first of them is', () => {
    expect(placeOn([], 'Płatki śniadaniowe w formie batonika 25 g')?.category).toBe('sweets')
    expect(placeOn([], 'Makaron na patelnię ze szpinakiem 450 g')?.category).toBe('meals')
    expect(placeOn([], 'Sos rybny 200 ml')?.category).toBe('soups_sauces')
    expect(placeOn([], 'Kwas cytrynowy 20 g')?.category).toBe('spices')
    expect(placeOn([], 'Bukiet surówek 400 g')?.category).toBe('meals')
  })

  it('is one thing by itself and another with the next word', () => {
    expect(placeOn([], 'Makaron pszenny błyskawiczny 200 g')).toEqual({ category: 'grains', aisle: 'dry' })
    expect(placeOn([], 'Makaron błyskawiczny o smaku kurczaka 70 g')).toEqual({ category: 'meals', aisle: 'dry' })
    expect(placeOn([], 'Burak tarty 500 g')?.category).toBe('vegetables')
    expect(placeOn([], 'Tarta cytrynowa 400 g')?.category).toBe('baked')
    expect(placeOn([], 'Frytki jabłkowe 18 g')).toEqual({ category: 'fruits', aisle: 'dry' })
    expect(placeOn([], 'Płatki ostrej papryki 20 g')).toEqual({ category: 'spices', aisle: 'seasoning' })
    expect(placeOn([], 'Płatki kukurydziane 250 g')).toEqual({ category: 'grains', aisle: 'dry' })
    expect(placeOn([], 'Frytki z kurczaka 400 g')).toEqual({ category: 'meals', aisle: 'other' })
    expect(placeOn([], 'Mini burgery z sezamem 8 szt.')?.category).toBe('baked')
  })

  it('says the animal, and what was made of it', () => {
    expect(placeOn([], 'Mięso mielone z indyka 400 g')?.category).toBe('poultry')
    expect(placeOn([], 'Mięso mielone 400 g')).toEqual({ category: null, aisle: 'meat' })
    expect(placeOn([], 'Schab wieprzowy bez kości')?.category).toBe('pork')
    expect(placeOn([], 'Schab pieczony w plastrach')?.category).toBe('sausages')
    expect(placeOn([], 'Kurczak w sosie słodko-kwaśnym z ryżem 350 g')?.category).toBe('meals')
    expect(placeOn([], 'Bezmięsne mielone 200 g')?.category).toBe('meals')
    expect(placeOn([], 'Polędwiczki z kurczaka 400 g')?.category).toBe('poultry')
  })

  it('of nuts or fruits in chocolate is of sweets', () => {
    expect(placeOn([], 'Migdały w czekoladzie 100 g')?.category).toBe('sweets')
    expect(placeOn([], 'Śliwki w mlecznej czekoladzie')?.category).toBe('sweets')
    expect(placeOn([], 'Baryłki w czekoladzie 200 g')?.category).toBe('sweets')
    expect(placeOn([], 'Toblerone Mleko 35 g X 24 szt.')?.category).toBe('sweets')
  })

  it('of a brand that is only called nearly as another one is not on the shelf of that', () => {
    expect(placeOn([], 'Zott Monte 4 x 55 g')?.category).toBe('dairy_eggs')
    expect(placeOn(['Owoce w zalewie'], 'Del Monte Brzoskwinia w plastrach 250 g')?.category).toBe('fruits')
    expect(placeOn([], 'Grześki kakaowe 36 g')?.category).toBe('sweets')
    expect(placeOn([], 'Verdin fix 20 torebek')?.category).toBe('beverages')
    expect(placeOn([], 'Verdino Falafel 180 g')?.category).toBe('meals')
    expect(placeOn(['Warzywa kiszone'], 'Grześkowiak Ogóreczki kiszone 500 g')?.category).toBe('vegetables')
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
    expect(placeOn(['Warzywa i owoce', 'Owoce'], 'Orzech włoski luz')?.category).toBe('nuts_seeds')
  })

  it('named after what its things are for says nothing of what they are', () => {
    expect(placeOn(['Dodatki', 'Do zup i sosów'], 'Śmietanka 18%')?.category).toBe('dairy_eggs')
    expect(placeOn(['Do pieczenia'], 'Rodzynki 100 g')?.category).toBe('fruits')
  })

  it('of several things leaves it to the name which of them it is', () => {
    const shelf = ['Mięso, drób, wędliny']
    expect(placeOn(shelf, 'Filet z piersi kurczaka')).toEqual({ category: 'poultry', aisle: 'meat' })
    expect(placeOn(shelf, 'Kiełbasa wiejska')).toEqual({ category: 'sausages', aisle: 'meat' })
    expect(placeOn(shelf, 'Karkówka bez kości')).toEqual({ category: 'pork', aisle: 'meat' })
    expect(placeOn(shelf, 'Mięso mielone 500 g')).toEqual({ category: null, aisle: 'meat' })
  })

  it('of raw meat has raw hams on it, and the cooked ones that stand there by mistake', () => {
    expect(placeOn(['Mięso', 'Wieprzowina'], 'Szynka bez kości')?.category).toBe('pork')
    expect(placeOn(['Mięso', 'Wieprzowina'], 'Szynka gotowana')?.category).toBe('sausages')
    expect(placeOn(['Mięso'], 'Polędwica sopocka')?.category).toBe('sausages')
    expect(placeOn(['Mięso', 'Pakowane'], 'Kabanosy z szynki 120 g')?.category).toBe('sausages')
  })

  it('of raw meat has slices for bread on it, which weigh little and are not called fresh', () => {
    expect(placeOn(['Mięso', 'Pakowane'], 'Pierś z indyka 100 g')?.category).toBe('sausages')
    expect(placeOn(['Mięso', 'Pakowane'], 'Pierś z indyka 500 g')?.category).toBe('poultry')
    expect(placeOn(['Mięso', 'Drobiowe'], 'Filet z kurczaka świeży (100g)')?.category).toBe('poultry')
  })

  it('of milk has drinks of oats on it, which are drinks', () => {
    expect(placeOn(['Nabiał', 'Napoje mleczne'], 'Napój owsiany 1 l')).toEqual({ category: 'beverages', aisle: 'drinks' })
    expect(placeOn(['Nabiał', 'Napoje mleczne'], 'Kakaowy 250 ml')).toEqual({ category: 'dairy_eggs', aisle: 'dairy' })
    expect(placeOn(['Nabiał', 'Napoje mleczne i kawowe'], 'Kawa zbożowa 150 g')).toEqual({ category: 'beverages', aisle: 'drinks' })
  })

  it('of dishes from a packet is in the dry aisle', () => {
    expect(placeOn(['Dania gotowe', 'Dania instant'], 'Makaron w sosie serowym 60 g')).toEqual({ category: 'meals', aisle: 'dry' })
    expect(placeOn(['Dania gotowe', 'W słoikach i puszkach'], 'Pulpety w sosie pomidorowym')).toEqual({ category: 'meals', aisle: 'canned' })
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

  it('of groceries has nothing fresh on it, unless it says so', () => {
    const aisle = (path: string[], name: string) => placeOn(path, name)!.aisle
    expect(aisle(['ART. SPOŻYWCZE'], 'Groszek 400 g')).toBe('canned')
    expect(aisle(['Spożywcze', 'Zdrowy styl życia', 'Inne'], 'Banan 25 g')).toBe('dry')
    expect(aisle(['Artykuły spożywcze', 'Owoce i warzywa'], 'Groszek cukrowy 250 g')).toBe('produce')
    expect(aisle(['Nabiał'], 'Groszek cukrowy 250 g')).toBe('produce')
  })

  it('on a menu is in no aisle', () => {
    expect(placeOn(['Żabka Menu', 'Gorące napoje', 'Herbaty'], 'Herbata')).toEqual({ category: 'beverages', aisle: 'other' })
    expect(placeOn(['Napoje', 'Herbaty'], 'Herbata czarna 100 g')).toEqual({ category: 'beverages', aisle: 'drinks' })
  })

  it('of groats has lentils on it, and one of spices has cubes for a soup', () => {
    expect(placeOn(['Produkty sypkie', 'Kasze i ryż'], 'Soczewica zielona 400 g')).toEqual({ category: 'legumes', aisle: 'dry' })
    expect(placeOn(['Produkty sypkie', 'Przyprawy'], 'Rosół drobiowy 60 g')).toEqual({ category: 'soups_sauces', aisle: 'seasoning' })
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
    ['Koncentrat białek serwatkowych 700 g'],
    ['Żel energetyczny o smaku cytryny 40 g'],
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
    expect(placeOn([], 'Ocet spirytusowy 10% 500 ml')?.category).toBe('spices')
    expect(placeOn([], 'Wanilia Bourbon laska')?.category).toBe('spices')
    expect(placeOn([], 'Cukier z wanilią bourbon 16 g')?.category).toBe('spices')
    expect(placeOn([], 'Bourbon 700 ml')).toBeNull()
    expect(placeOn(['Owoce i warzywa', 'Zioła'], 'Bazylia w doniczce')).toEqual({ category: 'spices', aisle: 'produce' })
  })

  it('is not said of what comes with a thing or is in it', () => {
    expect(placeOn([], 'Herbatka malinowa z witaminą C 40 g')?.category).toBe('beverages')
    expect(placeOn(['Napoje'], 'Woda cytrynowa witaminy i minerały 555 ml')?.category).toBe('beverages')
    expect(placeOn([], 'Aktiplus truskawka L.casei + witamina B6 6 x 100 g')).toEqual({ category: 'dairy_eggs', aisle: 'dairy' })
    expect(placeOn([], 'Jajko czekoladowe z zabawką 20 g')?.category).toBe('sweets')
    expect(placeOn([], 'Trufle z whisky 100 g')?.category).toBe('sweets')
  })

  it('is not said by the name of a maker when something else says what the thing is', () => {
    expect(placeOn([], 'Witamina buraczki tarte 500 g')?.category).toBe('vegetables')
    expect(placeOn([], 'Witamina C 1000 mg')).toBeNull()
    expect(placeOn([], 'Dobra Karma baton daktylowy 35 g')?.category).toBe('sweets')
    expect(placeOn(['Batony'], 'Karma kokos i miód 35 g')?.category).toBe('sweets')
    expect(placeOn([], 'Karma mokra z wołowiną 400 g')).toBeNull()
  })

  it('is not said of gum that freshens the breath and of a posy of frozen vegetables', () => {
    expect(placeOn(['Gumy do żucia', 'Odświeżające'], 'Miętowa 14 g')?.category).toBe('sweets')
    expect(placeOn([], 'Odświeżacz powietrza cytrynowy')).toBeNull()
    expect(placeOn(['Mrożonki'], 'Bukiet kwiatowy 450 g')).toEqual({ category: 'vegetables', aisle: 'frozen' })
    expect(placeOn([], 'Bukiet kwiatów mieszanych')).toBeNull()
  })

  it('is not said of a syrup, a tea and an oil that are supplements only by law', () => {
    expect(placeOn(['Napoje', 'Syropy'], 'Suplement diety malina z lipą 420 ml')).toEqual({ category: 'beverages', aisle: 'drinks' })
    expect(placeOn([], 'Suplement diety herbatka ziołowa na trawienie 40 g')?.category).toBe('beverages')
    expect(placeOn([], 'Olej lniany suplement diety 250 ml')?.category).toBe('fats_oils')
    expect(placeOn([], 'Suplement diety syrop w tabletkach 30 szt.')).toBeNull()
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

  it('is not a cheese or a ham that has ripened as many months', () => {
    expect(placeOn([], 'Ser twardy dojrzewający 12 miesięcy 180 g')).toEqual({ category: 'dairy_eggs', aisle: 'dairy' })
    expect(placeOn(['Nabiał', 'Sery żółte'], 'Bursztyn plastry (12 m-cy)')).toEqual({ category: 'dairy_eggs', aisle: 'dairy' })
    expect(placeOn([], 'Szynka dojrzewająca 18 miesięcy')).toEqual({ category: 'sausages', aisle: 'meat' })
    expect(placeOn([], 'Szynka parmeńska 24 miesiące')?.category).toBe('sausages')
    expect(placeOn([], 'Makaron z pomidorami i szynką po 12. miesiącu')).toEqual(CHILDREN)
  })
})
