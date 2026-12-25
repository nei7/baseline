/**
 * Which of our categories and aisles a product of a shop stands in, whatever the shop calls its shelves, or that it is no food at all.
 *
 * Every shop has its own tree of shelves, some hundreds of them, and changes it when it likes, so there is no table of shelves here. There is a table of words,
 * the same for a name and for a shelf, and each word says how much it can be trusted in either. A name is read by its head: "Baton z orzechami" is a bar and
 * not nuts. A shelf is read from the narrowest one up, until one of them says something: "Produkty świeże", "Bio" or the name of a brand say nothing.
 * Where the two disagree, the head of the name is right more often than the shelf, unless it is a word that can also be a taste ("czekolada") or
 * what a thing is made of ("pomidor").
 *
 * Measured on 25 December 2026 on the lists of 34 shops: see the test.
 */
import { type Aisle, type FoodCategory, aisleOf, normaliseText } from '@baseline/shared'

export interface Place {
  category: FoodCategory | null
  aisle: Aisle
  /** A shelf of food for small children. */
  forChildren?: true
}

/** 'meat' is raw, of an animal the word does not name. null: a shelf that can have anything on it. */
type Kind = FoodCategory | 'meat' | 'alcohol' | 'no food' | null
type Says = 0 | 1 | 2 | 3 | 4
type Row = readonly [inName: Says, onShelf: Says, kind: Kind, words: RegExp, aisle?: Aisle]

const ROWS: readonly Row[] = [
  // Two words that together are something else than the first of them alone.
  [3, 4, 'no food', /sol (?:do (?:kap|zmyw|stop|pran|akwar)|fizjol|emska|drogow)|plyn\w* (?:do|na|uniw|czyszcz|micel|dezyn|hamul|po |wielof|prze|chlod)|pasta (?:do (?:zeb|but|podl|czyszcz|prot|rak|sutk)|wybiel|bhp)|krem\w* (?:do (?:rak|twarz|stop|cial|golen|opal|depil|skory|wlos|piel|mas\b|masaz|biust|but|paznok)|pod oczy|pod prysz|na (?:dzien|noc|odpar|odlez|slon|zmarszcz)|przeciw|nawil|ochron|odzywcz|[bc]{2}\b|spf|intens|regener|wyglad|ujedr|koj|tlust|poltl|pielegn|brazu|matuj)|mleczko (?:do (?!kaw)|ochr|nawil|z filt|w spr|po op)|masl\w+ do (?:cial|rak|kap)|woda (?:toalet|perfum|kolons|utlen|micel|po gol|termal|destyl|demineral)|tonik (?:do|nawil|oczyszcz|micel|mat|lagodz)|proszek (?:do pran|uniw|czyszcz)|kapsulki (?:do (?:pran|zmyw)|z olej|zel)|platki (?:kosm|hig|pod ocz|do dem|kolag|bawel)|papier (?:toal|do piecz|do pak|sniad|kser|pakow|perg|scier|foto|ozd|prez)|syrop (?:na |od |przeciw|praw|z babki)|olej (?:siln|motor|do pil)|olejek (?:do (?:cial|kap|opal|wlos|mas|brod)|eteryczn|rycyn)|nasiona (?:traw|kwiat|ogrod)|cebulki kwiat|kwiaty? (?:ciet|donicz|sztucz)|ziemia (?:do|uniw|ogrod)|podloze|kart\w* (?:podar|upomin|prezent)|bon\w* (?:podar|upomin|towar)/],
  [3, 2, 'nuts_seeds', /masl\w+ (?:z )?(?:orzech|orzesz|migdal|nerkow|pistac|arach|fistasz|slonecz|sezam)|past\w+ (?:\d+%? )?(?:z )?(?:orzech|orzesz|migdal|nerkow|pistac|sezam|tahin|slonecz)|tahin|mieszank\w+ (?:studen|orzech|bakali|nasion|ziaren|nerkow)|platki migdal|migdal\w* (?:w )?platk|wiorki kokos|kokos\w* wiork|(?:orzesz|orzech|migdal|pistacj|nerkow)\w* (?:\w+ )?(?:praz|solon|w skorup|ziem|w chrup|panier|niesol|lusk|blansz)|nic ?nac/],
  [2, 2, 'nuts_seeds', /peanut butter/],
  [3, 3, 'spices', /drozdze (?:\w+ )?(?:suszon|instant|such)/],
  [3, 3, 'sausages', /suszon\w+ (?:kurcz|indy|wolow|filet|mies)|(?:kurcz|indyk|wolow|mies)\w* suszon/],
  [3, 3, 'fruits', /suszon\w+ (?:owoc|morel|sliwk|zurawin|figi|figa|daktyl|mango|jabl|banan|grusz|jagod|ananas|brzoskw|wisni|czeres|aroni|goji|morw|kantalup|papaj|truskaw|malin)|(?:owoc|morel|sliwk|zurawin|figi|mango|jabl|banan|grusz|jagod|ananas|brzoskw|wisni|aroni|morw|kantalup|papaj|truskaw|malin)\w* (?:\w+ )?(?:suszon|liofil|kandyz)|liofiliz\w+ (?:owoc|mango|jabl|banan|truskaw|malin|jagod|wisni)|rodzynk|daktyle|morwa/, 'dry'],
  [3, 3, 'vegetables', /suszon\w+ (?:grzyb|borowik|podgrzyb|pieczar|shii)|(?:grzyb|borowik|podgrzyb|prawdziw|shii?take|pieczar)\w* (?:\w+ )?suszon|grzyb\w* mun/, 'dry'],
  [3, 3, 'spices', /(?:bazyli|mieta|miety|natka|koperek|szczypior|kolendr|rozmaryn|szalwi|tymian|oregan|lubczyk|melis)\w* (?:\w+ )?(?:w donic|donic|swiez|pecz|ciet)|ziol\w* (?:w donic|swiez|donic|ciet)|swiez\w+ ziol/, 'produce'],
  [3, 3, 'beverages', /(?:mieta|melis|rumian|szalwi|pokrzyw|lipa|skrzyp|dziuraw)\w* (?:\w+ )?(?:fix|ex\b|\d+ ?(?:sasz|tor|t\b)|do zaparz|ekspres|toreb|saszet)/],
  [3, 2, 'fats_oils', /masl\w+ (?:rosl|wegan|kakaow|kokos)|margaryn|miks? tluszcz|mix tluszcz|tluszcz\w* (?:do smar|do piecz|mlecz|rosl)|miks do smar|mix do smar|masmix|finuu|delma\b|rama\b|benecol|kasia\b|smarowidl\w* rosl/, 'dairy'],
  [2, 3, 'soups_sauces', /produkt\w* rosl\w* z kokos|mlek\w+ kokos|mleczk\w+ kokos|krem kokos|smietank\w+ kokos|kokos\w+ (?:mlecz|smietan)|ekstrakt z kokos|wyciag z kokos|coconut (?:milk|cream)/, 'canned'],
  [3, 3, 'sweets', /(?:kanapk|baton|tort|rozek|rozk|ciast|deser|kubecz|przekask|kostk)\w* lodow[aey]\b|mochi\b/, 'frozen'],
  [3, 3, 'beverages', /lod\w* w kostk|lod krusz|kostk\w* lodu/, 'frozen'],
  [3, 3, 'sweets', /ptasie mlecz|mleczk\w+ (?:wanil|smietan|czekol|cytryn|w czek|owoc|smak|alpej|pomar|truskaw)|(?:krolewskie|alpejskie) mlecz|jaj\w+ (?:z )?(?:niespodz|czekol|kinder)|mleczna kanapk|kanapka mlecz|maxi king|blok czekol|kalendarz adw|chleb\w* marcep|syrop\w* (?:klon|z agaw|agaw|daktyl|cukrow|glukoz|kukurydz|z cykor)|platki sniadaniow\w+ (?:\w+ )?w form|makaronik|sos\w* (?:o smaku )?(?:czekol|karmel|toffi|wanil|slony karm)|wat[ay] cukr|sniezynki cukr|perelki (?:cukr|srebr|zlot)|pisak\w* (?:zel|kolor|past|dekor|cukr)|bakla[wv]|k[oa]z[iy]na[kc]|bez[ay]\b|beziki|opla?tk\w* kolor|rurk[ia] (?:waflow|z krem|kukurydz|kakao|nadziew|cynam)/],
  [3, 3, 'beverages', /mlek\w+ (?:rosl|sojow|owsi|migdal|ryzow|orkisz|konop|z owsa|z migd|orzech)|czekolad\w+ (?:do pic|na gorac|pitn|w proszk|rozpuszcz|instant|w sasz)|goraca czekol|pitna czekol|kawa zboz|mocca fix|happy cola/],
  [3, 4, 'dairy_eggs', /mullermilch|napoj\w* (?:\w+ )?(?:mleczn|jogurt|kefir|maslan|serwatk|ferment)|mleczn\w* napoj/],
  [3, 2, 'dairy_eggs', /smakija|belriso|(?<!di )riso\b(?! gallo)|violife|mus protein|kostka topion/],
  [3, 3, 'dairy_eggs', /koktajl\w* (?:mlecz|protein|jogurt)|zsiadle|bialk\w+ jaj|produkt\w* (?:sojow|kokos|owsian|rosl)|ser (?:zolty )?salami|deser\w* (?:mlecz|jogurt|sojow|serow)|rolad\w* (?:ustrz|ser)/],
  [3, 2, 'baked', /wafl\w+ (?:\w+ )?(?:ryz|kukur|zboz|jaglan|grycz|orkisz|pelnoz|wieloz|soczew|z ryz|z kukur)|chleb\w* (?:chrup|ryz|kukur)|pieczyw\w* chrup|chrupkie pieczyw|ciast\w+ (?:francus|filo|kruche\b|drozdz|na pierog|do pizz|na pizz|pizz|na piern)|spod\w* (?:do|na)|papier ryz|grosz\w* ptys|bulk\w* (?:do )?(?:hot|hamb|burg)|krazki ryz|placki (?:pszen|wieloz|do tort)|paluch\w* (?:chleb|slod|z mak|z ser)|wrap\w* (?:pszen|bezgl|peln|wielo|klas|orig)/],
  [3, 3, 'grains', /klusk\w+ (?:do zup|tart|lane|jaj)|zbozow\w+ (?:kul|musz|podus|krazk|kolk|platk|liter|gwiazd)|podusz\w* (?:zboz|czek)|kul\w+ (?:kakao|czekol)|piegolak|kul\w+ zboz|mieszank\w+ (?:do (?:\w+ )?(?:wyp|ciast|piecz|przyg|smaz)|na (?:muffin|chleb|ciast|nalesn|gofr|pancak|racuch|brown|pizz)|chlebow|piekarn|mak\b)|miksy? (?:wypiek|do wypiek|do ciast)|supermusli|ciast\w* (?:\w+ )?w proszk|mak\w* do wypiek/],
  [3, 3, 'snacks', /tortill\w* (?:chips|czips)|drobne pieczyw|chips\w* tortill/],
  [3, 3, 'meals', /(?:spaghet|makaron|penne|tagliat)\w* (?:\w+ )?(?:carbonar|bolo|napol|4 ser|w sosie)|(?:makaron|ryz|kuskus|soczewica|zupa|zupy|danie|dania|nudle|rosol)\w* (?:\w+ )?(?:instant|blyskaw)|goracy kubek|gorace kub|zupk|fixy?\b|pomysl na|przepis na|noodle|nudle|ramen|zapiefix|rollo\b|puree (?:ziemn|instant)|mac (?:n |and |i )?cheese|macn cheese|zup\w+ (?:chin|w prosz)/, 'dry'],
  [3, 3, 'meals', /krem (?:z )?(?:pomid|dyni|brok|boro|szpar|kalaf|pieczar|warzyw|grzyb|burak|grosz|marchew|por|cukin|ziemn|batat|cebul)|galaret\w+ (?:drob|wieprz|mies|z kurcz|z indyk|rybn|wielkan)|nozki|past[ay] (?:jaj|kanapk|z ciecierz|z soczew|z fasol|wegan|warzyw|do chleb|do kanap|do pieczyw)|lisc\w* winogr|placki (?:ziemn|z cuk)|plack\w+ ziemn|placek po w|lasagn\w+ (?:bol|z |szpin|mies|warzyw|wegan)|tortill\w* z (?:kurcz|indyk|wolow|warzyw|hummus|szynk|ser|los|tuncz|fal|kawal|mies|wieprz)|pasztet\w* (?:\w+ )?(?:soj|warzyw|wegan|rosl|z socz|z ciecierz|z fasol)|makaron\w* (?:\w+ )?z (?:sos|ser|kurcz|szpin|warzyw|mies|indyk|losos|tuncz|bocz|szynk|krewet)|dan\w* (?:gotow|obiad)|gotow\w+ dan|bezmies|rosl\w+ (?:mielon|kotlet|burger|parow|kielb|szynk|nugget|kebab|kurcz)|mielon\w+ (?:rosl|wegan|soj)|zamienn\w+ mies|alternatyw\w+ (?:\w+ )?mies|zamiast mies/],
  [3, 3, 'vegetables', /warzyw\w* (?:na patel|do piek|na par)|mieszank\w* na patel/, 'frozen'],
  [3, 3, 'fish', /(?:paluszk|past|konserw|filet|kotlet|burger|pulpet|przetwor|klops|stek|danie|dania)\w* (?:\w+ )?(?:rybn|krab|surimi|z losos|z tuncz|z makrel|lososi|tuncz|sledzi|z ryb|z krewet|z dorsz|z mint|makrel|kawior|dorsz)|fish (?:nugget|finger|stick|burger)|nugget\w* (?:rybn|z ryb|z dorsz|z losos)|owoc\w* morza/],
  [3, 3, 'fish', /watrob\w* (?:z )?dorsz/, 'canned'],
  [2, 2, 'meat', /rolad\w* (?:wieprz|drob|wolow|slask|miesn|schab|z (?:kurcz|indyk|schab|szynk))|mies\w+ (?:garmaz|mielon|gulasz)|sztuk\w* mies/],
  [3, 3, 'sausages', /(?:konserw|przetwor)\w* (?:\w+ )?(?:mies|wieprz|wolow|drob|turyst|tyrol|sapers|snia)|gulasz ang|mielonk|luncheon|pasztet podl/, 'canned'],
  [3, 1, 'vegetables', /(?:konserw|przetwor|przecier|koncentrat|puree)\w* (?:\w+ )?(?:warzyw|pomid|ogork|z pomid|strac)|passat|pomidor\w* (?:suszon|krojon|bez skor|w kaw|cale|pelati|siekan)|suszon\w+ pomid|korniszon|oliwk|oliwek|kapary|kaparow|kaparki|(?:marchew|kapust|burac)\w* (?:\w+ )?zasmaz|burac\w* (?:tart|wiork)|pelati|polpa|pulpa pomid|paprykarz warz|salatk\w+ (?:szwedz|obiad|szlach|ksiez|z (?:selera|bial|ogork|burac|czerw|kapus|patis|cukin)|wielowarz)|(?:ogork|ogork|ogorek|kapust|papryk|burac|grzyb|pieczar|cebul|seler|patison|dyni|dynia|czosn|warzyw)\w* (?:\w+ )?(?:konserw|marynow|kisz|kwasz|w zalew|w occ|malosol|kanapk|kozack|po kasz|po wies)|ogor\w* \w+ w (?:zalew|curry|chili)|kiszonk/, 'canned'],
  [3, 1, 'fruits', /(?:konserw|przetwor|przecier)\w* (?:\w+ )?owoc|(?:owoc|ananas|brzoskw|morel|gruszk|mandaryn|sliwk|wisni|czeres|jabl)\w* (?:\w+ )?(?:konserw|w pusz|w syrop|w zalew|w soku|w occ|w lekk)|jabl\w+ praz|frutt/, 'canned'],
  [3, 3, 'beverages', /mus\w* (?:\w+ )?(?:owoc|jabl|truskaw|banan|mango|grusz|malin|z owoc)|musy\b/],
  [3, 3, 'soups_sauces', /koncentrat\w* barszcz|barszcz\w* (?:\w+ )?koncentrat|kostk\w+ (?:rosol|bulion|warzyw|do rosol)|rosol\w* (?:\w+ )?(?:w kostk|kostk)|past[ay] (?:curry|tom\b|miso|srirach|chil|sojow|z chil|z papry|laksa|tikka|butter|nasi|bulgog|kung|korma|masala|z tamar|suree|harissa|kimchi|satay|gochu|teriyak|chrzan|wasabi|papryk|ssam|haris|katon|panang|do (?:dan|potraw|zup|curry))|kostk\w+ mies|(?:krem|glazura) balsam/],
  [3, 3, 'spices', /cukier (?:wanil|z wanil|cynam)|proszek do piecz|proszk\w* do piecz|soda (?:oczyszcz|spozyw|do piecz)|zelatyn|agar\b|zelfix|dzemix|pektyn|past\w+ wanil|ekstrakt\w* (?:natur|wanil)|smietan\w* fix|mieszank\w* do ogor|aromat\b|aromaty\b|olejek (?:do ciast|spoz|wanil|migdal|rum|cytr|pomar|arak)|platki (?:chil|drozdz)|papryka (?:slodka m|ostra m|wedz|mielon|chil|w prosz|czerwona miel)|czosnek (?:granul|suszon|mielon|w prosz)|cebul\w* (?:suszon|granul|mielon|praz|smaz)|kwasek|barwnik\w*|srodek zel|sol czosn|wloszczyzn\w* suszon|susz warzyw|warzyw\w* suszon/],
  [3, 3, 'sweets', /mas[ay] (?:kajm|krow|makow|marcep|cukr|orzech|karm|do wafl|plast|budyn|kokos|smietan)|kajmak|krem\w* (?:czekol|orzech|kakaow|do smar|do karp|karpat|do tort|do ciast|budyn|mleczn|kasztan|pistac|krowk|chalw|specul|ciastecz|z kakao|nugat|daktyl|cukier)|dekoracj|posypk|polew[ay]\b|lukier|lukr|cukier\b|cukry\b|slodzik|slodzid|ksylit|erytr|ste[wv]i|melas|fruktoz|glukoz|owoc\w* w czekol|orzech\w* (?:\w+ )*w czekol|bakali\w* w czekol|frut?zelin/],
  [3, 1, 'sweets', /deser\w* (?:w prosz|instant|do przyg|i dodat)/],
  [2, 2, 'sweets', /przekask\w* owocow|owocow\w* przekask/],
  [1, 2, 'pork', /szynk\w* (?:wieprz|surow|bez kosc|b k\b|kulka)|boczek (?:wieprz|surow|swiez|z kosc|bez kosc|ze skor|extra bez)|poledwic\w* wieprz|mies\w+ (?:\w+ )?wieprz/],
  [1, 2, 'beef', /poledwic\w* wolow|poledwica z wolow|mies\w+ (?:\w+ )?wolow|burger\w* (?:\w+ )?(?:wolow|z wolow|angus)/],
  [1, 2, 'poultry', /mies\w+ (?:\w+ )?(?:drob|z kurcz|z indyk)/],
  [1, 2, 'vegetables', /mieszank\w+ (?:wlosk|chinsk|\d ?sklad|europej|meksyk|warzyw)/],
  [3, 3, 'vegetables', /fasol\w* (?:\w+ )?szpar/],
  [3, 2, 'vegetables', /grosz\w+ (?:\w+ )?(?:zielon|konserw|cukr|mroz)|zielon\w+ grosz/],
  [2, 2, 'snacks', /kukurydz\w* (?:praz|smaz)|piwoszk|keski piwn/],

  // Drinks.
  [3, 3, 'alcohol', /napoj\w* (?:\w+ )?piwn/],
  [3, 3, 'beverages', /napoj|napoi\b|soki?\b|sokow\b|soku\b|soczek|soczk|nektar(?!yn|ow)|wod[ay]\b|lemoniad|oranzad|kombuch|kwas chleb|podpiw|kompot(?!ow)|smoothie|szot|shot|herbat(?!nik)|kapsulki|yerba|syrop[uy]?\b|izotonik|energetyk|bezalkoh/],
  [2, 3, 'beverages', /kaw[aey]\b|espresso|cappuc|capuc|latte\b|macchiat|americano|lungo|ristret|kakao\b|cykori|matcha|rooibos|ice tea|iced (?:tea|coffee)|tea\b|earl grey|energy\b|energet|izoton|isoton|koktajl\b|drink|frappe|rumianek|melisa\b|cola\b|tonic\b|tonik\b|napar/],
  [1, 3, 'beverages', /coca\b|pepsi|fanta\b|sprite|mirinda|schweppes|7 ?up\b|red bull|oshee|4move|powerade|nescafe|lavazza|jacobs|tchibo|inka\b|lipton|mojito\b|loyd|tiger\b|crazy wolf|monster\b(?! munch)|black energy|burn\b|rockstar|nesquik|czystek|pokrzyw|hibiskus|nap (?:gaz|ener|owoc|niegaz)/],
  [3, 3, 'alcohol', /alkohol|win[ao]\b|win\b|wodk|whisk|likier|koniak|brandy|tequil|wermut|vermut|nalewk|cydr|cider|szampan|piw[ao]\b|radler|miod\w* pitn|grzan\w+ (?:gal|wino|z wina)|spirytus|bourbon|sliwowic/],
  [1, 3, 'alcohol', /rum\b|gin\b|prosecco|martini|aperol|campari|lager\b|advocaat|soju\b|sake\b|grzaniec|somersby|aperitiv/],

  // Milk and eggs.
  [3, 3, 'dairy_eggs', /mleko\b|biomleko|mleczk|kefir(?!ow)|maslank|skyr|serek|serk[iua]\b|serkow\b|serki|twarog(?!ow)|twaroz|mascarp|jaja\b|jajk|jajo|jogobell|activia|almette|actimel|danonk|danio\b|fantasia|nabial|homogen|serwatk|smietan\w* (?:\w+ )?\d+ ?%/],
  [2, 3, 'dairy_eggs', /mleka\b|jogurt(?!ow)|jogurc|yoghurt|yogurt|smietan(?!k?ow)|maslo\b|masla\b|maselk|ghee|ser\b|sery\b|sera\b|serow\b|mozzarel|gouda|cheddar|camembert|brie\b|feta\b|parmez|parmig|gorgonz|ricott|emment|radamer|maa?sdam|tylzyc|raclette|rokpol|havarti|leerdam|zottarel|ayran|ementaler|edamsk|gruyer|hallou|oscyp|koryci|bryndz|bundz|burrat|manchego|pecorin|grana padano|shake\b/],
  [2, 2, 'dairy_eggs', /deser(?!ow)|pudding|monte\b|panna cotta/],

  [1, 1, 'dairy_eggs', /piatnic|laciat|mlekovit|mlekpol|bakoma|zott\b|hochland|president|turek\b|sierpc/],

  // Sweets.
  [3, 3, 'sweets', /lody\b|lodow\b|lod\b|sorbet|gelato|ice cream/, 'frozen'],
  [2, 3, 'sweets', /algida|cornetto|ben jerry|ben and jerry|haagen|grycan|big (?:milk|rozek)/, 'frozen'],
  [1, 3, 'sweets', /magnum/, 'frozen'],
  [3, 3, 'sweets', /pralin(?!ow)|bombonier|baton\b|batony|batonik|wafelk|wafel\b|wafer|wafle|andrut|herbatnik|biszkopt|piernik|pierniczk|delicj|markiz|cukierk|cukierek|draze|zelk|zelek|zelki|lizak|gum[ay]\b|landryn|karmelk|krowk|michalk|chalw|sezamk|marcepan|nugat|pianki\b|marshmal|irysy|dzem|konfitur|marmolad|powidl|kisiel|budyn(?!iow)|galaretk|pastylk|dropsy|ciastecz|tabliczk|figurk|figurek|rachatl|lokum|pismani|oblat/],
  [2, 3, 'sweets', /czekolad(?!ow|zie)|czekoladk|ciastk|toffi|toffee|trufl|torcik|cannol|churros|profiterol|tartalet|fondant|sople\b|szyszk|miod\b|miody\b|miodu\b|miodow\b|cookie/],
  [1, 1, 'sweets', /krem\b|kremy\b/],
  [1, 3, 'sweets', /nutella|m ?m ?s\b|halls|mentos|tic tac|orbit|haribo|nimm2|skittles|snickers|mars\b|twix|bounty|milky way|kitkat|kit kat|princess|prince polo|grzesk|knoppers|kinder|ferrero|rafael|raffael|merci|toffifee|lindt|lindor|milka|wedel|wawel|goplana|ritter|toblerone|oreo|jezyk|goralki|pryncy|krakuski|pieguski|lakotk|kardynalk|petit beur|leibniz|bahlsen|lambertz|kopernik\b|mieszko|solidarnosc|jutrzenk|roshen|vobro|lion\b|frulove|fitking|nutlove|mikolaj/],
  [0, 2, 'sweets', /slodycz|slodkosc/],
  [0, 1, 'sweets', /do smarow/],
  // Snacks.
  [3, 3, 'snacks', /chips|czips|krakers|pop ?corn|prazynk|chrupk(?!ie)|nachos|nacho\b|talark|grissin|bake rolls|flips|crunchips|pringles|lay ?s\b|cheetos|doritos|chio\b|peppies|monster munch/],
  [2, 3, 'snacks', /paluszk|precel|precl|paleczk\w* kukur|bruschet/],
  [1, 1, 'snacks', /snack|snak|przekas/],
  // Bread and cakes.
  [3, 2, 'baked', /chleb(?!ow)|bulk[ai]\b|bulek|bulecz|bagiet|polbag|rogal|kajzer|grahamk|croissant|paczek|paczki\b|drozdzowk|pieczyw|tost\b|tosty|toast|tortill|pita\b|lawasz|naan|focac|ciabat|suchar|paszteci|obwarzan|chalk|grzank|bajg|bochen|bochn|faworki|jagodziank|brioch|brioszk|burek|borek|cynamonk|podplomyk|pumpern|piadin|wrapy\b|wraps\b/],
  [2, 2, 'baked', /ciasto\b|ciasta\b|ciast\b|ciacho|sernik|szarlotk|makowiec|babk[ai]\b|babeczk|rolad|tort\b|torty|tart[ay]\b|muffin|donut|brownie|strucl|keks|mazurek|stollen|panettone|ekler|ptys|tiramis|placek|gofr|pins[ay]\b|rozek|racuch|piekarn|wypiek|sekacz|tacos?\b|rwaniec|buchta|miodownik|karpatka|kopiec kret/],
  // Dry goods.
  [3, 2, 'grains', /mak[ai]\b|platki|platkow\b|granol|owsiank|jaglank|otreb|bulka tart|bulki tart|panier\b|panierk|kleik|skrobi|corn flakes|cheerios|chocapic|cini minis|semolin/],
  [2, 3, 'grains', /musli|muesli|makaron|spaghet|penne|fusilli|tagliat|farfall|rigaton|swiderk|lasagn|cannel|ryz\b|ryzu\b|ryze\b|kasz[aey]\b|kaszk|kuskus|couscous|bulgur|quinoa|komos|amarant|tapiok/],
  [0, 1, 'grains', /sypkie|sniadani/],
  [1, 1, 'grains', /sorgo|orkisz\b|jeczmien\b|zyto\b|pszenic[ay]\b|owies\b|gryka\b|proso\b|ekspandow|tempur|blonnik\b|crunchy\b/],
  [3, 2, 'fats_oils', /olej\b|oleje|oleju\b|oliw[aey]\b|frytur/],
  [2, 2, 'fats_oils', /tluszcz/],
  [3, 2, 'fats_oils', /smalec|smalcu|smalcz/, 'dairy'],
  // What goes with a dish.
  [3, 3, 'soups_sauces', /sos\b|sosy|sosow|sosik|majonez|cwikl|dip\b|dipy|dressing|dresing|bulion|zakwas|tabasco|srirach|hoisin|winegret|adzik|adjik|ajvar|tzatzik|guacamol|ketchup|keczup|musztard|chrzan(?!ow)|pesto|marynat|glassa|sambal|gochuj|zasmazk/],
  [2, 3, 'soups_sauces', /salsa|teriyaki|harissa/],
  [1, 1, 'soups_sauces', /wasabi|tamaryn|miso\b/],
  [3, 3, 'spices', /przypraw|laska wanil|laski wanil|garam mas|jarzynka\b|vegeta\b|ocet|octy|octu/],
  [2, 3, 'spices', /pieprz\b|sol\b|soli\b|cynamon|kurkum|oregan|tymian|majeran|kminek|kmin\b|lisc\w* laur|ziele ang|curry|gozdzik|kardamon|galka musz|czarnuszk/],
  [1, 1, 'spices', /kucharek|kotanyi|prymat|kamis\b/],
  [3, 3, 'spices', /drozdze/, 'dairy'],
  [0, 1, 'spices', /do (?:ciast|wypiek|piecz|deser)\w*(?: (?:i|,) \w+)?/],
  // Dishes.
  [3, 3, 'meals', /pierog|pierozk|kopytk|knedl|pyzy|nalesnik|golabk|bigos|flaki|flaczk|gulasz(?!ow)|zup[ay]\b|zup\b|krupnik|zalewajk|barszcz|zurek|zur\b|kapusniak|zapiekank|kanapk(?!ow)|sandwich|hot ?dog|hamburger|cheeseburger|falafel|sushi|salatk(?!ow)|surowk|nugget|kotlet|schabowy\b|klops|pulpet|risott|paella|danie\b|dania\b|dan gotow|frytk|hummus|humus|tofu|tempeh|krokiet|pizz|wrap\b|burrito|tortellin|raviol|pad thai|lunch|sajgon|spring roll|gyoza|dim sum|uszka|gnocchi|strips|pielmien|chinkal|khinkal|manty\b|fasolka po|zraz|leczo|posilek|posilk|strogon|stroganow|kaszott|kartacz/],
  [2, 3, 'meals', /nasi gor|bami gor|lazani|mini ?burg|pancake|burger(?!ow)|kebab|kebap|gyros|klusk|rosol(?!ow)|lazank/],
  [1, 1, 'meals', /(?:grochow|pomidorow|ogorkow|jarzynow|fasolow|grzybow|pieczarkow|cebulow|szczawiow|kalafiorow|brokulow|dyniow)a\b/],
  [0, 3, 'meals', /obiad|garmaz/],
  [0, 1, 'meals', /wege|vege|wegan|wegetar|past[ay]\b|pasty\b/],
  // Meat made to be eaten as it is, then fish.
  [3, 2, 'sausages', /kielbas|parowk|parowecz|kabanos|salami|minisal|baleron|pasztet|mortadel|kaszank|salceson|metka|frankfurt|wedlin|wedzonk|kindziuk|pepperon|chorizo|prosciut|jamon|serdelk|suszona wolow|jerky|berlinki|fuet\b|miesiw|nduja|guancial|pancett|bresaol|spianat|salsicc|foie gras|rillet|przysmak (?:sniad|drwal|wojsk)/],
  [2, 2, 'sausages', /krakowska\b|szynk|szynecz|speck\b|coppa\b|konserwa\b|swiezonk|bekon|boczek|boczk[iu]|poledwic(?!zk)/],
  [2, 2, 'fish', /losos|sledz|tunczyk|makrel|dorsz|pstrag|halibut|mintaj|morszcz|karp\b|karpia|szprot|sardyn|anchois|krewet|malz|kalmar|osmiorn|surimi|kawior|ikra\b|paprykarz|ryb[ay]\b|rybn|rybk|tilapi|pang[ai]\b|fladr|wegorz|sandacz|rolmops|omulk|omulek|mule\b|koreczk|mirun|plamiak|czarniak|szczupak|ustrz(?:yg|yk)|matjas|matias|bismarck|moskalik|krab\b|kraby|raki\b|rakow|kalamarn|limanda/],

  // What a thing is made of, or what it tastes of: true of the thing itself only when nothing else says what it is.
  [1, 2, 'meat', /mies[oa]\b|miesn|podrob|watrob|serca\b|ozor|kosci\b/],
  [1, 2, 'poultry', /kurcza|kurczet|indyk|indycz|kaczk|kaczy|kaczek|ges\b|gesi|drob\b|drobi|skrzydel|udka|udko|udziec|podudz|korpus|piers|zoladk/],
  [1, 2, 'beef', /wolow|antrykot|rostbef|ligawa|stek\b|steki|befszt|ciele|angus|tatar|szponder|rozbratel/],
  [1, 2, 'pork', /wieprz|schab|karkow|karczek|golonk|zeberk|zeberek|lopatk|poledwiczk|slonin|podgardl/],
  [1, 2, 'lamb_game', /jagnie|baran|dzik|jelen|sarni|kroli[kc]|dziczyz|kozleci/],
  [1, 2, 'legumes', /fasol|groch|ciecierz|cieciork|soczewic|soja\b|soi\b|bob\b(?! snail)|straczk/],
  [2, 2, 'nuts_seeds', /orzechy|orzeszk|migdaly|pistacje|nerkowce/],
  [1, 2, 'nuts_seeds', /nerkowc|slonecznik|pestki|siemi|sezam|mak\b|chia|ziarna|ziarno|ziaren|wiork|fistasz|nasion/],
  [1, 0, 'nuts_seeds', /bakali/],
  [1, 1, 'nuts_seeds', /orzech|orzesz|migdal|pistacj|nerkow|pestk(?!ow)|kasztan|ostropest|len\b/],
  [1, 2, 'vegetables', /warzyw[ao]?\b|grzyby|kielki|kielkow|wloszcz/],
  [1, 1, 'vegetables', /pomid|ogorek|ogork|papryk|papryczk|cebul|czosn|marchew|pietruszk|seler|por\b|pory\b|burak|buracz|ziemnia[kc]|kapust|kalafior|brokul|bruksel|salat[aey]\b|rukol|szpinak|roszponk|cukini|baklaz|dyni|dynia|kukuryd|rzodk|kalarep|pieczark|boczniak|grzyb|kurk[ai]\b|borowik|podgrzyb|szparag|batat|warzyw|jalapen|karczoch|jarmuz|kimchi|imbir|rabarbar|szczaw(?!iow)|jarzyn|bambus|tykw|kanpyo|patison|maslaki|rydze|gaski\b|oliwek|ogorecz|mieszank\w+ (?:po|krolew)/],
  [2, 1, 'vegetables', /groszek|groszk/],
  [1, 1, 'vegetables', /przecier\b/, 'canned'],
  [1, 1, 'vegetables', /nori\b|alg[ia]?\b|wodorost|wakame|kombu\b/, 'dry'],
  [1, 1, 'vegetables', /antipast/, 'canned'],
  [1, 1, 'spices', /wanilia\b|chill?i\b|gorczyc/],
  [2, 1, 'spices', /bazylia\b|natka|koperek\b|szczypior(?!k?ow)|kolendra|rozmaryn\b|szalwia|lubczyk\b|estragon\b/, 'produce'],
  [1, 1, 'spices', /bazyli|mieta|koperk|koper\b|kolendr|rozmaryn|ziola|ziol\b/, 'produce'],
  [1, 2, 'fruits', /owoce\b|owocow\b/],
  [1, 1, 'fruits', /jabl|banan|grusz[ke]|truskaw|malin|borow|jagod|wisni|czeres|sliwk|brzoskw|nektaryn|morel|winogron|cytryn|limon|pomaran|mandaryn|grejpf|grapef|kiwi|mango|ananas|arbuz|melon|granat\b|figi\b|figa\b|daktyl|rodzynk|zurawin|porzecz|agrest|awokado|kokos\b|papaj|maraku|liczi|pomelo|owoc|aroni|rokitn|kaki\b|miechunk|jezyn|poziomk|lichi|kumkw|karambol|physal|jackfruit|kompotow/],
  [0, 2, null, /bakali|mrozonk|konserwy|przetwory|puszk|sloik/],

  // Things that are no food.
  [3, 4, 'no food', /(?<!dobra )karm[aey]\b|szampon|odzywk|mydl|mydel|dezodor|antyperspir|perfum|peeling|serum\b|szczotk|szczotecz|podpask|tampon|wkladk|pieluch|pieluszk|chustecz|recznik|serwet|scier|zmywak|gabk|worki|rekawic|folia|folie|odplam|odswiez|swiec[ae]\b|swieczk|znicz|zapalk|zapalnicz|bateri|zarowk|garnek|patelnia|talerz|sztucc|zabawk|klocki|lego\b|puzzle|kredk|zeszyt|dlugopis|papieros|tyton|zwirek|suplement|kreatyn|bcaa|wp[ci]\b|whey|kosmety|higien|chemia|bukiet (?:kwiat|roz|tulip)|tulipan|storczyk|poinsecj|chryzant|balsam(?!ic)|emulsj|mgielk|mask[ai]\b|maseczk|lakier|pomadk|szmink|zmywacz|waciki|patyczki (?:hig|kosm|do usz)|prezerwat|nawoz|trocin|pokarm|zwacz|gryzak|kolagen|elektrolit\w* (?:\w+ )?(?:w |tabl|sasz|prosz|musuj|\d+ ?(?:tabl|sasz|szt))|witamin[ay]\b/],
  [1, 4, 'no food', /zwierz|doniczk|kwiaty/],
  [1, 3, 'no food', /elektrolit/]
]

const isOpen = (pattern: string): boolean => pattern.split('(').length > pattern.split(')').length

/** The alternatives of a pattern, those in brackets left where they are. */
function alternatives({ source }: RegExp): string[] {
  const whole: string[] = []
  for (const part of source.split('|')) {
    const last = whole.at(-1)
    if (last !== undefined && isOpen(last)) whole[whole.length - 1] = `${last}|${part}`
    else whole.push(part)
  }
  return whole
}

interface Start { words: RegExp, rows: Row[] }

/** The words by their first two letters: a name is looked through once, and at each of its words only a few patterns are tried. */
function startsOf(says: 0 | 1): Map<string, Start> {
  const starts = new Map<string, { words: string[], rows: Row[] }>()
  for (const row of ROWS) {
    if (row[says] === 0) continue
    for (const words of alternatives(row[3])) {
      const bare = words.replace(/^\(\?<!.*?\)/, '')
      const firsts = bare.startsWith('(?:') ? bare.slice(3, bare.indexOf(')')).split('|') : [bare]
      for (const first of new Set(firsts.map((text) => text.slice(0, 2)))) {
        const start = starts.get(first) ?? { words: [], rows: [] }
        start.words.push(words)
        start.rows.push(row)
        starts.set(first, start)
      }
    }
  }
  return new Map([...starts].map(([first, { words, rows }]) => [first, { words: new RegExp(words.map((one) => `(${one})`).join('|'), 'y'), rows }]))
}

const IN_NAMES = startsOf(0)
const ON_SHELVES = startsOf(1)

interface Word { row: Row, at: number }

/** All the words of a text that say something, in their order. */
function wordsIn(text: string, starts: Map<string, Start>): Word[] {
  const said: Word[] = []
  let at = 0
  while (at < text.length) {
    const start = starts.get(text.slice(at, at + 2))
    let end = at
    if (start) {
      start.words.lastIndex = at
      const match = start.words.exec(text)
      if (match) {
        said.push({ row: start.rows[match.indexOf(match[0], 1) - 1]!, at })
        end = start.words.lastIndex - 1
      }
    }
    at = text.indexOf(' ', end) + 1 || text.length
  }
  return said
}

const plain = (text: string): string => normaliseText(text).replace(/[(:;+]/g, ' , ').replace(/[^a-z0-9%,.]+/g, ' ').replace(/,(?!\d)|(?<!\d),/g, ' , ').replace(/\.(?!\d)/g, ' ').replace(/ {2,}/g, ' ').trim()

/** Where a phrase of a name ends and the next begins. */
const CUT = /(?:^| )(,|z|ze|w|we|o|na|do|bez|od|dla|i|oraz|smak|smaku|a la) /g
/** What stands behind these is what the thing is for, or what is not in it. */
const FOR = new Set(['do', 'bez', 'od', 'dla'])

const strongest = (rows: readonly Row[], by: 0 | 1): Row | null => rows.reduce<Row | null>((best, row) => (best === null || row[by] > best[by] ? row : best), null)

interface Name { head: Row[], all: Row[] }

/** The head of a name is its first phrase that says something: "Pan Kowalski i Synowie, sos pomidorowy z bazylią" is a sauce. */
function readName(words: string): Name {
  const said = wordsIn(words, IN_NAMES)
  const all = said.map(({ row }) => row)
  let from = 0
  let isFor = false
  for (const cut of [...words.matchAll(CUT), null]) {
    const to = cut === null ? words.length : cut.index
    const head = isFor ? [] : said.filter(({ at }) => at >= from && at < to)
    if (head.length > 0) return { head: head.map(({ row }) => row), all }
    from = to
    isFor = cut !== null && FOR.has(cut[1]!)
  }
  return { head: [], all }
}

/** "Owocowe", "drobiowe": which of the wider shelf, not what it is. */
const ADJECTIVE = /^[a-z]+(?:ow[aey]|owych|[^i]n[ye]|[^i]nych)(?: |$)/
/** "Z wieprzowiną", "bez cukru" say nothing of what the thing is. */
const SILENT = /^(?:w|we|z|ze|o|na|bez(?! gluten)) (?!piekarn)/

/** What the narrowest shelf that says something says; one that can have anything on it is read with the wider one. */
function readShelves(path: readonly string[]): Row[] {
  let shelf = ''
  let said: Row[] = []
  for (let i = path.length - 1; i >= 0; i--) {
    if (SILENT.test(path[i]!)) continue
    shelf = `${path[i]!} ${shelf}`.trim()
    const rows = wordsIn(shelf, ON_SHELVES).filter(({ row, at }) => row[0] !== 1 || !ADJECTIVE.test(shelf.slice(at))).map(({ row }) => row)
    const best = strongest(rows, 1)
    if (best === null) continue
    said = rows.filter((row) => row[1] >= Math.min(2, best[1]))
    if (said.some((row) => row[2] !== null)) return said
  }
  return said
}

const MEATS: ReadonlySet<Kind> = new Set<Kind>(['meat', 'poultry', 'beef', 'pork', 'lamb_game'])
const isSame = (one: Row, other: Row): boolean => one[2] === other[2] || ((one[2] === 'meat' || other[2] === 'meat') && MEATS.has(one[2]) && MEATS.has(other[2]))

function settle({ head, all }: Name, shelf: readonly Row[]): Row | null {
  const noun = strongest(head, 0)
  const named = shelf.filter((row) => row[2] !== null)
  const best = strongest(named, 1)
  if (best === null) return noun ?? all[0] ?? null
  const isThere = (row: Row): boolean => named.some((one) => isSame(one, row))
  const sure = head.find((row) => row[0] >= 2 && isThere(row))
  if (sure) return sure
  const isMixed = named.length < shelf.length
  const says = isMixed ? 1 : new Set(named.map((row) => row[2])).size > 1 ? Math.min(2, best[1]) : best[1]
  if (noun && noun[0] >= says) return noun
  return all.find(isThere) ?? (says === 1 ? all[0] : null) ?? best
}

/** Said anywhere in a name, it is no food, whatever else it says. */
const NEVER_FOOD = /(?:^| )(?:dla (?:\w+ )?(?:psa|psow|kota|kotow|kociat|szczeniat|gryzoni|krolikow|ptakow|chomik\w*|papug\w*|rybek)|suplement diety|wyrob medyczny|lego|pod (?:prysznic|oczy)|po (?:goleniu|opalaniu)|do (?:\w+ )?(?:kapieli|ciala|twarzy|rak|wlosow|zebow|paznokci|stop|prania|plukania|mycia|czyszczenia|zmyw\w*|lazien\w*|wc|toalet\w*|golenia|opalania|brody|ust|protez|higieny|szorowania|tkanin|odplam\w*|samochodu|masazu|skory|cery|usuwania|udrazniania|demakijazu|pielegnacji)|spf ?\d*|filtry do \w+|na (?:mole|komary|myszy|mrowki|muszki|kleszcze))(?: |$)|(?:^| )alk\w* (?:do )?(?:[1-9]\d*|0[.,][6-9])(?:[.,]\d+)? ?(?:%|obj|vol)|(?:^| )(?:[1-9]\d*(?:[.,]\d+)?|0[.,][6-9]\d*) ?% ?(?:obj|vol|alk)/

const WITHOUT_ALCOHOL = /bez ?alk|bezproc|(?<!\d[.,]?)0(?:[.,][05])? ?%|(?:^| )(?:free|zero|cero|virgin|0 ?proc)(?: |$)/

/** By the age it is for, and by those who make nothing else. */
const FOR_CHILDREN = /(?:^| )(?:(?:po|od|powyzej) (?:ukonczeni\w+ )?\d{1,2}(?: \d{1,2})? ?(?:m|mies\w*|mc|m cy|m ca)(?: |$)|\d{1,2} ?(?:m c\w|mies\w*)(?: |$)|(?:po|od|powyzej) (?:1|2|1[.,]5) ?(?:r|roku|rok)(?: |$)|niemowl|gerber|hipp|bobovita|bebiko|bebilon|enfamil|nan (?:optipro|pro|expert)|humana|holle|babydream|bobo ?frut|kubus baby|(?:mleko|formula) (?:modyf|nastep|poczatk))/
const SHELF_FOR_CHILDREN = /niemowl|obiadki|modyfikowan|(?:od|po) \d{1,2}(?: \d{1,2})? ?mies/
const WIDE_FOR_CHILDREN = /(?:^| )(?:dziec|dziec\w+|niemowl\w*|maluch\w*)(?: |$)/

/** Which animal, the first that is said; the cuts only where none is, for a shoulder can be of any. */
const ANIMALS: readonly [RegExp, FoodCategory][] = [
  [/(?:^| )(?:wieprz|prosi|swin)/, 'pork'],
  [/(?:^| )(?:wolow|ciele|jalow|angus)/, 'beef'],
  [/(?:^| )(?:kurcz|kura|kury|kogut|indy|drob|kacz|ges(?:i|ina|)\b|przepior|perlicz|bazant)/, 'poultry'],
  [/(?:^| )(?:jagni|baran|dzik|jelen|sarn|kroli[kc]|dzicz|kozl|danie?l)/, 'lamb_game'],
  [/(?:^| )(?:karkow|karcz|schab|golonk|zeber|boczek|boczk|szynk|poledwiczk|podgardl)/, 'pork'],
  [/(?:^| )(?:antryk|rostbef|ligaw|stek|tatar|szponder|rozbratel|befszt|mostek|sztuka mies)/, 'beef'],
  [/(?:^| )(?:udo|udka|udko|udziec|skrzyd|podudz|filet z piersi|piers|korpus|cwiartk|porcja rosol)/, 'poultry']
]
const animalIn = (words: string): FoodCategory | null => ANIMALS.find(([one]) => one.test(words))?.[1] ?? null

const COOKED = /(?:^| )(?:wedzon|pieczon|(?<!wolno )gotowan|parzon|dojrzew|suszon|podsusz|maslan|sopock|konserw)/
/** A dinner with what goes with it, and meat dressed in something. */
const WITH_A_SIDE = /(?:^| )(?:z (?:\w+ )?(?:ryzem|makaronem|kasza|kaszotto|ziemniak\w+|puree|frytkami|klusk\w+|kluseczk\w+|kopytkami|gnocchi|kuskusem|bulgurem|penne|tagliatelle|spaghetti)|na (?:\w+ )?(?:makaronie|ryzu|kaszy|puree))(?: |$)/
const DRESSED = /(?:^| )(?:w (?:\w+ )?sosie|panier|w (?:\w+ )?panierc|nadziew|faszer|cordon)/

/** A ham of peas is a dinner without meat, as tofu is. */
const WITHOUT_MEAT = /(?:^| )(?:bezmies|bezryb|wegan|wegetar|wege\b|vege\b|(?<!olej\w* |tluszcz\w* )roslinn|sojow|seitan|zamiast)/

const IN_CHOCOLATE = /(?:^| )(?:(?:w|z) (?:\w+ ){0,2}(?:czekolad|polew)|obl\w+ czekol|czekoladow\w+ polew|w (?:\w+ )?karmel)/
/** Those who sell cakes as a powder to bake at home, and the words for it. */
const TO_BAKE = /(?:^| )(?:delecta|oetker|gellwe|celiko|emix|\w+ w proszku|mieszank\w+|do (?:\w+ )?(?:wypieku|pieczenia|przygotowania))(?: |$)/
const SHELF_TO_BAKE = /(?:^| )(?:do (?:\w+ )?(?:wypiek|piecz|ciast)|ciast\w* w prosz|miks|mieszank|sypk)/

/** The shelf of iced tea and one that has the milk on it too are not frozen. */
const FROZEN_SHELF = /^(?!.*(?:kaw|herbat|napoj|nabial|mrozonki i dania)).*mrozon/
const FROZEN = /(?:^| )(?:gleboko )?mrozon/
const TINNED = /konserw|przetwor|puszk|puszc|sloik|w zalew|marynow|marynat|koncentr|passat|przecier/
/** "Przetwory rybne" are herrings in a tub: fish is tinned only where a tin is meant. */
const TINNED_FISH = /konserw|puszk|puszc|(?:tunczyk|szprot|sardyn|makrel)\w* (?:\w+ )*(?:w (?:\w+ )?(?:olej|oliw|sos|wod|pomidor|zalew))/
const DRIED = /suszon|liofil|kandyz/
const DRY_SHELF = /bakali|suszon|orzech|sypk/
/** Herbs in a jar stand with the spices, those in a pot with the vegetables. */
const GROUND = /suszon|mielon|otart|granul|liofil|przypraw|prymat|kamis|kotanyi/

const CHILDREN: Place = { category: null, aisle: 'other', forChildren: true }

export function placeOn(path: readonly string[], name: string): Place | null {
  const words = plain(name)
  if (NEVER_FOOD.test(words)) return null
  const shelves = path.map(plain)
  const isOn = (shelf: RegExp): boolean => shelves.some((one) => shelf.test(one))
  const shelf = readShelves(shelves)
  const row = settle(readName(words), shelf)
  if (row?.[2] === 'no food') return null
  if (FOR_CHILDREN.test(words) || isOn(SHELF_FOR_CHILDREN) || (row === null && isOn(WIDE_FOR_CHILDREN))) return CHILDREN
  if (row === null) return { category: null, aisle: isOn(FROZEN_SHELF) ? 'frozen' : 'other' }
  const kind = row[2]
  if (kind === 'alcohol') return WITHOUT_ALCOHOL.test(words) || isOn(WITHOUT_ALCOHOL) ? { category: 'beverages', aisle: 'drinks' } : null
  const category = madeOf(row, words, shelves, shelf)
  if (category === null) return { category, aisle: 'meat' }
  return { category, aisle: whereOf(row, category, words, shelves) }
}

/** The same word stands for a raw fillet, a sausage and a dinner. */
function madeOf([, says, kind]: Row, words: string, shelves: readonly string[], shelf: readonly Row[]): FoodCategory | null {
  const isOn = (one: RegExp): boolean => shelves.some((text) => one.test(text))
  if ((MEATS.has(kind) || kind === 'sausages' || kind === 'fish') && (WITHOUT_MEAT.test(words) || WITHOUT_MEAT.test(shelves.at(-1) ?? ''))) return 'meals'
  if (MEATS.has(kind)) {
    if (WITH_A_SIDE.test(words) || (DRESSED.test(words) && !shelf.some((row) => MEATS.has(row[2])))) return 'meals'
    if (COOKED.test(words) || isOn(TINNED)) return 'sausages'
    return animalIn(words) ?? (kind === 'meat' ? animalIn(shelves.join(' ')) : kind as FoodCategory)
  }
  const category = kind as FoodCategory
  if ((category === 'fish' || category === 'soups_sauces' || category === 'vegetables' || category === 'legumes') && WITH_A_SIDE.test(words)) return 'meals'
  if ((category === 'nuts_seeds' || category === 'fruits' || category === 'snacks' || (category === 'baked' && /(?:^| )(?:wafl|krazk)/.test(words))) && IN_CHOCOLATE.test(words)) return 'sweets'
  if (category === 'baked' && says === 2 && (TO_BAKE.test(words) || isOn(SHELF_TO_BAKE)) && !/(?:^| )(?:pins|spod)/.test(words)) return 'grains'
  if (category === 'grains' && isOn(FROZEN_SHELF)) return 'meals'
  return category
}

function whereOf(row: Row, category: FoodCategory, words: string, shelves: readonly string[]): Aisle {
  const isOn = (one: RegExp): boolean => shelves.some((text) => one.test(text))
  if (isOn(FROZEN_SHELF) || (FROZEN.test(words) && category !== 'beverages')) return 'frozen'
  if (row[4] !== undefined && !(row[4] === 'produce' && (GROUND.test(words) || isOn(GROUND)))) return row[4]
  if (category === 'fish') return TINNED_FISH.test(words) || isOn(/konserw|puszk/) ? 'canned' : 'fish'
  if ((category === 'fruits' || category === 'vegetables') && (DRIED.test(words) || isOn(DRY_SHELF))) return 'dry'
  if ((category === 'fruits' || category === 'vegetables' || category === 'legumes' || category === 'sausages') && (TINNED.test(words) || isOn(TINNED))) return 'canned'
  return aisleOf({ name: '', category })
}
