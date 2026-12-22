/** What a person reads of the ingredient list of a pack. The texts are from real packs, and the badly printed ones are left as they were. */
import { describe, expect, it } from 'vitest'
import { type PrintedList, type Substance, readIngredients, substancesOf } from '../src'
import { ADDITIVES, SPLIT_ADDITIVES } from '../src/content/additives'
import { additiveOf, named } from '../src/domain/ingredient-names'
import { normaliseText } from '../src/domain/text'

const thing = (name: string, known: Partial<Substance> = {}): Substance => ({ name, percent: null, remark: null, role: null, additive: null, kind: null, marks: [], parts: [], ...known })

/** Every thing in a line of its own with all that is known of it, and its parts under it: "lecytyny (z soi) [emulgator] E 322". */
const lines = (items: Substance[], step = ''): string[] =>
  items.flatMap(({ name, percent, remark, role, additive, kind, marks, parts }) => [
    [step + name, percent !== null && `${percent}%`, marks.join(' '), remark && `(${remark})`, role && `[${role}]`, additive?.number ?? kind].filter((word) => word).join(' '),
    ...lines(parts, `${step}  `)
  ])
const read = (text: string) => lines(substancesOf(text).items)

const BABY_MILK =
  'Odtłuszczone mleko *, serwatka* z mleka częściowo odmineralizowana w proszku, oleje roślinne* (palmowy❤️, rzepakowy*, słonecznikowy*), laktoza *, galaktooligosacharydy* z laktozy *, olej rybi¹, chlorek potasu, olej z M. alpina, cholina, cytrynian sodu, L-fenyloalanina, sole wapniowe kwasu ortofosforowego, selenian sodu (IV), siarczan cynku, węglan wapnia, siarczan magnezu, L-tryptofan, L-histydyna, siarczan żelaza (II), jodan potasu, stabilizator – kwas mlekowy, witamina C, naturalne kultury bakterii kwasu mlekowego (Limosilactobacillus fermentum hereditum®2), witamina E, niacyna, kwas pantotenowy, siarczan manganu, siarczan miedzi (II), witamina A, witamina B1, witamina B6, Metafolin® (L-metylofolian wapnia), witamina K, witamina D, biotyna, witamina B12. *z rolnictwa ekologicznego ¹ zawiera DHA (zgodnie z wymogiem prawnym dotyczacym wszystkich preparatów do poczatkowego zywienia niemowlat) ² Limosilactobacillus fermentum CECT5716 ❤️olej palmowy ze zrównoważonych upraw ekologicznych, certyfikowanych przez niezależne jednostki kontrolne Metafolin® jest zarejestrowanym znakiem towarowym firmy Merck KGaA, Darmstadt, Niemcy'

describe('the ingredient list of a pack', () => {
  it('is read thing by thing, as a careful person would write it down', () => {
    const organic = { marks: ['*'] }
    const vitamin = (name: string) => thing(name, { kind: 'vitamin' })
    const mineral = (name: string) => thing(name, { kind: 'mineral' })
    const amino = (name: string) => thing(name, { kind: 'amino' })
    const expected: PrintedList = {
      items: [
        thing('Odtłuszczone mleko', organic),
        thing('serwatka z mleka częściowo odmineralizowana w proszku', organic),
        thing('oleje roślinne', { ...organic, parts: [thing('palmowy', { marks: ['❤️'] }), thing('rzepakowy', organic), thing('słonecznikowy', organic)] }),
        thing('laktoza', organic),
        thing('galaktooligosacharydy z laktozy', organic),
        thing('olej rybi', { marks: ['¹'] }),
        mineral('chlorek potasu'),
        thing('olej z M. alpina'),
        thing('cholina'),
        mineral('cytrynian sodu'),
        amino('L-fenyloalanina'),
        mineral('sole wapniowe kwasu ortofosforowego'),
        mineral('selenian sodu (IV)'),
        mineral('siarczan cynku'),
        mineral('węglan wapnia'),
        mineral('siarczan magnezu'),
        amino('L-tryptofan'),
        amino('L-histydyna'),
        mineral('siarczan żelaza (II)'),
        mineral('jodan potasu'),
        thing('kwas mlekowy', { role: 'stabilizator', additive: { number: 'E 270', name: 'kwas mlekowy' }, kind: 'additive' }),
        vitamin('witamina C'),
        thing('naturalne kultury bakterii kwasu mlekowego', { kind: 'culture', parts: [thing('Limosilactobacillus fermentum hereditum®', { kind: 'culture', marks: ['²'] })] }),
        vitamin('witamina E'),
        vitamin('niacyna'),
        vitamin('kwas pantotenowy'),
        mineral('siarczan manganu'),
        mineral('siarczan miedzi (II)'),
        vitamin('witamina A'),
        vitamin('witamina B1'),
        vitamin('witamina B6'),
        thing('Metafolin®', { kind: 'vitamin', parts: [vitamin('L-metylofolian wapnia')] }),
        vitamin('witamina K'),
        vitamin('witamina D'),
        vitamin('biotyna'),
        vitamin('witamina B12')
      ],
      notes: [
        { mark: '*', text: 'z rolnictwa ekologicznego' },
        { mark: '¹', text: 'zawiera DHA (zgodnie z wymogiem prawnym dotyczacym wszystkich preparatów do poczatkowego zywienia niemowlat)' },
        { mark: '²', text: 'Limosilactobacillus fermentum CECT5716' },
        { mark: '❤️', text: 'olej palmowy ze zrównoważonych upraw ekologicznych, certyfikowanych przez niezależne jednostki kontrolne' }
      ],
      rest: 'Metafolin® jest zarejestrowanym znakiem towarowym firmy Merck KGaA, Darmstadt, Niemcy'
    }
    expect(substancesOf(BABY_MILK)).toEqual(expected)
  })

  it('keeps its order and its compounds, however they are written', () => {
    expect(read('Kluski (83%): mąka pszenna, sól, stabilizatory: trifosforany, guma guar; kurkuma; dodatki smakowe (17%): olej palmowy, suszone warzywa w zmiennych proporcjach (6%): kapusta, marchew, por; maltodekstryna, przeciwutleniacz: E 306')).toEqual([
      'Kluski 83%',
      '  mąka pszenna',
      '  sól',
      '  trifosforany [stabilizatory] E 451',
      '  guma guar [stabilizatory] E 412',
      '  kurkuma',
      'dodatki smakowe 17%',
      '  olej palmowy',
      '  suszone warzywa 6% (w zmiennych proporcjach)',
      '    kapusta',
      '    marchew',
      '    por',
      '  maltodekstryna',
      '  E 306 [przeciwutleniacz] E 306'
    ])
    expect(read('soki odtworzone z zagęszczonych soków: jabłkowy (15,8 %), cytrynowy (2,4 %),słód jęczmienny,cukier')).toEqual(['soki odtworzone z zagęszczonych soków', '  jabłkowy 15.8%', '  cytrynowy 2.4%', 'słód jęczmienny', 'cukier'])
    expect(read('soki z zagęszczonych soków z: cytryn (1 %) i limonek (0,4 %),przecier bananowy (0,05 %)')).toEqual(['soki z zagęszczonych soków z', '  cytryn 1%', '  limonek 0.4%', 'przecier bananowy 0.05%'])
    expect(read('Mięso 75% (w tym: mięso z kurczaka 60%, mięso z królika 15%), ryba 38 % w tym makrela 20 %, woda')).toEqual(['Mięso 75%', '  mięso z kurczaka 60%', '  mięso z królika 15%', 'ryba 38%', '  makrela 20%', 'woda'])
    // The semicolon ends what the salts do, not the mix.
    expect(read('kluski (85 %): mąka pszenna, sól; mix przyprawowy (15 %): ser topiony (26 %) [ ser, preparat serwatkowy (z mleka )], wzmacniacze smaku: glutaminian monosodowy, guanylan diodowy; aromaty (w tym mleko ), tymianek')).toEqual([
      'kluski 85%',
      '  mąka pszenna',
      '  sól',
      'mix przyprawowy 15%',
      '  ser topiony 26%',
      '    ser',
      '    preparat serwatkowy (z mleka)',
      '  glutaminian monosodowy [wzmacniacze smaku] E 621',
      '  guanylan diodowy [wzmacniacze smaku] additive',
      '  aromaty (mleko) aroma',
      '  tymianek'
    ])
    // Before a role it ends no mix either, but it ends what is all of one sort.
    expect(read('mix przyprawowy (15 %): sól, aromaty; barwnik: kurkumina; pieprz')).toEqual(['mix przyprawowy 15%', '  sól', '  aromaty aroma', '  kurkumina [barwnik] E 100', '  pieprz'])
    expect(read('zioła: majeranek, cząber; regulator kwasowości: kwas cytrynowy; sól')).toEqual(['zioła', '  majeranek', '  cząber', 'kwas cytrynowy [regulator kwasowości] E 330', 'sól'])
    expect(read('przyprawa (6%): sól, wzmacniacze smaku (glutaminian monosodowy, guanylan disodowy); maltodekstryna, pieprz')).toEqual([
      'przyprawa 6%',
      '  sól',
      '  glutaminian monosodowy [wzmacniacze smaku] E 621',
      '  guanylan disodowy [wzmacniacze smaku] E 627',
      '  maltodekstryna',
      '  pieprz'
    ])
    expect(read('kluski ryżowe (85%): ryż (90%), sól; dodatki smakowe (15%): sól, aromat, przyprawa PHO w zmiennych proporcjach (1%): cynamon, goździki; imbir (1%), chili')).toEqual([
      'kluski ryżowe 85%',
      '  ryż 90%',
      '  sól',
      'dodatki smakowe 15%',
      '  sól',
      '  aromat aroma',
      '  przyprawa PHO 1% (w zmiennych proporcjach)',
      '    cynamon',
      '    goździki',
      '  imbir 1%',
      '  chili'
    ])
  })

  it('ends a compound where its list does', () => {
    // What has its 100 % takes no more.
    expect(read('szpinak w sosie śmietankowym 26%: szpinak 70%, sos śmietankowy 30% (woda, sól), pieczarki 26%, cebula 12%')).toEqual([
      'szpinak w sosie śmietankowym 26%',
      '  szpinak 70%',
      '  sos śmietankowy 30%',
      '    woda',
      '    sól',
      'pieczarki 26%',
      'cebula 12%'
    ])
    // The bracket is the whole list.
    expect(read('jogurt: [ mleko odtłuszczone, cukier], kukurydziane płatki w czekoladzie: [mąka kukurydziana 3,5%, cukier]')).toEqual(['jogurt', '  mleko odtłuszczone', '  cukier', 'kukurydziane płatki w czekoladzie', '  mąka kukurydziana 3.5%', '  cukier'])
    // Sugar is no fruit.
    expect(read('soki z soków zagęszczonych i przeciery (25%) z: jabłek, ananasów (6%) i papai, cukier, aromat naturalny')).toEqual(['soki z soków zagęszczonych i przeciery z 25%', '  jabłek', '  ananasów 6%', '  papai', 'cukier', 'aromat naturalny aroma'])
  })

  it('gives a kit one list for every bag', () => {
    expect(read('bułka (mąka pszenna, woda, sól), parówka (mięso wieprzowe 60 %, woda, sól) KETCHUP W SASZETCE Składniki: koncentrat pomidorowy 71%, cukier. MUSZTARDA W SASZETCE Składniki: woda, gorczyca.')).toEqual([
      'bułka',
      '  mąka pszenna',
      '  woda',
      '  sól',
      'parówka',
      '  mięso wieprzowe 60%',
      '  woda',
      '  sól',
      'KETCHUP W SASZETCE',
      '  koncentrat pomidorowy 71%',
      '  cukier',
      'MUSZTARDA W SASZETCE',
      '  woda',
      '  gorczyca'
    ])
    expect(read('Salami Milano - mięso wieprzowe 96 %, sól. Salami Napoli - mięso wieprzowe 95 %, sól, pieprz.')).toEqual(['Salami Milano', '  mięso wieprzowe 96%', '  sól', 'Salami Napoli', '  mięso wieprzowe 95%', '  sól', '  pieprz'])
    // A list goes on after the sentences, if it is one.
    const sausages = 'Kiełbaski pieprzowe: mięso wieprzowe (85%), woda, sól. Produkt może zawierać seler. Posypka 1,4% (pieprz 19%, przyprawy (w tym gorczyca)). Produkt może zawierać mleko.'
    expect([read(sausages), substancesOf(sausages).rest]).toEqual([['Kiełbaski pieprzowe', '  mięso wieprzowe 85%', '  woda', '  sól', 'Posypka 1.4%', '  pieprz 19%', '  przyprawy', '    gorczyca'], 'Produkt może zawierać seler. Produkt może zawierać mleko.'])
  })

  it('tells how much there is of a thing from how fat, how strong or how pure it is', () => {
    expect(read('37,6% ziemniaki gotowane, 15% marynowane, krojone filety bez skóry ze śledzia atlantyckiego (Clupea harengus), 9% marchew')).toEqual(['ziemniaki gotowane 37.6%', 'marynowane, krojone filety bez skóry ze śledzia atlantyckiego 15% (Clupea harengus)', 'marchew 9%'])
    expect(read('mleko (3,2% tłuszczu), ocet spirytusowy 10 % kwasowości, kakao o obniżonej zawartości tłuszczu 2,9%, kakao (min. 60 %)')).toEqual(['mleko (3,2% tłuszczu)', 'ocet spirytusowy (10 % kwasowości)', 'kakao o obniżonej zawartości tłuszczu 2.9%', 'kakao 60% (min. 60 %)'])
    expect(read('MLEKO KROWIE PASTERYZOWANE 3,2%')).toEqual(['MLEKO KROWIE PASTERYZOWANE (3,2 %)'])
    expect(read('ziele mięty pieprzowej (Mentha piperita) 2,16 g,korzeń mniszka lekarskiego (Taraxacum officinale) 0,20 g')).toEqual(['ziele mięty pieprzowej (Mentha piperita, 2,16 g)', 'korzeń mniszka lekarskiego (Taraxacum officinale, 0,20 g)'])
  })

  it('says of a thing what is only said of it, and makes no part of that', () => {
    expect(read('mleko (pasteryzowane), serwatka w proszku (z mleka), galaktooligosacharydy (GOS), olej rzepakowy (UE), tiamina (witamina B1), aromaty (z pszenicą, selerem), emulgator: lecytyny (z rzepaku, słonecznika), gęś, wędzona, parzona')).toEqual([
      'mleko (pasteryzowane)',
      'serwatka w proszku (z mleka)',
      'galaktooligosacharydy (GOS)',
      'olej rzepakowy (UE)',
      'tiamina (witamina B1) vitamin',
      'aromaty (z pszenicą, selerem) aroma',
      'lecytyny (z rzepaku, słonecznika) [emulgator] E 322',
      'gęś (wędzona, parzona)'
    ])
    // Between adjectives the same words name one more of the fibres, of the oils and of the flours.
    expect(read('błonniki (bambusowy, z babki płesznik, ziemniaczany), oleje roślinne: kokosowy, shea, z nasion palmowych')).toEqual(['błonniki', '  bambusowy', '  z babki płesznik', '  ziemniaczany', 'oleje roślinne', '  kokosowy', '  shea', '  z nasion palmowych'])
    expect(read('mąka ( pszenna typu "0", z pszenicy twardej Durum, owsiana pełnoziarnista), woda')).toEqual(['mąka', '  pszenna typu 0', '  z pszenicy twardej Durum', '  owsiana pełnoziarnista', 'woda'])
  })

  it('takes one name for one thing, and two for two', () => {
    expect(read('sól i pieprz, przyprawy i ekstrakty przypraw, koncentraty z czarnej marchwi, aronii i winogron, E 450 E 451, kompleksy miedziowe chlorofili i chlorofilin')).toEqual([
      'sól',
      'pieprz',
      'przyprawy i ekstrakty przypraw',
      'koncentraty z czarnej marchwi, aronii i winogron',
      'E 450 E 450',
      'E 451 E 451',
      'kompleksy miedziowe chlorofili i chlorofilin E 141'
    ])
    expect(read('pleśń z gatunku: Penicillium candidum, barwnik: ekstrakt z papryki')).toEqual(['pleśń z gatunku Penicillium candidum', 'ekstrakt z papryki [barwnik] E 160c'])
  })
})

describe('an additive', () => {
  it('stands by itself, with what it is there for as printed', () => {
    expect(read('stabilizator – kwas mlekowy, emulgator: lecytyny (z soi); regulatory kwasowości (kwas cytrynowy, cytrynian sodu), aromat, kwas cytrynowy (regulator kwasowości), emulgator mono- i diglicerydy kwasów tłuszczowych')).toEqual([
      'kwas mlekowy [stabilizator] E 270',
      'lecytyny (z soi) [emulgator] E 322',
      'kwas cytrynowy [regulatory kwasowości] E 330',
      'cytrynian sodu [regulatory kwasowości] E 331',
      'aromat aroma',
      'kwas cytrynowy [regulator kwasowości] E 330',
      'mono- i diglicerydy kwasów tłuszczowych [emulgator] E 471'
    ])
    expect(read('barwnik, sól')).toEqual(['barwnik additive', 'sól'])
    expect(read('substancje słodzące < 0,1%: izomalt, erytrytolu (E 968) substancja słodząca')).toEqual(['izomalt (< 0,1%) [substancje słodzące] E 953', 'erytrytolu [substancja słodząca] E 968'])
  })

  it('keeps the role after a comma as long as the label means it', () => {
    expect(read('stabilizatory: E 450, E 451, sól, emulgator: lecytyny, cukier; barwniki: karmel, ekstrakt z papryki; pieprz')).toEqual([
      'E 450 [stabilizatory] E 450',
      'E 451 [stabilizatory] E 451',
      'sól',
      'lecytyny [emulgator] E 322',
      'cukier',
      'karmel [barwniki] E 150a',
      'ekstrakt z papryki [barwniki] E 160c',
      'pieprz'
    ])
    // The bracket of the acids is never closed, and cultures are no acid.
    expect(read('regulatory kwasowości (kwas cytrynowy, cytryniany sodu, kultury bakterii jogurtowych.')).toEqual(['kwas cytrynowy [regulatory kwasowości] E 330', 'cytryniany sodu [regulatory kwasowości] E 331', 'kultury bakterii jogurtowych culture'])
  })

  it('is one whether its number, its name or both are given', () => {
    expect(read('substancja konserwująca: sorbinian potasu (E 202), substancja konserwująca: E 202 (sorbinian potasu), emulgator: E-471, barwnik: E 160b(ii), skrobia modyfikowana: E 1422')).toEqual([
      'sorbinian potasu [substancja konserwująca] E 202',
      'sorbinian potasu [substancja konserwująca] E 202',
      'E-471 [emulgator] E 471',
      'E 160b(ii) [barwnik] E 160b(ii)',
      'skrobia modyfikowana E 1422'
    ])
    // A name and a number that do not belong together leave it open.
    expect(read('substancja konserwująca: sorbinian potasu E 211')).toEqual(['sorbinian potasu E 211 [substancja konserwująca] additive'])
  })

  it('is known behind its role with a slip of the pen, but never guessed', () => {
    expect(read('emulgator: mono- i doglicerydy kwasów tłuszczowych, substancja glazurująca: wosk carnuba, emulgator: lecyctyny, barwnik: annatonorbiksyna')).toEqual([
      'mono- i doglicerydy kwasów tłuszczowych [emulgator] E 471',
      'wosk carnuba [substancja glazurująca] E 903',
      'lecyctyny [emulgator] E 322',
      'annatonorbiksyna [barwnik] E 160b(ii)'
    ])
    // Two real names a letter apart are two things: "siarczan potasu" is E 515, "celuloza" E 460.
    expect(['siarczyn potasu', 'celulaza', 'kwas'].map((name) => additiveOf(name))).toEqual([null, null, null])
    // Without a role nothing says that an additive is meant.
    expect(read('wosk carnuba')).toEqual(['wosk carnuba'])
  })

  it('is made of nothing, so what follows it stands next to it', () => {
    expect(read('emulgator: lecytyny (ze słonecznika): ekstrakt waniliowy, sól')).toEqual(['lecytyny (ze słonecznika) [emulgator] E 322', 'ekstrakt waniliowy', 'sól'])
    expect(read('karmel (cukier, woda)')).toEqual(['karmel', '  cukier', '  woda'])
  })

  it('is no food, whatever that was added for', () => {
    expect(read('nośnik: maltodekstryna, substancja żelująca: żelatyna')).toEqual(['maltodekstryna [nośnik]', 'żelatyna [substancja żelująca]'])
    expect(read('polepszacz (mąka pszenna, emulgator: E 472e, enzymy), woda')).toEqual(['polepszacz', '  mąka pszenna', '  E 472e [emulgator] E 472e', '  enzymy', 'woda'])
  })
})

describe('the kind of a substance', () => {
  it('is told by its name, or not at all', () => {
    expect(read('ryboflawina, kwas foliowy, witamina B1, cynk, L-arginina, kultury bakterii jogurtowych, Lactobacillus acidophilus, naturalny aromat waniliowy, skrobia modyfikowana, kofeina, cholina, kakao')).toEqual([
      'ryboflawina vitamin',
      'kwas foliowy vitamin',
      'witamina B1 vitamin',
      'cynk mineral',
      'L-arginina amino',
      'kultury bakterii jogurtowych culture',
      'Lactobacillus acidophilus culture',
      'naturalny aromat waniliowy aroma',
      'skrobia modyfikowana additive',
      'kofeina',
      'cholina',
      'kakao'
    ])
  })

  it('of a salt that may be both is a mineral, unless the label says what it does', () => {
    expect(read('węglan wapnia, regulator kwasowości: węglan wapnia')).toEqual(['węglan wapnia mineral', 'węglan wapnia [regulator kwasowości] E 170'])
  })

  it('is that of the vitamins and minerals it stands among', () => {
    expect(read('witaminy (A, C, B6), witaminy A, D i E, składniki mineralne (wapń, żelazo)')).toEqual(['witaminy vitamin', '  A vitamin', '  C vitamin', '  B6 vitamin', 'witaminy vitamin', '  A vitamin', '  D vitamin', '  E vitamin', 'składniki mineralne mineral', '  wapń mineral', '  żelazo mineral'])
    expect(read('substancje wzbogacające (składnik mineralny: żelazo; witaminy B3, B5), sól')).toEqual([
      'składnik mineralny [substancje wzbogacające] mineral',
      '  żelazo mineral',
      'witaminy [substancje wzbogacające] vitamin',
      '  B3 vitamin',
      '  B5 vitamin',
      'sól'
    ])
    // The mix is also made of what carries them.
    expect(read('mieszanka składników mineralnych (mleczan żelazawy, molibden sodu, chlorek-(III)-chromu, maltodekstryna)')).toEqual(['mieszanka składników mineralnych', '  mleczan żelazawy mineral', '  molibden sodu mineral', '  chlorek-(III)-chromu mineral', '  maltodekstryna'])
  })
})

describe('what stands around the list', () => {
  const rest = (text: string) => substancesOf(text).rest
  const last = (text: string) => read(text).at(-1)

  it('is no part of it', () => {
    const lists = [
      ['Składniki: mleko, sól. ', 'Może zawierać orzechy.'],
      ['wheat flour, salt, ', 'the product may contain milk'],
      ['cebula, acerola w proszku, ', 'Ze 145 g mięsa drobiowego wyprodukowano 100 g produktu'],
      ['sól, olej roślinny (sojowy, rzepakowy), ', 'Symbol użytego oleju (S, R) w okienku przy numerze partii'],
      ['cukier, substancja glazurująca: szelak. ', '3,7% zagęszczonego soku owocowego odpowiada 15% soku owocowego.'],
      ['masa jajowa, naturalny aromat. ', 'Masa jajowa z chowu ściółkowego. Produkt może zawierać orzechy.'],
      ['kakao, witamina C ', 'Zgodnie z przepisami prawa nie zawiera substancji konserwujących i barwników.'],
      ['mleko, sól, ', 'dopuszcza się dodatek barwnika: annato, bez konserwantów'],
      ['cukier, mleko w proszku,% - ', 'odnosi się do zawartości składnika w całym produkcie']
    ]
    for (const [list, after] of lists) expect([rest(list! + after!), read(list! + after!)]).toEqual([after, read(list!)])
  })

  it('may come before it', () => {
    expect([rest('Konserwa rybna sterylizowana. Składniki: ryba 38 %, woda'), read('Konserwa rybna sterylizowana. Składniki: ryba 38 %, woda')]).toEqual(['Konserwa rybna sterylizowana.', ['ryba 38%', 'woda']])
    // Nothing but such a sentence is no list.
    expect(substancesOf('Zawartość ekstraktu 30 %')).toEqual({ items: [], notes: [], rest: 'Zawartość ekstraktu 30 %' })
  })

  it('is a note where a mark points to it', () => {
    const { notes, items } = substancesOf('por1, czerwona papryka 1 (2,7 %), witamina B1, sól morska². ¹ Uprawiane w sposób zrównoważony ²bez środka przeciwzbrylającego')
    expect(lines(items)).toEqual(['por ¹', 'czerwona papryka 2.7% ¹', 'witamina B1 vitamin', 'sól morska ²'])
    expect(notes).toEqual([{ mark: '¹', text: 'Uprawiane w sposób zrównoważony' }, { mark: '²', text: 'bez środka przeciwzbrylającego' }])
    // Without such a note a figure is only a figure.
    expect(last('mąka, olej palmowy2')).toBe('olej palmowy2')
  })

  it('takes the notes out of the brackets they stand in', () => {
    expect(substancesOf('olej palmowy* (*certyfikowany), sól').notes).toEqual([{ mark: '*', text: 'certyfikowany' }])
    expect(read('olej palmowy* (*certyfikowany), sól')).toEqual(['olej palmowy *', 'sól'])
  })
})

describe('a list that is badly printed', () => {
  it('is read as it was meant where that is plain', () => {
    // Lines of the page, of which one ends inside a name.
    const bread = 'woda, 3 % nasiona sezamu, drożdże, 1 % mąka / żytnia, sól, środek do przetwarzania mąki: kwas / askorbinowy. / Produkt może zawierać jaja'
    expect([read(bread), substancesOf(bread).rest]).toEqual([['woda', 'nasiona sezamu 3%', 'drożdże', 'mąka żytnia 1%', 'sól', 'kwas askorbinowy [środek do przetwarzania mąki] E 300'], 'Produkt może zawierać jaja'])
    // The same sign as the only comma.
    expect(read('woda / kukurydza* 23 % / skrobia ryżowa* / *z rolnictwa ekologicznego')).toEqual(['woda', 'kukurydza 23% *', 'skrobia ryżowa *'])
    // A letter for a nought, one for a colon, a full stop for a comma.
    expect(read('pasta z orzechów (o,3%), substancja glazurującaL szelak, emulgator. lecytyny, sól')).toEqual(['pasta z orzechów 0.3%', 'szelak [substancja glazurująca] E 904', 'lecytyny [emulgator] E 322', 'sól'])
    expect(read('sok z ananasów (10,2$), olej / / rzepakowy, sól')).toEqual(['sok z ananasów 10.2%', 'olej rzepakowy', 'sól'])
    expect(read('8% śmietana, 6,6%cebula marynowana, 6,3 ogórek konserwowy, 3,1% jabłko gotowane')).toEqual(['śmietana 8%', 'cebula marynowana 6.6%', 'ogórek konserwowy 6.3%', 'jabłko gotowane 3.1%'])
  })

  it('ends a bracket that was left open with the one around it', () => {
    expect(read('kotlet 50% [mięso wieprzowe 70%, musztarda (woda, gorczyca, jaja w proszku], bułka pszenna 34,5% (mąka pszenna, woda)')).toEqual([
      'kotlet 50%',
      '  mięso wieprzowe 70%',
      '  musztarda',
      '    woda',
      '    gorczyca',
      '    jaja w proszku',
      'bułka pszenna 34.5%',
      '  mąka pszenna',
      '  woda'
    ])
    // Here none was: one sign only stands for the other.
    expect(read('grzanki (12%) [pieczywo (mąka pszenna, olej rzepakowy], tłuszcz palmowy, przeciwutleniacze: wyciągi z rozmarynu], sól jodowana')).toEqual([
      'grzanki 12%',
      '  pieczywo',
      '    mąka pszenna',
      '    olej rzepakowy',
      '  tłuszcz palmowy',
      '  wyciągi z rozmarynu [przeciwutleniacze] E 392',
      'sól jodowana'
    ])
  })

  it('gets back the commas that were lost', () => {
    expect(read('stabilizatory [E451, E452]. regulatory kwasowości [E331. E262], przyprawy (z selerem) ekstrakt drożdżowy')).toEqual(['E451 [stabilizatory] E 451', 'E452 [stabilizatory] E 452', 'E331 [regulatory kwasowości] E 331', 'E262 [regulatory kwasowości] E 262', 'przyprawy (z selerem)', 'ekstrakt drożdżowy'])
    expect(read('biała czekolada 79% (cukier, masło kakaowe) prażone migdały 20%, malina (0,6 %) jeżyna (0,3 %)')).toEqual(['biała czekolada 79%', '  cukier', '  masło kakaowe', 'prażone migdały 20%', 'malina 0.6%', 'jeżyna 0.3%'])
    // No thing has two shares or two lists.
    expect(read('przecier z jabłek 89 % przecier z malin 11 %')).toEqual(['przecier z jabłek 89%', 'przecier z malin 11%'])
    expect(read('ciasto [mąka pszenna, woda] nadzienie (30 %) [cukier, kakao]')).toEqual(['ciasto', '  mąka pszenna', '  woda', 'nadzienie 30%', '  cukier', '  kakao'])
    expect(read('mąka pszenna cukier syrop glukozowy chrupki ryżowe 6,3% (mąka ryżowa, sól) tłuszcz palmowy mleko zagęszczone rodzynki (3,3%)')).toEqual([
      'mąka pszenna',
      'cukier',
      'syrop glukozowy',
      'chrupki ryżowe 6.3%',
      '  mąka ryżowa',
      '  sól',
      'tłuszcz palmowy',
      'mleko zagęszczone',
      'rodzynki 3.3%'
    ])
    expect(read('herbata czarna aromat truskawka (0,9%) malina (0,6%)')).toEqual(['herbata czarna', 'aromat aroma', 'truskawka 0.9%', 'malina 0.6%'])
    expect(read('kultury bakterii Limosilactobacillus reuteri** siarczan cynku,jodek potasu,**zgodnie z licencją BioGaia AB')).toEqual(['kultury bakterii Limosilactobacillus reuteri ** culture', 'siarczan cynku mineral', 'jodek potasu mineral'])
    // What only describes the next word is no thing of its own.
    expect(read('słodka serwatka w proszku, ostra papryka, naturalny* aromat waniliowy')).toEqual(['słodka serwatka w proszku', 'ostra papryka', 'naturalny aromat waniliowy * aroma'])
  })

  it('loses no word, whatever it is', () => {
    const texts = [
      BABY_MILK,
      'ser [mleko, sól, szynka (mięso wieprzowe 90 %, woda',
      'sól)), cukier (((woda), mąka: : pszenna; ; - żytnia -',
      'E 9999, E 1a, 150 % soku, 12345, ¹²³, ❤️ ❤️, x, 2,5',
      'フルーツ (りんご 5%), сахар, οξύ: κιτρικό',
      'Mleko. Mleko! Mleko? mleko: mleko – mleko'
    ]
    // The badly printed "®2" comes back as the mark it is.
    const wordsOf = (text: string) => text.replace(/[¹²³]/g, ' $& ').normalize('NFKC').match(/[\p{L}\d]+/gu) ?? []
    const all = ({ items, notes, rest }: PrintedList): string => [...items.map(({ name, percent, remark, role, marks, parts }) => [name, String(percent ?? '').replace('.', ','), remark, role, ...marks, all({ items: parts, notes: [], rest: null })].join(' ')), ...notes.map(({ mark, text }) => `${mark} ${text}`), rest].join(' ')
    for (const text of texts) {
      const found = new Set(wordsOf(all(substancesOf(text))))
      expect(wordsOf(text).filter((word) => !found.has(word))).toEqual([])
    }
  })

  it('always has an answer', () => {
    for (const text of ['', ' ', ',,;', ')))', '(((', ':', '*', '- – —', '100 %', '(', 'E', 'w tym', 'i i i', '\n/ / /\n', '\u0000', '\uD800', '*'.repeat(500), '('.repeat(500), 'a('.repeat(500), 'witaminy A i D '.repeat(50)]) {
      expect(() => substancesOf(text)).not.toThrow()
    }
    expect(substancesOf('')).toEqual({ items: [], notes: [], rest: null })
    // No label is that long: it is shown as it came.
    const book = 'cukier, '.repeat(1000).trim()
    expect(substancesOf(book)).toEqual({ items: [], notes: [], rest: book })
  })
})

describe('the table of additives', () => {
  const all = [...ADDITIVES, ...SPLIT_ADDITIVES]

  it('has every number of the law once', () => {
    expect(ADDITIVES).toHaveLength(340)
    expect(new Set(all.map(([number]) => number)).size).toBe(all.length)
    for (const [number] of all) expect(number).toMatch(/^E \d{3,4}[a-j]?(?:\(i{1,2}\))?$/)
  })

  it('leads from each of its names to its own number', () => {
    const wrong = all.flatMap(([number, ...names]) => names.filter((name) => named(normaliseText(name))?.number !== number).map((name) => [number, name]))
    expect(wrong).toEqual([])
  })
})

describe('the list the health score reads', () => {
  it('is cut at the same places', () => {
    const names = (text: string) => readIngredients(text).map(({ name }) => name)
    // Once the whole sentence was one additive, and its "barwników" made an apple mousse ultra-processed.
    expect(names('czarne jagody (7%), skrobia kukurydziana, witamina C Zgodnie z przepisami prawa nie zawiera substancji konserwujących i barwników.')).toEqual(['czarne jagody', 'skrobia kukurydziana', 'witamina c'])
  })
})
