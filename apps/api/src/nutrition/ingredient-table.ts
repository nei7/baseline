/**
 * What the things in ingredient lists are: which food of USDA SR Legacy has the same composition,
 * which food group they count to, and whether they mark a food as ultra-processed. Written by
 * hand for the Polish names; the compositions are in data/ingredient-catalog.json, which
 * scripts/build-ingredient-catalog.ts takes out of the USDA file for the numbers used here.
 *
 * The first row that fits a name wins, so the closer one stands above the wider one. The names
 * have been through normaliseText: small letters, no Polish signs.
 */

/** In the units of the USDA food patterns (FPED), per 100 g: cups, ounce-equivalents and grams. */
export interface FoodGroups {
  fruit?: number
  driedFruit?: number
  vegetable?: number
  driedVegetable?: number
  legume?: number
  wholeGrain?: number
  refinedGrain?: number
  nuts?: number
  seafood?: number
  yoghurt?: number
  /** Grams of vegetable oil. Palm, coconut and cocoa fat are solid and do not count. */
  plantOil?: number
  redMeat?: number
  poultry?: number
  curedMeat?: number
  /** Grams. */
  addedSugar?: number
  /** Grams of cheese, for the share of energy that comes from fermented milk. */
  cheese?: number
}

/** Per 100 g, for what the table of USDA does not have or has differently. */
export interface Made {
  kcal: number
  protein?: number
  fat?: number
  satFat?: number
  unsatFat?: number
  carbs?: number
  sugars?: number
  fibre?: number
  water?: number
  sodium?: number
  calcium?: number
}

export interface Kind {
  /** The food of SR Legacy, by NDB number; null when it is made up here. */
  ndb: number | null
  /** What is known better than the table, or all there is without a number. */
  made?: Made
  groups: FoodGroups
  /** Seldom more than this many per cent of a product: salt, yeast, spices, additives. */
  most?: number
  /** Not used in kitchens, so it marks a food as ultra-processed (Monteiro 2019). */
  industrial?: true
  /** Butter, sugar, oil, salt: used in kitchens to cook with. Everything else is a food. */
  culinary?: true
  /** Holds much water, so a dried form is the same with the water gone. */
  fresh?: true
  /** Made of several things, and known better as a whole than from its own list: cheese, chocolate, mayonnaise. */
  whole?: true
  /** Pressed out of what its list names, cheese out of milk and tofu out of soya: most of the water is gone, and some of all the rest. */
  pressed?: true
  /** Out of milk, where the number does not say so. */
  dairy?: true
  /** Grain that is boiled in water and eaten as it is: rice, groats, pasta. What that changes in the score is in product-rating.ts. */
  boiled?: true
}

type Extra = Pick<Kind, 'most' | 'industrial' | 'culinary' | 'fresh' | 'whole' | 'pressed' | 'dairy' | 'boiled' | 'made'>
type Row = [names: RegExp, kind: Kind]

const of = (ndb: number | null, groups: FoodGroups = {}, extra: Extra = {}): Kind => ({ ndb, groups, ...extra })
const made = (values: Made, groups: FoodGroups = {}, extra: Extra = {}): Kind => ({ ndb: null, made: values, groups, ...extra })
const vegetable = (ndb: number, cups: number): Kind => of(ndb, { vegetable: cups }, { fresh: true })
const fruit = (ndb: number, cups: number): Kind => of(ndb, { fruit: cups }, { fresh: true })
const spice = (ndb: number): Kind => of(ndb, {}, { most: 2 })
const oil = (ndb: number): Kind => of(ndb, { plantOil: 100 }, { culinary: true })
const solidFat = (ndb: number): Kind => of(ndb, {}, { culinary: true })
const nut = (ndb: number): Kind => of(ndb, { nuts: 7.05, plantOil: 32 })
const flour = (ndb: number): Kind => of(ndb, { refinedGrain: 6.25 })
const wholeFlour = (ndb: number): Kind => of(ndb, { wholeGrain: 6.25 })
const grain = (ndb: number): Kind => of(ndb, { refinedGrain: 3.53 })
const boiled = (ndb: number): Kind => of(ndb, { refinedGrain: 3.53 }, { boiled: true })
const wholeGrain = (ndb: number): Kind => of(ndb, { wholeGrain: 3.53 })
/** Dry beans: half a cup of cooked ones is about 35 g of these. */
const legume = (ndb: number): Kind => of(ndb, { legume: 1.45 })
const fish = (ndb: number, ounces = 2.7): Kind => of(ndb, { seafood: ounces }, { fresh: true })
const meat = (ndb: number): Kind => of(ndb, { redMeat: 2.5 }, { fresh: true })
const cured = (ndb: number): Kind => of(ndb, { curedMeat: 3.4 }, { whole: true })
const poultry = (ndb: number): Kind => of(ndb, { poultry: 2.5 }, { fresh: true })
const cheese = (ndb: number, extra: Extra = {}): Kind => of(ndb, { cheese: 100 }, { whole: true, pressed: true, ...extra })
const dairy = (ndb: number, extra: Extra = {}): Kind => of(ndb, {}, extra)
const nothing = (most: number, extra: Extra = {}): Kind => made({ kcal: 0 }, {}, { most, ...extra })

const SUGAR = of(19335, { addedSugar: 100 }, { culinary: true })
const INDUSTRIAL_SUGAR = made({ kcal: 365, carbs: 91, sugars: 91, water: 9 }, { addedSugar: 91 }, { industrial: true })

export const INGREDIENTS: Row[] = [
  // ---- what only sounds like a food ------------------------------------------------------------
  [/^(woda|wody|lod|zalewa|solanka)( |$)|woda (pitna|zrodlana|mineralna)|^wod[ay]$/, { ndb: null, made: { kcal: 0, water: 100 }, groups: {} }],
  [/dwutlenek wegla|^co2$|azot( |$)/, nothing(0.6)],
  [/baza gumowa|guma baza/, nothing(40, { industrial: true })],
  [/jelito|oslonk[ai]|patyczek/, nothing(2)],
  [/^(sol|soli)( |$)|chlorek sodu|^nacl/, of(2047, {}, { most: 2.5, culinary: true })],
  [/kwas\S* cytryn/, made({ kcal: 300 }, {}, { most: 1 })],
  [/chlorek potasu|weglan|fosforan|cytrynian|mleczan|octan|jod(an|ek)|wapn|zelaz|magnez|mangan|miedz|chrom|cynk|selen|potas/, nothing(1)],
  [/witamin|niacyn|ryboflawin|tiamin|biotyn|foliow|pantotenow|askorbin|tokoferol|\bb12\b/, nothing(0.2)],
  [/\bolejk?(ek|ki|kow)\b|(koncentrat|ekstrakt|barwiac)\S* (owocow\S* i |warzywn\S* i )?roslin/, nothing(0.5)],
  [/lecytyn/, nothing(0.7, { industrial: true })],

  // Olives are named for what they are stuffed with: garlic, peppers, anchovies.
  [/^oliwk\S* .*(czarn|kalam)/, of(9193, { vegetable: 0.74, plantOil: 9.4 })],
  [/^oliwk/, of(9195, { vegetable: 0.74, plantOil: 13 })],

  // ---- sweeteners ------------------------------------------------------------------------------
  [/erytrytol/, made({ kcal: 0, carbs: 100 }, {}, { industrial: true })],
  [/maltitol|sorbitol|ksylitol|izomalt|mannitol|laktitol|poliol|syrop malt/, made({ kcal: 240, carbs: 100 }, {}, { industrial: true })],
  [/aspartam|acesulfam|sukraloz|sacharyn|cyklamin|stewi|neotam|taumatyn/, nothing(0.1, { industrial: true })],
  [/inulin|oligofruktoz|fruktooligo|polidekstroz|oligosacharyd|blonnik|glukomannan|konjac|babk[aiu] (plesznik|jajowat)/, made({ kcal: 200, protein: 2, fat: 0.5, carbs: 90, sugars: 3, fibre: 85, water: 6 }, {}, { industrial: true })],
  [/syrop (glukozowo[- ]?fruktoz|fruktozow|izogluk)|fruktozowo[- ]?glukoz|izogluk|inwertowan/, of(19351, { addedSugar: 76 }, { industrial: true })],
  [/syrop (glukoz|skrob|kukurydz|pszen)|glukozy w proszku|suszony syrop/, made({ kcal: 316, carbs: 79, sugars: 32, water: 20 }, { addedSugar: 40 }, { industrial: true })],
  [/malto|dekstryn/, made({ kcal: 380, carbs: 95, sugars: 6, water: 5 }, {}, { industrial: true })],
  [/^(laktoz|cukier mlecz)/, made({ kcal: 380, carbs: 95, sugars: 95, water: 5 }, {}, { industrial: true })],
  [/glukoz|dekstroz|fruktoz/, INDUSTRIAL_SUGAR],
  [/syrop (klonow)/, of(19353, { addedSugar: 60 }, { culinary: true })],
  [/syrop (slodow|jeczm|ryzow)|ekstrakt\S* .*(slod(u|ow)|s\wodu)|slod(u|ow).*ekstrakt|slodowy/, of(19352, { addedSugar: 71 }, { most: 8 })],
  [/miod( |$)|miodu/, of(19296, { addedSugar: 82 }, { culinary: true })],
  [/melas/, of(19304, { addedSugar: 75 }, { culinary: true })],
  [/syrop (z )?(agaw|daktyl|cukr|trzcin|burak)|\bkarmel(u|em|ow[aey])?\b|roztwor cukr/, of(19351, { addedSugar: 76 }, { culinary: true })],
  [/cukier(?![a-z])|cukr(u|y|em)( |$)|sacharoz|sprinkle|posypk|pudr/, SUGAR],

  // ---- fats: before the plants they are pressed from ---------------------------------------------
  [/maslo (orzech|z orzech|arachid)|(krem|pasta) (z )?(orzesz|orzech.* (ziemn|arach))/, nut(16087)],
  [/(maslo|tluszcz) (kakaow|shea)|^(kakaow|shea)|(tluszcz|maslo).* kakaow|z shea/, solidFat(4501)],
  [/\b(olej|tluszcz|oliw).*(z nasion palm|z ziaren palm|ziarna palm|kokos)|^kokosow|^z (nasion|ziaren) palm/, solidFat(4047)],
  [/\b(olej|oleje|tluszcz|tluszcze).*(palm|plamow)|^(palm|plamow)/, solidFat(4055)],
  [/oliw(a|y)( |$)(?!.*(zielon|czarn|bez pest|kalamat|drylow))/, oil(4053)],
  [/\b(olej|oleje|tluszcz).*(lnian|iniany)/, oil(42231)],
  [/\b(olej|oleje|tluszcz).*(slonecz)|^slonecznikow/, oil(4506)],
  [/\b(olej|oleje|tluszcz).*(sojow)/, oil(4044)],
  [/\b(olej|oleje|tluszcz).*(kukurydz)/, oil(4518)],
  [/\b(olej|oleje|tluszcz).*(sezam)/, oil(4058)],
  [/\b(olej|oleje).*(winogron)/, oil(4517)],
  [/\b(olej|oleje).*(arachid|orzesz)|^arachidow/, oil(4042)],
  [/\b(olej|oleje|tluszcz).*\bryzow/, oil(4037)],
  [/olej rybi|^tran( |$)/, made({ kcal: 900, fat: 100, satFat: 20, unsatFat: 75 }, {}, { most: 3 })],
  // Of pumpkin seeds, hazelnuts, hemp: what vitamins they have differs from one to the other.
  [/^(?!.*(rzepak|roslin)).*\b(olej|oleje) .*(pest|nasion|orzech|awokad|konop|czarnusz|wiesiol|migdal|ostropest|ogorecz|dyni)/, made({ kcal: 884, fat: 100, satFat: 9, unsatFat: 86 }, { plantOil: 100 }, { culinary: true })],
  [/\b(olej|oleje|tluszcz).*(rzepak|roslin)|^rzepakow|^olej/, oil(4582)],
  [/margaryn|miks tluszcz/, of(4617, { plantOil: 40 }, { industrial: true, whole: true })],
  [/smalec|(tluszcz|sadlo).*(wieprz|gesi)|tluszcz( |$)(?!.*(mlecz|rosl|wolow|drob|kurcz))/, solidFat(4002)],
  [/(tluszcz|loj).*(wolow)/, solidFat(4001)],
  [/tluszcz.*(kurcz|drob|indy|kacz)/, solidFat(4542)],
  [/(tluszcz mlecz|maslo (klarow|odwodn|bezwod)|bezwodny tluszcz|ghee)/, solidFat(1003)],
  [/\bmasl(o|a|em)\b/, solidFat(1145)],
  [/majonez/, of(4025, { plantOil: 73 }, { whole: true })],

  // ---- cocoa and sweets ------------------------------------------------------------------------
  [/miazga kakao|masa kakao|pasta kakao|kakao masa/, of(19078)],
  [/czekolad.*(mlecz)|(mlecz).*czekolad|polewa mlecz/, of(19120, { addedSugar: 44 }, { whole: true })],
  [/bial.*czekolad|czekolad.*bial/, of(19087, { addedSugar: 45 }, { whole: true })],
  [/czekolad.*(gorzk|ciemn|wytraw)|(gorzk|ciemn).*czekolad/, of(19903, { addedSugar: 35 }, { whole: true })],
  [/krem.*(orzech|kakao)|nadzienie.*(orzech|kakao)/, of(19125, { addedSugar: 50 }, { industrial: true })],
  [/czekolad|polew|kuwertur/, of(19902, { addedSugar: 47 }, { whole: true })],
  [/kakao/, of(19165)],
  [/dzem|konfitur|marmolad|powidl/, of(19297, { fruit: 0.25, addedSugar: 48 }, { whole: true })],
  [/pianki|\bzelki|cukierk|landryn/, of(19107, { addedSugar: 75 }, { industrial: true })],

  // ---- milk ------------------------------------------------------------------------------------
  // What is made of milk says so ("ser z mleka koziego"), so it stands before milk.
  [/(twarog|twaroz|quark|ser bial).*(odtl|chud|0 ?%)|(odtl|chud).*(twarog|twaroz)/, of(1012, { cheese: 100 }, { pressed: true, made: { kcal: 86, protein: 17, fat: 0.4, satFat: 0.2, unsatFat: 0.1, carbs: 3.5, sugars: 3.5, water: 78, sodium: 40 } })],
  [/twarog|twaroz|quark|ser(ek)? bial/, of(1012, { cheese: 100 }, { pressed: true, made: { kcal: 132, protein: 18, fat: 4.7, satFat: 3, unsatFat: 1.4, carbs: 3.7, sugars: 3.7, water: 72, sodium: 40 } })],
  [/(mleko|mleczko|smietank\S*|napoj|krem|ekstrakt).*kokos|kokosow\S* (mlek|mlecz)/, dairy(12117)],
  [/(napoj|mleko|baza|ekstrakt).*(sojow)/, of(16120, { legume: 0.1 })],
  [/(napoj|baza|mleko).*(owsian)/, made({ kcal: 45, protein: 1, fat: 1, carbs: 7.5, sugars: 4, fibre: 0.8, water: 89 }, { wholeGrain: 0.3 })],
  [/(napoj|baza|mleko).*(migdal)/, of(14091, { nuts: 0.2 })],
  [/(napoj|baza|mleko).*\bryzow/, of(14639)],
  [/(koncentrat|izolat|hydroliz\S*).*serwat|serwatk.*(koncentrat|izolat)|bialk\S* serwat|\bwp[ci]\b/, of(14066, {}, { industrial: true })],
  [/mineral\S* (z )?mle/, nothing(2)],
  // A gram of the protein comes with 24 mg of calcium (Wang and Moraru 2021, doi:10.3168/jds.2020-19483, read on 2026-12-24): what is filtered out of milk keeps most of it. Of the rest nothing is known.
  [/bial(k\S*|ek) (z )?mle|kazein|koncentrat bial(k|ek)/, made({ kcal: 360, protein: 81, fat: 1.5, satFat: 1, carbs: 5, sugars: 5, water: 5, sodium: 150, calcium: 1944 }, {}, { industrial: true, dairy: true })],
  [/serwat.*(proszk|suszon|odmineral|odbial|zmniejsz|obniz)|permeat|(proszk|suszon|preparat).*serwat/, of(1115, {}, { industrial: true })],
  [/serwat/, of(1114, {}, { fresh: true })],
  [/maslank.*(proszk|suszon)|(proszk|suszon).*maslank/, of(1094)],
  [/maslank/, of(1088)],
  [/jogurt.*(odtl|0 ?%|proszk|chud)|(odtl|chud|proszk).*jogurt/, of(1118, { yoghurt: 0.41 }, { fresh: true })],
  [/skyr/, of(1256, { yoghurt: 0.41 })],
  [/jogurt/, of(1116, { yoghurt: 0.41 }, { fresh: true })],
  [/kefir|zsiadle/, of(1289, { yoghurt: 0.41 })],
  [/mascarpone/, of(1017, { cheese: 100 }, { pressed: true, made: { kcal: 412, protein: 5, fat: 42, satFat: 28, unsatFat: 12, carbs: 4, sugars: 4, water: 48, sodium: 50 } })],
  [/ser\S* topion|topion\S* ser/, cheese(1253, { industrial: true })],
  // "Serek śmietankowy" is cream cheese, and "ser gouda śmietankowy" is a hard one.
  [/(^| )(serek|serki) (\S+ )?(smietank|kremow|kanapk|puszyst)|(^| )ser (smietank|kremow)|(kremow|smietank|puszyst)\S* ser(ek|ki)?( (?!bawar)|$)|philadelph/, cheese(1017)],
  [/ricott/, cheese(1036)],
  [/serek? wiejsk|cottage|ziarnist\S* ser/, cheese(1012)],
  [/mozz?arel/, cheese(1026)],
  [/parmez|parmig|grana pad|pecorin|dojrzewajac.*tward/, cheese(1033)],
  [/feta|balkansk|(^| )ser\S* (\S+ )*salatkow|typu greck|solankow/, cheese(1019)],
  // The mould itself is named in the list of the cheese.
  [/camemb|(^| )ser(y|a|em|ek)? .*bial\S* plesn/, cheese(1007)],
  [/(^| )brie/, cheese(1006)],
  [/(^| )ser(y|a|em|ek)? .*plesn|plesniow\S* ser|gorgonz|roquef|(^| )lazur( |$)|(^| )blue( |$)|rokpol/, cheese(1004)],
  [/(^| )ser(y|a|ek|ki)? .*koz|kozi\S* ser|chevre/, cheese(1159)],
  [/cheddar/, cheese(1009)],
  [/ementa|emment|szwajcar|gruy/, cheese(1040)],
  [/\bedam(u|ski\S*)?\b/, cheese(1018)],
  [/^(ser|sery|sera|serow)( |$)|gouda|gauda|podpuszczk\S* doj|ser zolt|proszek serow|serow\S* prosz|halloum/, cheese(1022)],
  [/nieslodz.*(zageszcz|skonden)|(zageszcz|skonden).*nieslodz/, of(1096)],
  [/(mlek|mlecz).*(zageszcz|skonden).*(slodz)|(slodz|slodzon).*(zageszcz|skonden).*mlek|(zageszcz|skonden).*mlek.*slodz/, of(1095, { addedSugar: 43 })],
  [/(mlek).*(zageszcz|skonden)|(zageszcz|skonden).*mlek/, of(1096)],
  [/(odtl|chud).*mlek.*(proszk|suszon)|mlek.*(proszk|suszon).*(odtl|chud)|mlek.*(odtl|chud).*(proszk|suszon)/, of(1091)],
  [/mlek.*(proszk|suszon)|(proszk|suszon).*mlek/, of(1212)],
  [/(odtl|odtluszcz|chud).*mlek|mlek.*(odtl|chud|bez tluszcz)|mlek\S* (0[.,]\d|0)( |$)/, of(1151, {}, { fresh: true })],
  [/(mlek).*(kozi)|(kozi\S*).*(mlek)/, of(1106)],
  [/(mlek).*(owcz)|(owcz\S*).*(mlek)/, of(1109)],
  [/mlek.*(pelne|3[.,]\d|swiez)|pelne mlek/, of(1211, {}, { fresh: true })],
  [/^mleko?( |$)|mlek(o|a|iem)( |$)/, of(1174, {}, { fresh: true })],
  [/smietank.*(proszk|suszon)|(proszk|suszon).*smietank/, of(1212)],
  [/smietank.*(kremow|3\d ?%?|kremowk)|kremowk/, of(1053)],
  [/smietank/, of(1052)],
  [/smietan/, of(1056)],

  // ---- eggs ------------------------------------------------------------------------------------
  [/(bialk\S* (jaj|kurz)).*(prosz|susz)|(prosz|susz).*bialk\S* jaj/, dairy(1136)],
  [/bialk\S* (z )?(jaj|kurz)/, dairy(1124)],
  [/zoltk.*(prosz|susz)|(prosz|susz).*zoltk/, dairy(1137)],
  [/zoltk/, dairy(1125)],
  [/jaj.*(prosz|susz)|(prosz|susz).*jaj/, dairy(1133)],
  [/^(?!makaron)((jaj|jajk|jajec|masa jaj|pasteryz\S* (masa )?jaj|swieze jaj|cale jaj)|.*jaj(a|o|ka|ko|ek|)( |$))/, dairy(1123)],

  // ---- sprouts: before the seeds they grow from. Those of grain go into flour ------------------------
  [/kielk.*(mung?|fasol|soj)|(mung?|fasol|soj).*kielk/, vegetable(11043, 0.96)],
  [/kielk.*(soczew|ciecierz)/, vegetable(11248, 1.3)],
  [/kielk.*rzodk/, vegetable(11676, 2.63)],
  [/^(?!.*(pszen|zyt|jeczm|orkisz|owsa|gryk)).*kielki( |$)/, vegetable(11001, 2.86)],

  // ---- flour of pulses, and pasta of it: further down all flour is of wheat ------------------------
  // Pasta of them alone, and not pasta with them: "z soczewicy", but not "z soczewica".
  [/^mak[ai] (\S+ )*(sojow|z soi)/, of(16115, { legume: 1.4 })],
  [/^mak[ai] (\S+ )*(ciecierz|cieciork)|(makaron|penne|spaghetti).* z (\S+ )?(ciecierzycy|cieciorki)( |$)/, legume(16056)],
  [/^mak[ai] (\S+ )*soczew|(makaron|penne|spaghetti).* z (\S+ )?soczewicy( |$)/, legume(16069)],
  [/^mak[ai] (\S+ )*(groch|grosz)|(makaron|penne|spaghetti).* z (\S+ )?(grochu|groszku)( |$)/, legume(16085)],
  [/^mak[ai] (\S+ )*fasol|(makaron|penne|spaghetti).* z (\S+ )?fasoli( |$)/, legume(16049)],
  [/^mak[ai] (\S+ )*lubin/, legume(16076)],

  // ---- cereals ---------------------------------------------------------------------------------
  [/(bez glutenu|bezglutenow)$|^(maka|mieszanka) .*bezglutenow/, flour(20061)],
  [/(?<!bez ?)gluten/, of(48052, {}, { industrial: true })],
  [/skrob.*(modyf|zmien)|modyf.*skrob/, of(20027, {}, { industrial: true })],
  [/skrob|maka (ziemniacz|z tapiok|z manioku)|tapiok|kudzu/, of(20027, {}, { culinary: true })],
  [/otreb.*(owsian)/, wholeFlour(20033)],
  [/otreb/, wholeFlour(20077)],
  [/zarod/, wholeFlour(20078)],
  [/komos|quino/, wholeGrain(20035)],
  [/amarant|szarlat/, wholeGrain(20001)],
  [/gryk|grycz|kasz\S* krakowsk/, wholeGrain(20009)],
  [/jaglan|^pros[oa]|z prosa/, wholeGrain(20031)],
  [/teff|sorgo/, wholeGrain(20031)],
  [/owsian|owies|owsa/, wholeGrain(8120)],
  [/bulgur/, wholeGrain(20012)],
  [/peczak/, wholeGrain(20004)],
  [/slod.*(jeczm|pszen|zytn)|maka ze slodu|^slod(u|y|owan\S*)?\b/, of(20130, { refinedGrain: 6.25 }, { most: 3 })],
  [/^(?!.*maka).*jeczm/, boiled(20005)],
  [/jeczm/, grain(20005)],
  [/orkisz.*(peln|razow)|(peln|razow).*orkisz/, wholeFlour(20140)],
  [/(zyt).*(peln|razow|ziarn|srut|platk|kielk)|(peln|razow|ziarn|srut|platk|kielk).*(zyt|zytn)/, wholeFlour(20062)],
  [/zakwas.*(zyt)|zyt.*zakwas/, made({ kcal: 175, protein: 5, fat: 0.7, carbs: 38, sugars: 0.5, fibre: 5, water: 55 }, { refinedGrain: 3.1 })],
  [/zakwas/, made({ kcal: 180, protein: 5.2, fat: 0.5, carbs: 38, sugars: 0.3, fibre: 1.4, water: 55 }, { refinedGrain: 3.1 })],
  [/zytn|z zyta|^zyt/, flour(20065)],
  [/(makaron|spaghetti|penne|lasagn).*(peln|razow)|(peln|razow).*(makaron|spaghetti|penne|lasagn)/, wholeGrain(20124)],
  [/(makaron|kluski|noodle|nudle).*(ryzow)/, boiled(20133)],
  [/^(?!.*(noodle|instant))(.*makaron.*jaj|kluski$|.*kluski (tarte|do zup|jajeczn))/, boiled(20409)],
  [/makaron.*(noodle|instant)|noodle/, grain(20409)],
  [/makaron|spaghetti|penne|lasagn|tagliatelle|fusilli|farfalle|fettuccin|linguin|pappardell|cannelloni|rigatoni|tortiglioni/, boiled(20420)],
  [/kuskus|couscous/, boiled(20028)],
  [/kaszk?a mann|semolin/, boiled(20466)],
  [/^kasza kukurydz/, boiled(8160)],
  [/(kukurydz).*(grys|kasz|maka|chrupk|platk|ekstrud)|(grys|kasz\S*|maka|chrupk|maki|platk\S*|masa) (.*)?kukurydz/, flour(20018)],
  [/ziarn\S* kukurydzy.*(popc|bez gmo)|popcorn|kukurydza (na popc|popcorn|pekaj)|^ziarno kukurydzy$/, wholeGrain(20014)],
  [/kukurydz.*(gotow|konserw|w zalew|slodk|cukrow)|^kukurydza$|ziarna kukurydz|kolb/, of(11172, {}, { fresh: true })],
  [/^kukurydzian/, flour(20018)],
  [/ryz\S*[^,]*(braz|peln|czerwon|czarn|dzik)|(braz|peln|czerwon|czarn|dzik)\S* ryz/, wholeGrain(20036)],
  [/^platki ryzowe( |$)/, boiled(20061)],
  [/(maka|grys|chrupk|platk).*ryz|ryz\S* (prepar|dmuch|ekstr|chrup)/, flour(20061)],
  [/^ryz|ryz( |$)/, boiled(20444)],
  [/bulk\S* tart|pieczyw|grzank|chleb|krakers|sucharek|panier(ka|ki|ce)?\b|panko/, of(18079, { refinedGrain: 4.5 }, { whole: true })],
  [/biszkopt|herbatn|wafel|wafl|ciast|placek|placki|tortill|spod/, made({ kcal: 420, protein: 7, fat: 12, satFat: 5, unsatFat: 6, carbs: 70, sugars: 20, fibre: 2.5, water: 8, sodium: 300 }, { refinedGrain: 4, addedSugar: 18 })],
  [/(pszen|pszennic|pszenic|graham).*(peln|razow|graham|ziarno|platk|srut|1850|2000)|(peln|razow|ziarn\S*|platk\S*|srut\S*|calego).*(pszen|pszenic|ziarn)|graham|pelnoziarn/, wholeFlour(20080)],
  [/kasza/, boiled(20466)],
  [/pszen|pszenic|durum|orkisz|plaskurk|samopsz|^mak[aio]( |$)|triticum|triticale/, flour(20481)],

  // ---- legumes ---------------------------------------------------------------------------------
  [/(izolat|bialk|teksturat|koncentrat|hydroliz).*(soj|soi)|(soj|soi).*(izolat|bialk|teksturat|koncentrat)/, of(16122, {}, { industrial: true })],
  [/(izolat|bialk|teksturat|koncentrat).*(groch|grosz|bobu|fasol|ciecierz|roslin|slonecz|ziemniacz|ryz)|(groch|grosz)\S* bialk/, of(16122, {}, { industrial: true })],
  [/sos sojow.*(prosz|susz)|(prosz|susz).*sos\S* sojow/, made({ kcal: 250, protein: 20, carbs: 40, sugars: 5, water: 5, sodium: 15000 }, {}, { most: 5 })],
  [/sos sojow|shoyu|tamari/, of(16123, {}, { most: 25, whole: true })],
  [/tofu/, of(16126, { legume: 0.4 }, { pressed: true })],
  [/tempeh/, of(16114, { legume: 0.6 })],
  [/miso/, of(16112, { legume: 0.4 }, { most: 20 })],
  [/(maka|kaszk|platk).*soj/, of(16115, { legume: 1.4 })],
  [/(^| )(soj|soi)/, legume(16108)],
  [/ciecierz|cieciork|hummus/, legume(16056)],
  [/soczew/, legume(16069)],
  [/fasolk\S* szpar|szparagow/, vegetable(11052, 0.91)],
  [/fasol\S* (czerw|kidney|azuki)|(czerw)\S* fasol|kidney/, legume(16032)],
  [/fasol/, legume(16049)],
  [/\bbob(u|em)?\b/, of(11088, { legume: 0.5 }, { fresh: true })],
  [/lubin/, legume(16076)],
  [/(maka|maki).*(grosz|groch)|^groch|grochu/, legume(16085)],
  [/groszek|groszku/, of(11312, {}, { fresh: true })],

  // ---- nuts and seeds --------------------------------------------------------------------------
  [/migdal/, nut(12061)],
  [/laskow/, nut(12120)],
  [/wlosk\S* orz|orz\S* wlosk/, nut(12155)],
  [/nerkow/, nut(12087)],
  [/pistac/, nut(12151)],
  [/brazyl/, nut(12078)],
  [/pekan/, nut(12142)],
  [/makadam/, nut(12131)],
  [/pini|pinii|pinio/, nut(12147)],
  [/arachid|orzesz\S* ziemn|orzech\S* ziemn|fistasz|^orzeszki/, nut(16087)],
  [/kasztan/, of(12098)],
  [/orzech|orzesz/, nut(12061)],
  [/slonecznik/, nut(12036)],
  [/(pest|nasion|ziarn)\S* (z )?dyni|^dyniow/, nut(12014)],
  [/tahin|(past|miazg|masl|krem)\S* .*sezam/, nut(12166)],
  // Sold hulled, unless it says otherwise. The hulls hold nearly all of the calcium.
  [/sezam.*(czarn|nieluskan)|(czarn|nieluskan)\S* sezam/, nut(12023)],
  [/sezam/, nut(12201)],
  [/lnian|iniane|\blen\b|nasion\S* lnu|siemi/, nut(12220)],
  [/chia|hiszpansk|salvia/, nut(12006)],
  [/konop/, nut(12012)],
  [/(^| )mak(u|iem|)( |$)|masa makow/, nut(2033)],
  [/kokos/, of(12108)],
  [/mieszank\S* (nasion|ziaren)|nasion|ziarna/, nut(12036)],

  // ---- meat -----------------------------------------------------------------------------------
  [/(mieso|miesa).*(oddziel|odkost).*mechan.*(wieprz)|(wieprz).*(oddziel|odkost).*mechan/, of(10114, { redMeat: 2 }, { industrial: true })],
  [/(oddziel|odkost)\S* mechan|\bmom\b|\bmdom\b/, of(5301, { poultry: 2 }, { industrial: true })],
  [/bialk\S* (wieprz|zwierz|kolagen|wolow|drob)|kolagen/, made({ kcal: 360, protein: 88, fat: 2, satFat: 0.7, unsatFat: 1.2, water: 8, sodium: 500 }, {}, { industrial: true, most: 4 })],
  [/zelatyn/, made({ kcal: 335, protein: 85.6, fat: 0.1, water: 13, sodium: 196 }, {}, { most: 4 })],
  [/watrob.*(kurcz|drob|indy|ges|kacz)|(kurcz|drob|indy|ges)\S* watrob|watrobk/, poultry(5027)],
  [/watrob/, meat(10110)],
  [/(zolad|serc).*(kurcz|indy|drob)/, poultry(5023)],
  [/karczoch/, vegetable(11007, 0.67)],
  [/serc/, meat(10103)],
  [/zolad|flak|flaki/, meat(13341)],
  [/ozor/, meat(10121)],
  [/\bkr(ew|wi|wia)\b/, made({ kcal: 78, protein: 18, fat: 0.2, water: 80, sodium: 200 }, { redMeat: 1 })],
  [/skor\S*.*(kurcz|drob|indy)/, poultry(5015)],
  [/skor(k|)\S*.*(wieprz)|^skorki$/, made({ kcal: 390, protein: 30, fat: 30, satFat: 10.5, unsatFat: 18, water: 40, sodium: 60 }, {}, {})],
  [/prosciut|serrano|parmensk|jamon/, cured(7028)],
  [/salami|chorizo|pepperoni/, cured(7072)],
  [/kielbas|kabanos|\bparow(k|e)|mortadel|frankfurt/, cured(7916)],
  [/bocz.*(wedz|parz|pieczon)|wedz.*(bocz|slonin)|bekon|bacon/, cured(10123)],
  [/(szynk).*(wedz|parz|gotow|konserw)|(wedz|parz|gotow)\S* szynk/, cured(7028)],
  [/bocz(?!n)|podgardl/, meat(10005)],
  [/slonin/, solidFat(10004)],
  [/piers.*(kurcz|kurzec)|(kurcz).*(piers)|filet.*(kurcz|kurzec)/, poultry(5062)],
  [/(udz|udo|uda|udk|podudz|cwiart|noga|nogi|skrzyd).*(kurcz)|kurcz.*(udz|udo|uda|udk|podudz|cwiart|noga|nogi|skrzyd)/, poultry(5091)],
  [/(piers|filet).*(indy)|indy.*(piers|filet)/, poultry(5710)],
  [/indy(k|cz)/, poultry(5305)],
  [/kacz/, poultry(5141)],
  [/\bges(i|ina|iny|iego)?\b/, poultry(5148)],
  [/kurcz|kurzec|\bdrob(iu|iow\S*)?\b|\bkur(a|y)\b|brojler/, poultry(5332)],
  [/krolik/, poultry(17177)],
  [/mies\S* (z )?dzik|^dzik$|sarn|jelen|dziczyzn/, meat(17164)],
  [/cielec|ciel(e|ak)/, meat(17142)],
  [/jagnie|baran|owczyn/, meat(17224)],
  [/(poledw|ligaw|udziec|rostbef|antrykot|zrazow).*(wolow)|(wolow).*(poledw|ligaw|udziec|rostbef|chud)/, meat(13901)],
  [/wolow|(^| )wol( |$)/, meat(23567)],
  // A fillet of cod is called the same as a loin of pork, and "polędwica łososiowa" is pork.
  [/^(?!.*(dorsz|mintaj|morszcz|miru|losos(?!iow)|tunczyk|halibut|sandacz|czarniak|plamiak|atlantyc|ryb)).*poledwic/, meat(10060)],
  [/schab/, meat(10020)],
  [/szynk/, meat(10010)],
  [/lopat|karkow|karcz(ek|ku)|golonk|golen|biodrow/, meat(10070)],
  [/zeber/, meat(10088)],
  [/wieprz|^mieso( |$)|miesn/, meat(10219)],

  // ---- fish -----------------------------------------------------------------------------------
  [/(losos|pstrag).*(wedz)|wedz\S* (losos|pstrag)/, fish(15077, 3.3)],
  [/losos|salmo salar/, fish(15236)],
  [/tunczyk|katsuwonus|euthynnus|thunnus/, fish(15123)],
  [/makrel|scomber/, fish(15046)],
  [/sledz|clupea|szprot|sprattus|matjas/, fish(15039)],
  [/sardyn|sardin/, fish(15088, 3.3)],
  [/ancho|sardel(?!k)/, fish(15002, 3.3)],
  [/dorsz|watlusz|gadus/, fish(15015)],
  [/mintaj|morszczuk|mirun|theragra|merluc/, fish(15066)],
  [/pstrag/, fish(15240)],
  [/karp( |$)|karpia/, fish(15008)],
  [/halibut/, fish(15036)],
  [/tilapi/, fish(15261)],
  [/pang[ai]|(^| )sum( |$)|suma( |$)/, fish(15234)],
  [/fladr|gladzic|(^| )sola( |$)/, fish(15028)],
  [/okon/, fish(15060)],
  [/szczupak/, fish(15062)],
  [/sandacz/, fish(15064)],
  [/wegorz/, fish(15025)],
  [/krewet/, fish(15149)],
  [/kalmar|osmiorn|matw/, fish(15175)],
  [/malz|omul|ostryg(a|i)?\b|mule( |$)/, fish(15164)],
  [/surimi|krab/, of(15109, { seafood: 2 }, { industrial: true })],
  [/ikr[ay]|kawior/, fish(15072)],
  [/(^| )ryb/, fish(15066)],

  // ---- vegetables -----------------------------------------------------------------------------
  [/pomidor.*(prosz)|(prosz).*pomidor/, of(11548, { driedVegetable: 5.5 })],
  [/pomidor.*(suszon)|suszon.*pomidor/, of(11955, { driedVegetable: 1.85 })],
  [/koncentrat.*pomidor|pasta pomidor/, of(11546, { vegetable: 1.53 })],
  [/ketchup/, of(11935, { vegetable: 0.58, addedSugar: 18 }, { whole: true })],
  [/(przecier|passat|puree|pure).*pomidor|passata/, vegetable(11547, 0.8)],
  [/pomidor|pizzutel|pelati/, vegetable(11529, 0.59)],
  [/ogor\S*.*(kisz|kwas|konserw|marynow|korniszon)|kornisz|(kisz|kwasz|konserw|marynow)\S* ogor/, of(11937, { vegetable: 0.65 })],
  [/ogor/, vegetable(11205, 0.83)],
  [/kapust\S*.*(kisz|kwas)|(kisz|kwasz)\S* kapust|kimchi/, of(11439, { vegetable: 0.71 })],
  [/kapust.*(pekin)/, vegetable(11119, 0.71)],
  [/kapust.*(czerw|modr)/, vegetable(11112, 1.11)],
  [/kapust/, vegetable(11109, 1.11)],
  [/brokul/, vegetable(11090, 1.25)],
  [/kalafior/, vegetable(11135, 0.91)],
  [/bruksel/, vegetable(11098, 1.11)],
  [/kalarep/, vegetable(11241, 0.74)],
  [/jarmuz/, vegetable(11233, 2)],
  [/szpinak/, vegetable(11457, 1.43)],
  [/botwin|szczaw/, vegetable(11086, 1.33)],
  [/roszponk/, vegetable(11190, 1.4)],
  [/rukol/, vegetable(11959, 2.5)],
  [/salat\S* lodow|lodow\S* salat/, vegetable(11252, 0.7)],
  [/salat\S* rzymsk|rzymsk\S* salat/, vegetable(11251, 1.06)],
  [/salat\S* maslow|maslow\S* salat/, vegetable(11250, 0.9)],
  // "Sałatka" is a dish.
  [/salat(?!k)|mix salat|endyw|cykori|radicchio/, vegetable(11253, 1)],
  [/rzodkiew|\brzep(a|y)\b/, vegetable(11429, 0.8)],
  [/seler\S* nac|lodyg\S* seler/, vegetable(11143, 0.83)],
  [/seler/, vegetable(11141, 0.75)],
  [/natk|lisc\S* pietr|nac pietr|(zielon)\S* pietrusz/, vegetable(11297, 0.83)],
  [/pietrusz/, vegetable(11298, 0.75)],
  [/pasternak/, vegetable(11298, 0.75)],
  [/marchew|marchw/, vegetable(11124, 0.8)],
  [/burak|burac|cwikl/, vegetable(11080, 0.74)],
  [/cebul.*(dym)|szczypior/, vegetable(11291, 1)],
  [/szalot/, vegetable(11677, 0.63)],
  [/cebul/, vegetable(11282, 0.63)],
  [/czosn/, of(11215, { vegetable: 0.74 }, { fresh: true, most: 6 })],
  [/(^| )pory?( |$)|pora( |$)/, vegetable(11246, 1.11)],
  [/(papryk\S*.*(slodk|mielon|wedz|prosz|przypraw|cayen|susz))|cayen|(mielon|slodk|wedzon|susz)\S* papryk|(chil|piri).*(mielon|prosz|susz|platk)|(mielon|susz)\S* chil/, spice(2028)],
  [/chil|jalap|piri|peperon|ostr\S* papryk|papryk\S* ostr/, of(11819, { vegetable: 0.8 }, { fresh: true, most: 4 })],
  [/papryk\S* .*(konserw|marynow)|(konserw|marynow)\S* .*papryk/, of(11943, { vegetable: 0.83 })],
  [/papryk|papryczk/, vegetable(11821, 0.83)],
  [/baklaz|oberzy/, vegetable(11209, 1.25)],
  [/cukini|kabacz|patison/, vegetable(11477, 0.87)],
  [/dyni|dynia/, vegetable(11422, 0.87)],
  [/szparag/, vegetable(11011, 0.74)],
  [/(grzyb|borowik|podgrzyb|kozak|maslak|kurk[ia]( |$)|kurek).*(susz)|(susz)\S* (grzyb|borowik|podgrzyb)/, of(11268, { driedVegetable: 8 })],
  [/pieczar|grzyb|borowik|podgrzyb|maslak|kurk[ia]( |$)|kurek|boczni|shiitake|shimeji|kozak|kozlarz/, vegetable(11260, 1.43)],
  [/oliw\S*.*(czarn|kalam)|(czarn)\S* oliw/, of(9193, { vegetable: 0.74, plantOil: 9.4 })],
  [/\boliw/, of(9195, { vegetable: 0.74, plantOil: 13 })],
  [/kapar/, of(2054, { vegetable: 0.7 }, { most: 10 })],
  [/awokad/, of(9037, { vegetable: 0.69, plantOil: 13 }, { fresh: true })],
  [/batat|slodki\S* ziemn/, vegetable(11507, 0.75)],
  [/(ziemnia).*(platk|prosz|susz|granul)|(platk|susz|prosz|granul|rozdrobn)\S*.* ziemnia|puree ziemn/, of(11378)],
  [/ziemnia|kartof|frytk/, of(11352, {}, { fresh: true })],
  [/fenkul|koper wlos/, vegetable(11957, 1.18)],
  [/spirulin/, of(11667, {}, { most: 5 })],
  [/(^| )(alg|glon)|nori|wakame|wodorost/, of(11446, { vegetable: 1.25 }, { fresh: true })],
  [/chrzan|wasabi/, of(2055, {}, { most: 60 })],
  [/(mieszank\S* )?warzyw|wloszczyzn/, vegetable(11583, 0.7)],

  // ---- fruit ----------------------------------------------------------------------------------
  // Boiled in syrup for days. Nothing is left of the vitamin C.
  [/kandyz/, of(9426, { addedSugar: 80 }, { whole: true })],
  [/rodzyn|sultank/, of(9298, { driedFruit: 1.33 })],
  [/daktyl/, of(9087, { driedFruit: 1.33 })],
  [/figi|fig( |$)/, of(9094, { driedFruit: 1.33 })],
  [/zurawin.*(susz|slodz)|(susz|slodz)\S* zurawin/, of(9079, { driedFruit: 1.79, addedSugar: 60 })],
  [/zurawin/, fruit(9078, 0.69)],
  [/sliw\S*.*(susz|kalifor)|susz\S* sliw/, of(9291, { driedFruit: 1.18 })],
  [/morel\S*.*(susz)|susz\S* morel/, of(9032, { driedFruit: 1.54 })],
  [/jablk|jablek|jablec/, fruit(9003, 0.91)],
  [/truskaw|poziom/, fruit(9316, 0.69)],
  [/malin/, fruit(9302, 0.69)],
  [/borowk|jagod/, fruit(9050, 0.69)],
  [/jezyn/, fruit(9042, 0.69)],
  [/(czarn\S* )?porzecz|aroni|czarny bez|bzu/, fruit(9083, 0.69)],
  [/agrest/, fruit(9107, 0.69)],
  [/wisni|wisien/, fruit(9063, 0.65)],
  [/czeres/, fruit(9070, 0.65)],
  [/sliw|mirabel/, fruit(9279, 0.61)],
  [/brzoskw|nektary/, fruit(9236, 0.65)],
  [/morel/, fruit(9021, 0.61)],
  [/grusz/, fruit(9252, 0.61)],
  [/winogr/, fruit(9132, 0.67)],
  [/(skork|zest|skor)\S* .*(pomar|cytr|limon)/, of(9216, {}, { most: 5 })],
  [/pomarancz/, fruit(9200, 0.54)],
  [/mandaryn|klementyn|satsum/, fruit(9218, 0.54)],
  [/grejp|grapefruit|pomelo/, fruit(9111, 0.48)],
  [/cytryn|yuzu|bergam/, fruit(9150, 0.48)],
  [/limon|limet/, fruit(9159, 0.48)],
  [/banan/, fruit(9040, 0.67)],
  [/ananas/, fruit(9266, 0.61)],
  [/mang/, fruit(9176, 0.61)],
  [/kiwi/, fruit(9148, 0.57)],
  [/granat/, fruit(9286, 0.65)],
  [/arbuz/, fruit(9326, 0.67)],
  [/melon/, fruit(9181, 0.59)],
  [/papaj/, fruit(9226, 0.71)],
  [/marakuj|passion|meczennic/, fruit(9231, 0.43)],
  [/liczi|lychee/, fruit(9164, 0.6)],
  [/kaki|persym|sharon/, fruit(9263, 0.61)],
  [/pigw/, fruit(9296, 0.61)],
  [/rabarb/, vegetable(9307, 0.8)],
  [/goji/, of(9110, { driedFruit: 1.3 })],
  [/\broz(a|y)\b|hibisk|glog/, fruit(9083, 0.6)],
  [/owoc|bakali|jagodow/, fruit(9003, 0.7)],

  // ---- what gives taste -------------------------------------------------------------------------
  [/ocet balsam|octu balsam/, of(2069, {}, { most: 60, culinary: true })],
  [/(^| )(ocet|octu|octow)/, of(2053, {}, { most: 12, culinary: true })],
  [/musztard/, of(2046, {}, { whole: true })],
  [/gorczyc/, of(2024, {}, { most: 15 })],
  [/(ekstrakt|wyciag|autoliz).*drozdz|drozdz\S* (ekstrakt|autoliz)/, made({ kcal: 280, protein: 45, fat: 0.5, carbs: 20, fibre: 5, water: 5, sodium: 4000 }, {}, { most: 2.5 })],
  [/drozdz.*(susz|instant)|susz\S* drozdz/, of(18375, {}, { most: 2 })],
  [/drozdz|saccharomyces/, of(18374, {}, { most: 2.9 })],
  [/hydroliz/, of(16122, {}, { most: 2, industrial: true })],
  [/bulion|rosol|wywar|bujon/, of(6172, {}, { fresh: true })],
  [/(kaw).*(rozpuszcz|instant|ekstrakt)|(ekstrakt|rozpuszcz)\S* kaw/, of(14214)],
  [/\bkaw(a|y|e|ow\S*)\b|arabica|robusta/, of(14214)],
  [/herbat|camelia|camellia|rooibos|yerba|lisc bopf/, of(14366)],
  [/alkohol|spirytus|\brum(u|em)?\b|wodk|likier|brandy|koniak/, of(14037, {}, { most: 50 })],
  [/(^| )wino|(^| )wina|marsala/, of(14096)],
  [/(^| )piw[oa]/, of(14003)],
  [/bazyl|koper|koper(e)?k|mieta|miety|melis|kolendr\S* (swiez|lisc)|estragon|lubczyk/, of(2044, {}, { fresh: true, most: 35 })],
  [/pieprz/, spice(2030)],
  [/cynamon/, spice(2010)],
  [/kurkum/, spice(2043)],
  [/curry/, spice(2015)],
  [/imbir/, of(11216, {}, { fresh: true, most: 8 })],
  [/majeran/, spice(2023)],
  [/oregan/, spice(2027)],
  [/tymian|czab(er|ru)|macierz/, spice(2042)],
  [/rozmar/, spice(2036)],
  [/kmin(ek|ku)?|kumin/, spice(2005)],
  [/kolendr|coriand/, spice(2013)],
  [/galk\S* musz|muszkat/, spice(2025)],
  [/gozdzik/, spice(2011)],
  [/ziel\S* angiel/, spice(2001)],
  [/lisc\S* laur|laurow/, spice(2004)],
  [/kardam/, spice(2006)],
  [/kozierad/, spice(2019)],
  [/szafran/, spice(2037)],
  [/(^| )wanili|lask\S* wanil/, nothing(0.3)],
  [/przypraw|(^| )ziol|sumak|anyz|mieszanka smak|dodatki smak/, spice(2027)]
]
