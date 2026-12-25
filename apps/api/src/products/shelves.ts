/**
 * Which of our categories and aisles a product of a shop stands in, whatever the shop calls its shelves, or that it is no food at all.
 *
 * Every shop has its own tree of shelves, some hundreds of them, and changes it when it likes, so there is no table of shelves here. There is a table of words,
 * the same for a name and for a shelf, and each word says how much it can be trusted in either. A name is read by its head: "Baton z orzechami" is a bar and
 * not nuts. A shelf is read from the narrowest one up, until one of them says something: "Produkty świeże", "Bio" or the name of a brand say nothing.
 * Where the two disagree, the head of the name is right more often than the shelf, unless it is a word that can also be a taste ("czekolada") or
 * what a thing is made of ("pomidor").
 *
 * Seen on 25 December 2026 on 182 thousand products of 26 chains: 95 in 100 of the 20 thousand barcodes that two or more chains sell are in one category
 * in all of them, and 98 in 100 of those that the first three chains sell too are in theirs. By the name alone a product is where its shelf puts it 96 times
 * in 100. A change of a word is to be tried on all of them: it is seldom true of one product only.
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
  [3, 4, 'no food', /sol (?:do (?:kap|zmyw|stop|pran|akwar)|fizjol|emska|drogow)|filtry\b|filtr\w* (?:papier|do )|plyn[uy]?\b (?:do|na|uniw|czyszcz|micel|dezyn|hamul|po |wielof|prze|chlod)|pasta (?:do (?:zeb|but|podl|czyszcz|prot|rak|sutk)|wybiel|bhp)|krem\w* (?:do (?:rak|twarz|stop|cial|golen|opal|depil|skory|wlos|piel|mas\b|masaz|biust|but|paznok)|pod oczy|pod prysz|na (?:dzien|noc|odpar|odlez|slon|zmarszcz)|przeciw|nawil|ochron|odzywcz|[bc]{2}\b|spf|intens|regener|wyglad|ujedr|koj|tlust|poltl|pielegn|brazu|matuj)|mleczko (?:do (?!kaw)|ochr|nawil|z filt|w spr|po op)|masl\w+ do (?:cial|rak|kap)|woda (?:toalet|perfum|kolons|utlen|micel|po gol|termal|destyl|demineral)|tonik (?:do|nawil|oczyszcz|micel|mat|lagodz)|proszek (?:do pran|uniw|czyszcz)|kapsulki (?:do (?:pran|zmyw)|z olej|zel)|platki (?:kosm|hig|pod ocz|do dem|kolag|bawel)|papier (?:toal|do piecz|do pak|sniad|kser|pakow|perg|scier|foto|ozd|prez)|syrop (?:na |od |przeciw|praw|z babki)|olej (?:siln|motor|do pil)|olejek (?:do (?:cial|kap|opal|wlos|mas|brod)|eteryczn|rycyn)|nasiona (?:traw|kwiat|ogrod)|cebulki kwiat|kwiaty? (?:ciet|donicz|sztucz)|ziemia (?:do|uniw|ogrod)|podloze|kart\w* (?:podar|upomin|prezent)|foli[ae] (?:alum|spoz|do|kuch|strecz|bab)|bukiet (?:kwiatow\b|roz|tulip)|emulsj\w* (?:do|nawil|mycz|oczyszcz|ochron)|mgielk\w* (?:do|nawil|zapach)|pokarm\w* (?:dla|ryb|ptak|roslin)|gryzak\w* (?:sil|gum|wod|z wod|dla)|(?<!dobra )karm[aey]\b (?:\w+ )?(?:such|mokr|dla|pelno|byt|uzup|puszk)|witamin\w* (?:[abcdek]\d{0,2}\b|mus|w tabl|w krop|w zel|prenat|dla)|pomadk\w* (?:do|ochron|nawil|kolor)|bon\w* (?:podar|upomin|towar)/],
  [4, 2, 'dairy_eggs', /mullermilch|smakija|belriso|wege siostry (?!sos|osel)|monte snack/],
  [4, 0, 'sweets', /platki (?:\w+ ){0,2}w form\w+ baton/],
  [4, 3, 'beverages', /kaw[aey] (?:ziarn|mielon|rozpuszcz|palon|kapsul|parzon|zboz)/],
  [4, 0, 'soups_sauces', /vegeta (?:\w+ )?(?:rosol|bulion)/],
  [4, 0, 'fats_oils', /przyprawa na bazie oliw/],
  [4, 0, 'meals', /vegeta nood/, 'dry'],
  [4, 0, 'grains', /makaron\w* (?:(?:chinsk|pszenn|jajeczn)\w* (?:blyskaw|instant)|(?:blyskaw|instant)\w* (?:chinsk|pszenn|bez jaj|z jaj|house of asia))(?!.* (?:smak|sos|zup|cup|kub))|kuskus kasza|fix panierk/, 'dry'],
  [0, 2, 'nuts_seeds', /kremy i masla|masla i kremy/],
  [0, 2, 'sweets', /masl\w+ czekol/],
  [0, 1, 'vegetables', /(?:owoc\w*(?: (?:i|,|oraz))? warzyw|warzyw\w*(?: (?:i|,|oraz))? owoc)\w*(?: (?:i|,|oraz) (?:grzyb|ziol|kielk)\w*)*/],
  [4, 3, 'beverages', /nap\w* (?:\w+ )?(?:owsian|migdal|sojow|ryzow|orkisz|rosl|konop|gryczan|jaglan)/],
  [4, 2, 'meals', /bezmies|salatk\w* (?:\w+ ){0,2}(?:tuncz|surimi|sledz|rybn|losos|makrel)/],
  [4, 2, 'sausages', /jack link|keski piwn/],
  [3, 2, 'nuts_seeds', /masl\w+ (?:z )?(?:orzech|orzesz|migdal|nerkow|pistac|arach|fistasz|slonecz|sezam)|past\w+ (?:\d+%? )?(?:z )?(?:praz\w+ )?(?:orzech|orzesz|migdal|nerkow|pistac|sezam|tahin|slonecz)|tahin|mieszank\w+ (?:studen|orzech|bakali|nasion|ziaren|nerkow)|babk\w* (?:plesz|jajow|lancet)|plesznik|psyllium|platki migdal|migdal\w* (?:w )?platk|(?:wiorki|platki|plastry) kokos|kokos\w* wiork|(?:orzesz|orzech|migdal|pistacj|nerkow)\w* (?:\w+ )?(?:praz|solon|w skorup|ziem|w chrup|panier|niesol|lusk|blansz)|nic ?nac/],
  [3, 3, 'spices', /drozdze (?:\w+ )?(?:suszon|instant|such)/],
  [3, 3, 'sausages', /suszon\w+ (?:kurcz|indy|wolow|filet|mies)|(?:kurcz|indyk|wolow|mies)\w* suszon/],
  [3, 2, 'fruits', /kokos\w* (?:mlod|drink|bial|brazow|swiez|easy)/],
  [3, 3, 'fruits', /goji\b|frytki jablk|suszon\w+ (?:plastr\w* )?(?:owoc|kaki|melon|kiwi|porzecz|morel|sliwk|zurawin|figi|figa|daktyl|mango|jabl|banan|grusz|jagod|ananas|brzoskw|wisni|czeres|aroni|goji|morw|kantalup|papaj|truskaw|malin)|skork\w* (?:\w+ )?(?:pomar|cytr)|(?:owoc|morel|sliwk|zurawin|figi|mango|jabl|banan|grusz|jagod|ananas|brzoskw|wisni|aroni|morw|kantalup|papaj|truskaw|malin)\w* (?:\w+ )?(?:suszon|liofil|kandyz)|liofiliz\w+ (?:owoc|mango|jabl|banan|truskaw|malin|jagod|wisni)|(?:kaki|melon|kiwi|porzecz)\w* suszon|rodzynk|daktyle|morwa/, 'dry'],
  [3, 3, 'vegetables', /suszon\w+ (?:grzyb|borowik|podgrzyb|pieczar|shii)|(?:grzyb|borowik|podgrzyb|prawdziw|shii?take|pieczar)\w* (?:\w+ )?suszon|grzyb\w* mun/, 'dry'],
  [3, 3, 'spices', /(?:bazyli|mieta|miety|natka|koperek|szczypior|kolendr|rozmaryn|szalwi|tymian|oregan|lubczyk|melis)\w* (?:\w+ )?(?:, )?(?:w donic|donic|swiez|pecz|ciet)|ziol\w* (?:w donic|swiez|donic|ciet)|swiez\w+ ziol/, 'produce'],
  [3, 3, 'beverages', /(?:mieta|melis|rumian|szalwi|pokrzyw|lipa|skrzyp|dziuraw)\w* (?:\w+ )?(?:fix|ex\b|\d+ ?(?:sasz|tor|t\b)|do zaparz|ekspres|toreb|saszet)|verdin\b|fix suplement/],
  [3, 2, 'fats_oils', /masl\w+ (?:rosl|wegan|kakaow|kokos)|margaryn|miks? tluszcz|mix tluszcz|tluszcz\w* (?:do smar|do piecz|mlecz|rosl)|miks do smar|mix do smar|masmix|finuu|delma\b|rama\b|benecol|kasia\b|flora\b|optima\b|slynne\b|lumiko|smarowidl\w* rosl/, 'dairy'],
  [3, 0, 'sweets', /peanut butter (?:\w+ )?(?:czekol|cup|baton|cookie)|schogetten|toblerone|kul\w+ mocy|energy balls|pepero\b/],
  [2, 2, 'nuts_seeds', /peanut butter|orzech\w* (?:wlosk|lask|brazyl|pekan|makadam|macadam|piniow)/],
  [2, 3, 'soups_sauces', /mlek\w+ kokos|smietank\w+ kokos|kokos\w+ (?:mlecz|smietan)|ekstrakt z (?:miazszu )?kokos|wyciag z kokos|coconut (?:milk|cream)/, 'canned'],
  [3, 3, 'sweets', /(?:kanapk|baton|tort|rozek|rozk|ciast|deser|kubecz|przekask|kostk)\w* lodow[aey]\b|mochi\b/, 'frozen'],
  [3, 3, 'beverages', /lod\w* w kostk|lod krusz|kostk\w* lodu/, 'frozen'],
  [3, 3, 'sweets', /ptasie mlecz|mleczk\w+ (?:wanil|smietan|czekol|cytryn|w czek|owoc|smak|alpej|pomar|truskaw)|(?:krolewskie|alpejskie) mlecz|jaj(?:k\w*|eczk\w*|[aeo]) (?:[\w,%.]+ ){0,3}(?:niespodz|czekol|kinder|ferrero|milka|lindt)|niespodziank\w* (?:\w+ )?jajk|czekolad\w* (?:\w+ )?jajk|(?:kinder|ferrero|milka|lindt) (?:\w+ ){0,3}jaj(?:k|eczk|[aeo]\b)|mleczna kanapk|kanapka mlecz|maxi king|blok czekol|kalendarz ad[wv]|chleb\w* marcep|syrop\w* (?:klon|z agaw|agaw|daktyl|cukrow|glukoz|kukurydz|z cykor)|platki sniadaniow\w+ (?:\w+ )?w form|makaronik|sos\w* (?:o smaku )?(?:czekol|karmel|toffi|wanil|slony karm)|wat[ay] cukr|sniezynki cukr|perelki (?:cukr|srebr|zlot)|pisak\w* (?:zel|kolor|past|dekor|cukr)|bakla[wv]|k[oa]z[iy]na[kc]|bez[ay]\b|beziki|opla?tk\w* kolor|serca torun|kostk\w* domino|rurk[ia] (?:smak|czekol|waflow|z krem|kukurydz|kakao|nadziew|cynam)/],
  [3, 3, 'beverages', /mlek\w+ (?:rosl|sojow|owsi|migdal|ryzow|orkisz|konop|z owsa|z migd|orzech)|czekolad\w+ (?:do pic|na gorac|pitn|w proszk|rozpuszcz|instant|w sasz)|goraca czekol|pitna czekol|(?:mieta|melis\w*|pokrzyw\w*|rumian\w*) lisc|ziola mnicha|zielnik polski|kawa zboz|mocca fix|happy cola/],
  [3, 4, 'dairy_eggs', /mullermilch|napoj\w* (?:\w+ )?(?:mleczn|jogurt|kefir|maslan|serwatk|ferment)|mleczn\w* napoj/],
  [3, 2, 'dairy_eggs', /(?<!di )riso\b(?! gallo)|violife|mus protein|protein\w* mus\b|cocogh?urt|vegangurt|almighurt|zottorell|dziugas|kiri\b|pik nik|milk tiger|frischkas|puding|kostka topion/],
  [3, 3, 'soups_sauces', /produkt\w* kokos\w* (?:, )?(?:\d+ ?(?:ml|%)|do gotow)|krem kokos\w* (?:o zawartosci tluszczu |\w+ )?(?:\d+ ?(?:ml|%)|uht)|napoj kokos\w* w puszce|mlecz kokos|produkt\w* rosl\w* z\w* (?:\w+ )?kokos|mleczk\w+ kokos/, 'canned'],
  [3, 3, 'dairy_eggs', /jogurt\w* (?:pitn|do pic)|koktajl\w* (?:mlecz|protein|jogurt)|zsiadle|bialk\w+ jaj|produkt\w* (?:sojow|kokos|owsian|rosl)|ser (?:zolty )?salami|deser\w* (?:mlecz|jogurt|sojow|serow)|rolad\w* (?:ustrz|ser|kozi|plesn)|deser\w* (?:\w+ )?(?:ryz|owocowo ryz)|pudding\w* (?:protein|wysokobial)|protein pudding|ser\w* (?:\w+ )?tost|tost\w* (?:ser|plast)/],
  [3, 2, 'baked', /wafl\w+ (?:\w+ )?(?:ryz|kukur|zboz|jaglan|grycz|orkisz|pelnoz|wieloz|soczew|z ryz|z kukur)|chleb\w* (?:chrup|ryz|kukur)|pieczyw\w* chrup|chrupkie pieczyw|ciast[oa]? (?:francus|filo|kruche\b|drozdz|na pierog|do pizz|na pizz|pizz|na piern)|spod\w* (?:do|na|tort)|pizza (?:base )?spod|(?:ham|mini ?)burger\w* z sezam|papier ryz|grosz\w* ptys|bulk\w* (?:do )?(?:hot|hamb|burg)|krazki ryz|slone wafl|pandor|baz[ay] (?:do )?pizz|base pizza|placki (?:pszen|wieloz|do tort)|paluch\w* (?:chleb|slod|z mak|z ser)|wrap\w* (?:pszen|bezgl|peln|wielo|klas|orig)/],
  [3, 3, 'grains', /klusk\w+ (?:do zup|tart|lane|jaj)|zbozow\w+ (?:kul|musz|podus|krazk|kolk|platk|liter|gwiazd)|podusz\w* (?:zboz|czek)|piegolak|mlekolak|kul\w+ zboz|mieszank\w+ (?:do (?:\w+ )?(?:wyp|ciast|piecz|przyg|smaz)|na (?:muffin|chleb|ciast|nalesn|gofr|pancak|racuch|brown|pizz)|chlebow|piekarn|mak\b)|miksy? (?:wypiek|do (?:\w+ )?wypiek|(?:do|na) (?:ciast|chleb|pizz|nalesn))|pizza mix|supermusli|ciast\w* (?:\w+ )?w proszk|mak\w* do wypiek/],
  [3, 3, 'grains', /bulk\w* (?:\w+ )?tart/],
  [2, 2, 'meals', /ziemniaczk/],
  [2, 2, 'grains', /kul\w+ (?:miod|owsian|choco|sniad|ryz|kakao|czekol)/],
  [2, 3, 'vegetables', /kimchi/, 'canned'],
  [3, 3, 'snacks', /tortill\w* (?:chips|czips)|drobne pieczyw|chips\w* tortill/],
  [3, 3, 'grains', /makaron\w* (?:do |typu )?ramen|makaron\w* (?:\w+ ){0,3}(?:gnocchi|klusk|lazank|uszka)/],
  [3, 3, 'meals', /(?:spaghet|makaron|penne|tagliat)\w* (?:\w+ )?(?:carbonar|bolo|napol|neapol|4 ser|w sosie)|(?:makaron|ryz|kuskus|soczewica|zupa|zupy|danie|dania|nudle|rosol)\w* (?:\w+ )?(?:instant|blyskaw)|goracy kubek|gorace kub|zupk|fixy?\b|pomysl na|przepis na|noodle|nudle|ramen|zapiefix|rollo\b|samyang|buldak|puree (?:ziemn|instant|z (?:\w+ )?(?:cebul|bocz|grzan|smiet|maslem|ser)|\d ser)|mac (?:n |and |i )?cheese|macn cheese|zup\w+ (?:chin|w prosz)/, 'dry'],
  [3, 3, 'meals', /kurcza\w* (?:\w+ )?curry|chil\w+ con carne(?! , miesz)|zestaw obiad|panini\b(?! bul)|bukiet surow|krem (?:z )?(?:pomid|dyni|brok|boro|szpar|kalaf|pieczar|warzyw|grzyb|burak|grosz|marchew|por|cukin|ziemn|batat|cebul)|galaret\w+ (?:drob|wieprz|mies|z kurcz|z indyk|rybn|wielkan)|nozki|past[ay] (?:jaj|kanapk|z (?:\w+ )?(?:cieci|soczew|fasol|baklaz|papryk|warzyw|burak|marchew|dyni|groch|grosz|bob|batat|awokad)|wegan|rosl|warzyw|do chleb|do kanap|do pieczyw)|lisc\w* winogr|placki (?:ziemn|z cuk)|plack\w+ ziemn|placek po w|(?:kulk|kuleczk|lodeczk|cwiartk|slupk|krazk|plast)\w* ziemniacz|noisette|r[oe]+sti\b|hash brown|placuszk\w* ziemn|lasagn\w+ (?:bol|z |szpin|mies|warzyw|wegan)|tortill\w* z (?:kurcz|indyk|wolow|warzyw|hummus|szynk|ser|los|tuncz|fal|kawal|mies|wieprz)|pasztet\w* (?:\w+ )?(?:soj|warzyw|wegan|rosl|z (?:socz|cieci|fasol|kasz|dyni|gryk|tofu|warzyw))|makaron\w* (?:\w+ )?z (?:sos|ser|kurcz|szpin|warzyw|mies|indyk|losos|tuncz|bocz|szynk|krewet)|dan\w* (?:gotow|obiad)|gotow\w+ dan|rosl\w+ (?:mielon|kotlet|burger|parow|kielb|szynk|nugget|kebab|kurcz)|mielon\w+ (?:rosl|wegan|soj)|zamienn\w+ mies|alternatyw\w+ (?:\w+ )?mies|zamiast mies/],
  [3, 3, 'vegetables', /warzyw\w* (?:na patel|do piek|na par)|mieszank\w* na patel/, 'frozen'],
  [3, 3, 'fish', /poledwic\w* (?:mintaj|dorsz|z (?:mintaj|dorsz|losos))|(?:paluszk|past|konserw|filet|kotlet|burger|pulpet|przetwor|klops|stek|danie|dania)\w* (?:\w+ )?(?:rybn|krab|surimi|z losos|z tuncz|z makrel|lososi|tuncz|sledzi|z ryb|z krewet|z dorsz|z mint|mintaj|z ploc|makrel|kawior|dorsz)|fish (?:nugget|finger|stick|burger)|nugget\w* (?:rybn|z ryb|z dorsz|z losos)|owoc\w* morza/],
  [3, 3, 'fish', /watrob\w* (?:z )?dorsz/, 'canned'],
  [2, 2, 'meat', /rolad\w* (?:wieprz|drob|wolow|slask|miesn|schab|z (?:kurcz|indyk|schab|szynk))|mies\w+ (?:garmaz|mielon|gulasz)|sztuk\w* mies/],
  [3, 3, 'sausages', /(?:konserw|przetwor)\w* (?:\w+ )?(?:mies|wieprz|wolow|drob|turyst|tyrol|sapers|snia)|gulasz ang|mielonk|luncheon|pasztet podl/, 'canned'],
  [3, 1, 'vegetables', /(?:konserw|przetwor|przecier|koncentrat|puree)\w* (?:\w+ )?(?:warzyw|pomid|ogork|z pomid|strac)|passat|pomidor\w* (?:suszon|krojon|bez skor|w kaw|cale|pelati|siekan)|suszon\w+ pomid|korniszon|oliwk|oliwek|kapary|kaparow|kaparki|(?:marchew|kapust|burac)\w* (?:\w+ )?zasmaz|burac\w* (?:\w+ )?(?:tart|wiork)|pelati|polpa|pulpa pomid|paprykarz warz|ped\w+ bambus|salatk\w+ (?:szwedz|obiad|szlach|ksiez|z (?:selera|bial|ogork|burac|czerw|kapus|patis|cukin)|wielowarz)|(?:ogork|ogork|ogorek|kapust|papryk|burac|grzyb|pieczar|cebul|seler|patison|dyni|dynia|czosn|imbir|kielk|bambus|rzodk|kukuryd|warzyw)\w* (?:\w+ )?(?:konserw|marynow|kisz|kwasz|w zalew|w occ|malosol|kanapk|kozack|po kasz|po wies)|ogor\w* \w+ w (?:zalew|curry|chili)|kiszonk/, 'canned'],
  [3, 1, 'vegetables', /szczaw(?!iow)/, 'canned'],
  [3, 1, 'fruits', /(?:konserw|przetwor|przecier)\w* (?:\w+ )?owoc|przecier\w* (?:banan|jabl|trusk|malin|mang|grusz|sliw|wieloow)|(?:owoc|ananas|brzoskw|morel|gruszk|mandaryn|sliwk|wisni|czeres|jabl)\w* (?:\w+ )?(?:konserw|w pusz|w zalew|w soku|w occ|w lekk)|jabl\w+ praz|frutt/, 'canned'],
  [3, 3, 'fruits', /(?:owoc|ananas|brzoskw|morel|gruszk|mandaryn|sliwk|wisni|czeres|jabl)\w* (?:\w+ )?w syrop/, 'canned'],
  [3, 3, 'beverages', /mus\b (?:[\w%]+ ){0,2}(?:owoc|wieloowoc|jabl|truskaw|banan|mango|grusz|malin|jagod|brzoskw|w tub|w sasz)|musy\b/],
  [3, 3, 'soups_sauces', /koncentrat\w* barszcz|barszcz\w* (?:\w+ )?koncentrat|kostk\w+ (?:rosol|bulion|warzyw|do rosol)|rosol\w* (?:\w+ )?(?:w kostk|kostk)|past[ay] (?:(?:czerwon|zielon|zolt)\w* )?(?:curry|tom\b|miso|srirach|chil|sojow|z chil|z papry|laksa|tikka|butter|nasi|bulgog|kung|korma|masala|z tamar|suree|harissa|kimchi|satay|gochu|teriyak|chrzan|wasabi|papryk|ssam|haris|katon|panang|do (?:dan|potraw|zup|curry))|kostk\w+ mies|(?:krem|glazura) balsam|krem na bazie oct|krem chrzan|rosol\w* (?:\w+ ){0,5}(?:, )?\d+ (?:x ?\d+ ?g|kost|szt)|baz[ay] (?:pomidor|do (?:zup|sos|dan))/],
  [3, 3, 'spices', /(?:kotanyi|prymat|kamis|galeo|appetita) (?!musztard|ketchup|majonez|sos|ocet|bulion|chrzan|zurek|barszcz)(?:\w+ )?(?:suszon|pomid|czosn|cebul|papryk|warzyw|ziol|bazyl|mieta|imbir|chil|natka|koper|marynat|gorczyc)/],
  [3, 3, 'spices', /cukier (?:wanil|z wanil|cynam)|proszek do piecz|proszk\w* do piecz|soda (?:oczyszcz|spozyw|do piecz)|zelatyn|agar\b|zelfix|agartyn|jalow\w+ (?:owoc|suszon)|dzemix|pektyn|past\w+ wanil|ekstrakt\w* (?:natur|wanil)|smietan\w* fix|mieszank\w* do ogor|aromat\b|aromaty\b|olejek (?:do ciast|spoz|wanil|migdal|rum|cytr|pomar|arak)|platki (?:\w+ )?(?:chil|drozdz|papryk|papryczk)|chil\w* crushed|papryczk\w* chil\w* (?:, )?nitk|papryka (?:slodka m|ostra m|wedz|mielon|chil|w prosz|czerwona miel)|czosnek (?:granul|suszon|mielon|w prosz)|czosn\w* niedzw\w* (?:\w+ )?(?:susz|otart|lisc)|cebul\w* (?:suszon|granul|mielon|praz|smaz)|kwasek|kwas\w* cytryn|barwnik\w*|srodek zel|sol czosn|wloszczyzn\w* suszon|susz warzyw|warzyw\w* suszon/],
  [3, 3, 'spices', /(?:pieprz|kurkum|cynamon|oregan|tymian|majeran|kmin|kminek|imbir|papryk|kolendr|chil|chilli|gorczyc|gozdzik|kardamon|galk|czosnek|cebul|bazyli|natka|koper|lubczyk|rozmaryn|estragon|szalwi|mieta)\w* (?:\w+ )?(?:mielon|mlet|otart|rozdrob|w prosz|w ziarn|cal[yae]\b|granul)|ziola (?:do|prowans|wlosk|tosk)|gochugar/],
  [3, 3, 'sweets', /mas[ay] (?:kajm|krow|makow|marcep|cukr|orzech|karm|do wafl|plast|budyn|kokos|smietan)|kajmak|(?:miseczk|rozk|kubeczk)\w* wafl|platki roz|paluszk\w* (?:\w+ )?czekol|pocky|mikado|krem\w* (?:czekol|kakaow|do smar|do karp|karpat|do tort|do ciast|budyn|mleczn|kasztan|pistac|krowk|chalw|specul|ciastecz|z kakao|nugat|daktyl|cukier)|dekoracj|posypk|polew[ay]\b|lukier|lukr|cukier\b|cukry\b|slodzik|slodzid|ksylit|erytr|ste[wv]i|melas|fruktoz|glukoz|owoc\w* w czekol|orzech\w* (?:\w+ )*w czekol|bakali\w* w czekol|frut?zelin/],
  [2, 3, 'sweets', /krem\w* orzech/],
  [3, 1, 'sweets', /deser\w* (?:w prosz|instant|do przyg|i dodat)/],
  [4, 0, 'soups_sauces', /sos\w* (?:rybn|pad thai)/],
  [2, 1, 'sweets', /przekas(?:k\w*|ek) (?:\w+ )?(?:owoc|jabl|malin|trusk|mango|banan|grusz|jagod|sliw|wisn|daktyl|roll)|owocow\w* przekas|rolls[yo]/],
  [1, 2, 'pork', /szynk\w* (?:wieprz|surow|bez kosc|b k\b|kulka)|boczek (?:wieprz|surow|swiez|z kosc|bez kosc|ze skor|extra bez)|poledwic\w* wieprz|mies\w+ (?:\w+ )?wieprz/],
  [1, 2, 'beef', /poledwic\w* wolow|poledwica z wolow|mies\w+ (?:\w+ )?wolow|burger\w* (?:\w+ )?(?:wolow|z wolow|angus)/],
  [1, 2, 'poultry', /mies\w+ (?:\w+ )?(?:drob|z kurcz|z indyk)/],
  [1, 2, 'vegetables', /mieszank\w+ (?:wlosk|wegier|zimow|chinsk|\d ?sklad|europej|meksyk|warzyw)/],
  [3, 3, 'vegetables', /fasol\w* (?:\w+ )?(?:szpar|zolt|zielon)/],
  [3, 2, 'vegetables', /grosz\w+ (?:\w+ )?(?:zielon|konserw|cukr|mroz)|zielon\w+ grosz/],
  [2, 2, 'snacks', /kukurydz\w* (?:praz|smaz|piecz)|piwoszk/],

  // Drinks.
  [3, 3, 'alcohol', /napoj\w* (?:\w+ )?piwn|grzan\w+ (?:gal|wino|z wina)|miod\w* pitn/],
  [3, 3, 'beverages', /piwo (?:imbir|korzen)|root beer|ginger (?:beer|ale)|grzaniec|woda koko/],
  [3, 3, 'spices', /wanili\w* (?:\w+ )?bourbon|bourbon\w* wanil|krople (?:spoz|smak|do ciast)/],
  [3, 3, 'sweets', /czekol\w* (?:\w+ )?kredk|kredk\w* (?:\w+ )?czekol|barylk|likwor|pomadk\w* (?:mlecz|czekol|smiet)|amoretta/],
  [3, 3, 'vegetables', /bukiet (?:kwiatowy|warzyw|jarz)/, 'frozen'],
  [3, 3, 'beverages', /napoj|napoi\b|soki?\b|sokow\b|soku\b|soczek|soczk|nektar(?!yn|ow)|wod[ay]\b|lemoniad|oranzad|kombuch|kwas chleb|podpiw|kompot(?!ow)|smoothie|szot|shot|herbat(?!nik)|kapsulki|yerba|syrop[uy]?\b|izotonik|energetyk|bezalkoh/],
  [2, 3, 'beverages', /kaw[aey]\b|espresso|cappuc|capuc|latte\b|macchiat|americano|lungo|ristret|kakao\b|cykori\w* (?:rozp|palon|mielon|instant)|matcha|rooibos|mocktail|oolong|ice tea|iced (?:tea|coffee)|tea\b|earl grey|energy\b|energet|izoton|isoton|koktajl\b|drink|frappe|rumianek|melisa\b|cola\b|tonic\b|tonik\b|napar/],
  [1, 3, 'beverages', /coca\b|kubus\b|zywiec ?zdroj|cisowian|muszynian|kryniczank|naleczowian|rodowita|borjomi|perrier|hellena|oranz|frappuc|klitori|skrzyp|pepsi|fanta\b|sprite|mirinda|schweppes|7 ?up\b|red bull|oshee|4move|powerade|nescafe|lavazza|jacobs|tchibo|inka\b|lipton|mojito\b|loyd|tiger\b|crazy wolf|monster\b(?! munch)|black energy|burn\b|rockstar|nesquik|czystek|pokrzyw|hibiskus|tymbark|cappy|caprio|tarczyn|riviva|dr witt|frugo|barista|teekanne|basilur|dilmah|twinings|tetley|minutka|vitax|big active|nap (?:gaz|ener|owoc|niegaz)/],
  [3, 3, 'alcohol', /alkohol|win[ao]\b|wodk|whisk|likier|koniak|brandy|tequil|wermut|vermut|nalewk|cydr|cider|szampan(?!ow)|piw[ao]\b|radler|spirytus\b|sliwowic/],
  [1, 3, 'alcohol', /rum\b|gin\b|prosecco|martini|aperol|campari|lager\b|advocaat|soju\b|sake\b|win\b|vodka|bourbon|somersby|aperitiv/],

  // Milk and eggs.
  [3, 3, 'dairy_eggs', /mleko\b|biomleko|kefir(?!ow)|maslank|skyr|serek|serk[iua]\b|serkow\b|serki|twarog(?!ow)|twaroz|mascarp|jaja\b|jajk|jajo(?!wat)|jogobell|activia|almette|actimel|aktiplus|casei\b|danonk|danio\b|fantasia|nabial|homogen|serwatk|smietan\w* (?:(?:\w+ ){0,3}\d+ ?%|do kawy)|zabielacz/],
  [2, 3, 'dairy_eggs', /mleka\b|jogurt(?!ow)|jogurc|yoghurt|yogurt|smietan(?!k?ow)|maslo\b|masla\b|maselk|ghee|ser\b|sery\b|sera\b|serow\b|mozzarel|gouda|cheddar|camembert|brie\b|feta\b|parmez|parmig|gorgonz|ricott|emment|radamer|maa?sdam|tylzyc|raclette|rokpol|havarti|leerdam|zottarel|ayran|ementaler|edamsk|gruyer|hallou|oscyp|koryci|bryndz|bundz|burrat|manchego|pecorin|grana padano|shake\b/],
  [3, 1, 'dairy_eggs', /mleczk/],
  [2, 2, 'dairy_eggs', /deser(?!ow)|pudding|(?<!del )monte\b|panna cotta|creme brulee/],

  [1, 1, 'dairy_eggs', /alpro\b|jaj\b|piatnic|laciat|mlekovit|mlekpol|bakoma|zott\b|hochland|president|turek\b|sierpc/],

  // Sweets.
  [4, 3, 'sweets', /lody\b/, 'frozen'],
  [3, 3, 'sweets', /lodow\b|lod\b|sorbet|gelato|ice cream/, 'frozen'],
  [2, 3, 'sweets', /algida|cornetto|ben jerry|ben and jerry|haagen|grycan|big (?:milk|rozek)/, 'frozen'],
  [1, 3, 'sweets', /magnum/, 'frozen'],
  [3, 3, 'sweets', /pralin(?!ow)|bombonier|baton\b|batony|batonik|wafelk|wafelek|wafel\b|wafer|wafle|andrut|herbatnik|biszkopt(?!ow)|belvita|piernik|pierniczk|delicj|markiz|cukierk|cukierek|draze|zelk|zelek|zelik|lizak|gum[ay]\b|landryn|karmelk|krowk|michalk|chalw|sezamk|marcepan|nugat|pianki\b|marshmal|irysy|dzem|konfitur|marmolad|powidl|kisiel|budyn(?!iow)|galaretk|pastylk|dropsy|smiejzelk|petitk|cantuccin|marmalad|sponge cake|karma (?:bars|zadbaj)|ciastecz|ciastk|tabliczk|figurk|figurek|rachatl|kokosank|propolis|jelly bean|babciank|lokum|pismani|oblat/],
  [2, 3, 'sweets', /czekolad(?!ow|zie)|czekoladk|toffi|toffee|trufl|torcik|papier jadal|cannol|churros|profiterol|tartalet|fondant|sople\b|szyszk|miod\b|miody\b|miodu\b|miodow\b|cookie/],
  [1, 1, 'sweets', /krem\b|kremy\b/],
  [1, 3, 'sweets', /nutella|m ?m ?s\b|halls|mentos|chupa chups|tic tac|orbit|haribo|nimm2|skittles|snickers|mars\b|twix|bounty|milky way|kitkat|kit kat|princess|prince polo|grzesk(?!owiak)|knoppers|kinder|ferrero|rafael|raffael|merci|toffifee|lindt|lindor|milka|wedel|wawel|goplana|ritter|toblerone|oreo|jezyk|goralki|pryncy|krakuski|pieguski|lakotk|kardynalk|petit beur|leibniz|bahlsen|lambertz|kopernik\b|mieszko|solidarnosc|lubisi|werther|sniezka|jutrzenk|roshen|vobro|lion\b|frulove|fitking|nutlove|mikolaj/],
  [2, 3, 'sweets', /slodycz|slodkosc/],
  [0, 1, 'sweets', /do smarow/],
  // Snacks.
  [3, 3, 'snacks', /chips|czips|krakers|pop ?corn|prazynk|popkorn|mieszank\w* chrupek|frytki ziemniaczan\w* smaz|chrupk(?!ie)|nachos|nacho\b|talark|grissin|bake rolls|flips|crunchips|pringles|lay ?s\b|cheetos|doritos|chio\b|peppies|monster munch|dobry chrup/],
  [2, 3, 'snacks', /paluszk|paluchy\b|precel|precl|paleczk\w* (?:\w+ )?kukur|bruschet|krazki chleb/],
  [1, 1, 'snacks', /snack|snak|przekas/],
  // Bread and cakes.
  [3, 2, 'baked', /chleb(?!ow)|bulk[ai]\b|bulek|bulecz|bagiet|polbag|rogal|kajzer|grahamk|croissant|paczek|paczki\b|drozdzowk|pieczyw|tost\b|tosty|toast|tortill|pitt?[ay]\b|lawasz|naan|focac|ciabat|suchar|paszteci|obwarzan|chalk|grzank|bajg|bochen|bochn|faworki|jagodziank|brioch|brioszk|muffin|babeczk|strucl|panetton|stollen|magdalenk|made?leine|donut|burek|borek|cynamonk|podplomyk|pumpern|cebularz|chaczapur|piadin|wrapy\b|wraps\b/],
  [2, 2, 'baked', /ciasto\b|ciasta\b|ciast\b|ciacho|sernik(?!ow)|szarlotk|makowiec|babk[ai]\b|rolad|tort\b|torty|tart[ay]\b|brownie|keks|mazurek|ekler|ptys|tiramis|placek|gofr|pins[ay]\b|rozek|racuch|piekarni(?!k)|wypiek|sekacz|tacos?\b|rwaniec|buchta|miodownik|bajaderk|karpatka|kopiec kret/],
  // Dry goods.
  [3, 2, 'grains', /mak[ai]\b|platki|platkow\b|granol|owsiank|jaglank|otreb|bulka tart|bulki tart|panier\b|panierk|kleik|skrobi|peczak|jagly\b|corn flakes|cheerios|chocapic|cini minis|semolin/],
  [2, 3, 'grains', /musli|muesli|makaron|maccaron|casarecc|zacierk|spaghet|penne|pap+ardel|linguin|fettuc|bucatin|vermicel|fusilli|tagliat|farfall|rigaton|swiderk|lasagn|cannel|ryz\b|ryzu\b|ryze\b|kasz[aey]\b|kaszk|kuskus|couscous|bulgur|quino|komos|amarant|tapiok/],
  [0, 1, 'grains', /sypkie|sniadani/],
  [1, 1, 'grains', /sorgo|orkisz\b|jeczmien\b|zyto\b|pszenic[ay]\b|owies\b|gryka\b|proso\b|ekspandow|tempur|blonnik\b|crunchy\b/],
  [3, 2, 'fats_oils', /olej\b|oleje|oleju\b|oliw[aey]\b|frytur|olive oil/],
  [2, 2, 'fats_oils', /tluszcz/],
  [3, 2, 'fats_oils', /smalec|smalcu|smalcz/, 'dairy'],
  // What goes with a dish.
  [3, 3, 'soups_sauces', /sos\b|sosy|sosow|sosik|majonez|cwikl|dip\b|dipy|dressing|dresing|bulion|zakwas(?!own)|tabasco|srirach|hoisin|winegret|adzi?yk|adzik|adjik|ajvar|tzatzik|guacamol|ketchup(?!ow)|keczup(?!ow)|musztard|chrzan(?!ow)|pesto|glassa|sambal|gochuj|zasmazk/],
  [2, 3, 'soups_sauces', /salsa|teriyaki|harissa|marynat/],
  [1, 1, 'soups_sauces', /wasabi|tamaryn|miso\b/],
  [3, 3, 'spices', /przypraw|laska wanil|laski wanil|garam mas|jarzynka\b|vegeta\b|ocet(?!ix)|octy|octu|anyz\b/],
  [2, 3, 'spices', /pieprz\b|(?<!del )sol\b|soli\b|cynamon|kurkum|oregan|tymian|majeran|kminek|kmin\b|lisc\w* laur|ziele ang|curry|gozdzik|kardamon|galka musz|czarnuszk/],
  [1, 1, 'spices', /kucharek|kotanyi|prymat|kamis\b/],
  [3, 3, 'spices', /drozdze/, 'dairy'],
  [0, 1, 'spices', /do (?:ciast|wypiek|piecz|deser)\w*(?: (?:i|,) \w+)?/],
  // Dishes.
  [3, 3, 'meals', /frytk\w*\b(?! (?:\w+ )?z (?:piers|kurcz))/, 'frozen'],
  [3, 3, 'meals', /pierog|pierozk|kopytk|knedl|pyzy|nalesnik|golabk|bigos|flaki|flaczk|gulasz(?!ow)|zup[ay]\b|zup\b|krupnik|zalewajk|barszcz|zurek|zur\b|kapusniak|zapiekank|kanapk(?!ow)|sandwich|hot ?dog|hamburger|cheeseburger|falafel|sushi|salatk(?!ow)|surow(?:k|ek\b)|grochowk|nugget|kotlet|schabowy\b|klops|pulpet|risott|paella|danie\b|dania\b|dan gotow|frytk|hummus|humus|tofu|tempeh|krokiet|pizz|wrap\b|burrito|tortellin|raviol|pad thai|lunch|sajgon|spring roll|gyoza|dim sum|uszka|gnocchi|strips|pielmien|chinkal|khinkal|manty\b|fasolka po|zraz|leczo|ratatou|moussak|musak|tazin|seitan|kwasnic|(?:kostki|granulat\w*) soj|potrawk|tteokbok\w*(?! sauce)|gotow\w+ potraw|potraw\w* gotow|onigiri|posilek|posilk|strogon|stroganow|kaszott|kartacz/],
  [2, 3, 'meals', /chlodnik|baba ghan|obiad\b|nasi gor|bami gor|lazani|mini ?burg|pancake|burger(?!ow)|kebab|kebap|gyros|klusk|rosol(?!ow)|lazank/],
  [1, 1, 'meals', /sznyc|(?:grochow|pomidorow|ogorkow|jarzynow|fasolow|grzybow|pieczarkow|cebulow|szczawiow|kalafiorow|brokulow|dyniow)a\b/],
  [0, 3, 'meals', /obiad|garmaz/],
  [0, 1, 'meals', /wege|vege|wegan|wegetar|past[ay]\b|pasty\b/],
  // Meat made to be eaten as it is, then fish.
  [3, 2, 'sausages', /kielbas|parowk|parowecz|kabanos|salami|minisal|baleron|pasztet|mortadel|kaszank|salceson|metka|frankfurt|wedlin|wedzonk|kindziuk|pepperon|chorizo|prosciut|jamon|serrano|iberico|salchich|serdelk|suszona wolow|jerky|berlinki|fuet\b|miesiw|nduja|guancial|pancett|bresaol|spianat|salsicc|foie gras|rillet|balleron|przysmak (?:sniad|drwal|wojsk)/],
  [2, 2, 'sausages', /hajduk|krakowska\b|szynk|szynecz|speck\b|coppa\b|konserwa\b|swiezonk|bekon|boczek|boczk[iu]|poledwic(?!zk)/],
  [2, 2, 'fish', /losos|sledz|tunczyk|makrel|dorsz|pstrag|halibut|mintaj|morszcz|karp\b|karpia|szprot|sardyn|ancho[iv]|krewet|malz|kalmar|osmiorn|surimi|kawior|matwy\b|matwa\b|ikra\b|paprykarz|ryb[ay]\b|rybn|rybk|tilapi|pang[ai]\b|fladr|wegorz|sandacz|rolmops|omulk|omulek|mule\b|koreczk|mirun|plamiak|czarniak|szczupak|ustrz(?:yg|yk)|matjas|matias|bismarck|moskalik|krab\b|kraby|byczki|raki\b|rakow|kalamarn|limanda/],

  // What a thing is made of, or what it tastes of: true of the thing itself only when nothing else says what it is.
  [1, 2, 'meat', /mies[oa]\b|miesn|podrob|watrob|serca\b|ozor|kosci\b/],
  [1, 2, 'poultry', /kurcza|kurczet|perliczk|indyk|indycz|kaczk|kaczy|kaczek|ges\b|gesi|drob\b|drobi|skrzydel|udka|udko|udziec|podudz|korpus|piers|zoladk|przepiork/],
  [1, 2, 'beef', /wolow|antrykot|rostbef|ligawa|stek\b|steki|befszt|ciele|angus|tatar|szponder|rozbratel/],
  [1, 2, 'pork', /wieprz|schab|karkow|karczek|golonk|zeberk|zeberek|zebra\b|lopatk|poledwiczk|slonin|podgardl/],
  [1, 2, 'lamb_game', /jagnie|baran|dzik|jelen|sarni|kroli[kc]|dziczyz|kozleci/],
  [3, 2, 'legumes', /soczewic\w* (?:czerwon|zielon|brazow|czarn|zolt)/],
  [2, 2, 'legumes', /fasola\b|fasoli\b|groch\b|ciecierzyc|cieciork|soczewic/],
  [1, 2, 'legumes', /fasol|groch|ciecierz|soja\b|soi\b|bob\b(?! snail)|straczk/],
  [2, 2, 'nuts_seeds', /chia\b|orzechy|orzeszk|migdaly|pistacje|nerkowce/],
  [3, 0, 'nuts_seeds', /dyni\w* (?:luskan|pestk)|chrupiac\w+ salatk|pestk\w* (?:z )?(?:dyni|slonecz)|peanut butter (?:\w+ )?(?:smoo|crun|creamy|\d)/],
  [1, 2, 'nuts_seeds', /nerkowc|slonecznik|pestki|siemi|sezam|mak\b|ziarna|ziarno|ziaren|wiork|fistasz|nasion/],
  [1, 0, 'nuts_seeds', /bakali/],
  [1, 1, 'nuts_seeds', /orzech|orzesz|migdal|pistacj|nerkow|pestk(?!ow)|kasztan|ostropest|len\b/],
  [3, 2, 'vegetables', /kielki|burak\w* (?:\w+ )?tart[aey]\b|(?:burak|burac|kukuryd)\w* (?:\w+ )?gotowan/],
  [1, 2, 'vegetables', /warzyw[ao]?\b|grzyby|kielkow|wloszcz/],
  [1, 1, 'vegetables', /pomid|ogorek|ogork|papryk|papryczk|cebul|szalotk|czosn|marchew|pietruszk|seler|por\b|pory\b|burak|buracz|ziemnia[kc]|kapust|kalafior|brokul|bruksel|szpinak|cukini|baklaz|dyni|dynia|kukuryd|rzep[ay]\b|rzodk|kalarep|pieczark|boczniak|grzyb|kurk[ai]\b|borowik|podgrzyb|szparag|batat|warzyw|jalapen|karczoch|imbir|rabarbar|jarzyn|bambus|cykori|tykw|kanpyo|patison|maslaki|rydze|gaski\b|oliwek|ogorecz|mieszank\w+ (?:po|krolew)/],
  [3, 1, 'vegetables', /jarmuz|rukol|roszponk|salat[aey]\b|mi(?:ks|x) salat/],
  [2, 1, 'vegetables', /groszek|groszk/],
  [1, 1, 'vegetables', /przecier\b/, 'canned'],
  [1, 1, 'vegetables', /nori\b|alg[ia]?\b|wodorost|wakame|kombu\b/, 'dry'],
  [1, 1, 'vegetables', /antipast/, 'canned'],
  [1, 1, 'spices', /wanilia\b|chill?i\b|gorczyc/],
  [2, 1, 'spices', /bazylia\b|natka|koperek\b|szczypior(?!k?ow)|kolendra|rozmaryn\b|szalwia(?! hiszp)|lubczyk\b|estragon\b/, 'produce'],
  [1, 1, 'spices', /bazyli|mieta|koperk|koper\b|kolendr|rozmaryn|ziola|ziol\b/, 'produce'],
  [1, 2, 'fruits', /owoce\b|owocow\b/],
  [1, 1, 'fruits', /jabl|banan|grusz[ke]|truskaw|malin|borow|jagod|wisni|czeres|sliwk|brzoskw|nektaryn|morel|winogron|cytryn|limon|pomaran|mandaryn|grejpf|grapef|kiwi|mango|ananas|arbuz|melon|granat\b|figi\b|figa\b|daktyl|rodzynk|zurawin|porzecz|agrest|awokado|pitah|pitaj|kokos\b|papaj|maraku|liczi|pomelo|owoc|aroni|rokitn|kaki\b|miechunk|jezyn|poziomk|lichi|kumkw|karambol|physal|jackfruit|rambutan|pigw|kompotow/],
  [0, 2, null, /superfood|bakali|mrozonk|konserwy|przetwory/],

  // Things that are no food.
  [3, 4, 'no food', /szampon|odzywk|mydl|mydel|dezodor|antyperspir|perfum|peeling|serum\b|szczotk[aiy]\b|szczotecz|podpask|tampon|wkladk|pieluch|pieluszk|chustecz|recznik|serwet|scier|zmywak|gabk|worki|rekawic|odplam|odswiezacz|swiec[ae]\b|swieczk|znicz|zapalk|zapalnicz|bateri|zarowk|garnek|patelnia|talerz|sztucc|zabawk|klocki|lego\b|puzzle|kredk|zeszyt|dlugopis|papieros|tyton|zwirek|kreatyn|bcaa|wp[ci]\b|proteina z serwat|bial\w+ serwatk|tabletki\b|kosmety|higien|chemia|tulipan|storczyk|poinsecj|chryzant|balsam(?!ic| z oct)|mask[ai]\b|maseczk|lakier|szmink|zmywacz|waciki|patyczki (?:hig|kosm|do usz)|prezerwat|nawoz|trocin|zwacz|kolagen\b|zel\w* energet|zel (?:o )?smak|elektrolit\w* (?:\w+ )?(?:w |tabl|sasz|prosz|musuj|\d+ ?(?:tabl|sasz|szt))/],
  // By law a supplement, on the shelf a bottle of syrup.
  [2, 0, 'beverages', /suplement(?=\w* diety (?:\w+ ){1,6}\d{3} ml)/],
  [2, 2, 'no food', /suplement|whey/],
  [1, 4, 'no food', /zwierz|doniczk|kwiaty/],
  [1, 3, 'no food', /elektrolit|karm[aey]\b|folia|shaker\b|witamin[ay]\b/]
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

const plain = (text: string): string => normaliseText(text)
  .replace(/[(:;+]/g, ' , ')
  .replace(/[^a-z0-9%,.]+/g, ' ')
  .replace(/,(?!\d)|(?<!\d),/g, ' , ')
  .replace(/\.(?!\d)/g, ' ')
  .replace(/ {2,}/g, ' ')
  .trim()

/** Where a phrase of a name ends and the next begins. "O la la" and "Pan do Mar" are makers. */
const CUT = /(?:^| )(,|z|ze|w|we|o(?! la la )|na|do(?! mar )|bez|od|dla|i|oraz|smak|smaku|a la) /g
const AND = new Set([',', 'i', 'oraz'])
/** What stands behind these is what the thing is for, or what is not in it. */
const FOR = new Set(['do', 'bez', 'od', 'dla'])
/** With a toy, with whisky, with vitamin C: what is in a thing or comes with it does not make it one of these. */
const WITH = new Set(['z', 'ze', 'o', 'smak', 'smaku', 'bez'])

const isFood = (kind: Kind): boolean => kind !== 'no food' && kind !== 'alcohol'
/** "Witamina" is also one who boils beetroots: such a word counts when nothing else is said. */
const isSure = ([inName, , kind]: Row): boolean => inName > 1 || isFood(kind)

const strongest = (rows: readonly Row[], by: 0 | 1): Row | null => rows.reduce<Row | null>((best, row) => (best === null || row[by] > best[by] ? row : best), null)

/** The head of a name is its first phrase that says something. It is late when that is only what the thing is with or on. */
interface Name { head: Row[], all: Row[], isLate: boolean }

/** "Pan Kowalski i Synowie, sos pomidorowy z bazylią" is a sauce. */
function readName(words: string): Name {
  const said = wordsIn(words, IN_NAMES)
  let head: Row[] = []
  let isLate = false
  const all: Row[] = []
  let from = 0
  let opened = ''
  for (const cut of [...words.matchAll(CUT), null]) {
    const to = cut === null ? words.length : cut.index
    const phrase = said.filter(({ row, at }) => at >= from && at < to && (isFood(row[2]) || !WITH.has(opened))).map(({ row }) => row)
    if (head.length === 0 && !FOR.has(opened)) {
      head = phrase.some(isSure) ? phrase.filter(isSure) : phrase
      isLate = opened !== '' && !AND.has(opened)
    }
    all.push(...phrase)
    from = to
    opened = cut?.[1] ?? ''
  }
  return { head, all, isLate }
}

/** "Owocowe", "drobiowe": which of the wider shelf, not what it is. */
const ADJECTIVE = /^[a-z]+(?:ow[aey]|owych|[^i]n[ye]|[^i]nych)(?: |$)/
/** "Z wieprzowiną", "bez cukru", "puszka" say nothing of what the thing is. */
const SILENT = /^(?:w|we|z|ze|o|na|bez(?! gluten)) (?!piekarn)|^(?:puszk|sloik|butelk|karton|saszet)\w*$/
/** Nor does what the things of a shelf are for: "dodatki do zup i sosów". */
const FOR_WHAT = /(?:^| )do (?:zup|sos|mies|drob|ryb|salat|kaw|dan|grill|sushi)\w*(?: (?:i|,) \w+)*/g

/** "Desery, napoje i serki" under "Nabiał": first what the wider shelf says too. */
function sorted(said: Row[], wider: readonly string[]): Row[] {
  const kinds = new Set(readShelves(wider).map((row) => row[2]))
  const same = said.filter((row) => row[2] !== null && kinds.has(row[2]))
  return [...same, ...said.filter((row) => !same.includes(row))]
}

/** What the narrowest shelf that says something says; one that can have anything on it is read with the wider one. */
function readShelves(path: readonly string[]): Row[] {
  let shelf = ''
  let said: Row[] = []
  for (let i = path.length - 1; i >= 0; i--) {
    if (SILENT.test(path[i]!)) continue
    shelf = `${path[i]!.replace(FOR_WHAT, ' ')} ${shelf}`.trim()
    const rows = wordsIn(shelf, ON_SHELVES).filter(({ row, at }) => row[0] !== 1 || !ADJECTIVE.test(shelf.slice(at))).map(({ row }) => row)
    const best = strongest(rows, 1)
    if (best === null) continue
    said = rows.filter((row) => row[1] >= Math.min(2, best[1]))
    if (said.some((row) => row[2] !== null)) return new Set(said.map((row) => row[2])).size > 1 ? sorted(said, path.slice(0, i)) : said
  }
  return said
}

const MEATS: ReadonlySet<Kind> = new Set<Kind>(['meat', 'poultry', 'beef', 'pork', 'lamb_game'])
const isSame = (one: Row, other: Row): boolean => one[2] === other[2] || ((one[2] === 'meat' || other[2] === 'meat') && MEATS.has(one[2]) && MEATS.has(other[2]))

/** What the thing is, of what its name and its shelf say. */
function settle({ head, all, isLate }: Name, shelf: readonly Row[]): Row | null {
  const noun = strongest(head, 0)
  const named = shelf.filter((row) => row[2] !== null)
  const first = named[0]
  if (first === undefined || noun?.[0] === 4) return noun ?? all[0] ?? null
  const isThere = (row: Row): boolean => named.some((one) => isSame(one, row))
  const confirmed = head.find((row) => row[0] >= 2 && isThere(row))
  if (confirmed) return confirmed
  const best = strongest(named.filter((row) => row[2] === first[2]), 1)!
  // A shelf of several things says less than one of a single thing, and one that can have anything on it says the least.
  const hasOthers = named.length < shelf.length
  const says = hasOthers ? 1 : new Set(named.map((row) => row[2])).size > 1 ? Math.min(2, best[1]) : best[1]
  if (noun && noun[0] - (isLate ? 1 : 0) >= says) return noun
  const row = all.find(isThere) ?? (says === 1 ? all[0] : null) ?? best
  return hasOthers && !isFood(row[2]) ? null : row
}

/** Said anywhere in a name, it is no food, whatever else it says. A supplement is one by its tablets: by law many a syrup and tea is called that too. */
const NEVER_FOOD = /(?:^| )(?:dla (?:\w+ )?(?:psa|psow|kota|kotow|kociat|szczeniat|gryzoni|krolikow|ptakow|chomik\w*|papug\w*|rybek)|suplement\w* (?:\S+ )*(?:tabl|kaps|ampul|kropl|zelk)\w*|(?:tabl|kaps|ampul|kropl|zelk)\w* (?:\S+ )*suplement\w*|wyrob medyczny|lego|pod (?:prysznic|oczy)|po (?:goleniu|opalaniu)|do (?:\w+ )?(?:kapieli|ciala|twarzy|rak|wlosow|zebow|paznokci|stop|prania|plukania|mycia|czyszczenia|zmyw\w*|lazien\w*|wc|toalet\w*|golenia|opalania|brody|ust|protez|higieny|szorowania|tkanin|odplam\w*|samochodu|masazu|skory|cery|usuwania|udrazniania|demakijazu|pielegnacji)|spf ?\d*|filtry do \w+|na (?:mole|komary|myszy|mrowki|muszki|kleszcze))(?: |$)|(?:^| )alk\w* (?:do )?(?:[1-9]\d*|0[.,][6-9])(?:[.,]\d+)? ?(?:%|obj|vol)|(?:^| )(?:[1-9]\d*(?:[.,]\d+)?|0[.,][6-9]\d*) ?% ?(?:obj|vol|alk)/

const WITHOUT_ALCOHOL = /bez ?alk|bezproc|(?<!\d[.,]?)0(?:[.,][05])? ?%|(?:^| )(?:free|zero|cero|virgin|0 ?proc)(?: |$)/
const WITH_SPIRITS = /pralin|(?:czekolad|trufl|butelecz|cukier|bombon)\w* (?:\w+ )*(?:whisk|likier|koniak|brandy|wodk|rum|szampan)/
const SHELF_OF_SWEETS = /slodycz|czekolad|cukier|bombon/

/** Those who make nothing else, and the words for it. */
const MADE_FOR_CHILDREN = /(?:^| )(?:niemowl|gerber|hipp(?:is)?\b|bobovita|bebiko|bebilon|enfamil|nan (?:optipro|pro|expert)|humana|holle|babydream|bobo ?frut|kubus baby|kaszk\w* mleczn|(?:mleko|formula) (?:modyf|nastep|poczatk))/
/** By the age it is for. */
const AGE = /(?:^| )(?:(?:po|od|powyzej) (?:ukonczeni\w+ )?\d{1,2}(?: \d{1,2})? ?(?:m|mc|m c\w|mies(?:i\w*)?)|\d{1,2} ?(?:mc|m c\w|mies(?:i\w*)?)|(?:po|od|powyzej) (?:1|2|1[.,]5) ?(?:r|roku|rok))(?: |$)/
/** A cheese and a ham have an age too: their own. */
const RIPENED = /(?:^| )(?:\w*dojrz\w*|ser|parmig\w*|grana|bursztyn|dziugas|jamon)(?: |$)|^(?:\w+ ){0,2}szynka /
const SHELF_FOR_CHILDREN = /niemowl|obiadki|modyfikowan|(?:od|po) \d{1,2}(?: \d{1,2})? ?mies/
/** Such a shelf has juices and biscuits for older ones on it too. */
const WIDE_FOR_CHILDREN = /(?:^| )(?:dziec|dziec\w+|niemowl\w*|maluch\w*)(?: |$)/
const MEAL_FOR_CHILDREN = /(?:^| )(?:kaszk|kleik|obiad|deserek|zupk|danie)/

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

const COOKED = /(?:^| )(?:wedzon|z (?:\w+ )?wedzarn|pieczon|(?<!wolno )gotowan|parzon|dojrzew|suszon|podsusz|maslan|sopock|konserw)/
/** A breast that weighs so little is cut for bread. */
const SLICED = /(?:^| )(?:piers|schab|filet|karkow)\w* (?:\S+ )*(?:[5-9]\d|1[0-6]\d) ?g(?: |$)/
/** Sold by weight, with the price of 100 grams in the name. */
const RAW = /(?:^| )(?:swiez|surow|peklowan)/
const JELLIED = /(?:^| )w (?:\w+ )?galare/
/** A ham among raw meat is a raw one, unless it says what was done to it. */
const HAMS = /(?:^| )(?:szynk|boczek|boczk|poledwic)/
const READY = /wedz(?:on|arn)|sopock|lososi|maslan|pieczon|gotowan|parzon|dojrzew|suszon|plast|konserw|wedlin|krakow|tost|kanapk|(?:^| )(?:[5-9]\d|1\d\d|2[0-4]\d) ?g(?: |$)/
/** A dinner with what goes with it, and meat dressed in something. */
const WITH_A_SIDE = /(?:^| )(?:z (?:\w+ )?(?:ryzem|makaronem|kasza|kaszotto|ziemniak\w+|puree|frytkami|klusk\w+|kluseczk\w+|kopytkami|gnocchi|kuskusem|bulgurem|penne|tagliatelle|spaghetti)|na (?:\w+ )?(?:makaronie|ryzu|kaszy|puree))(?: |$)/
const DRESSED = /(?:^| )(?:w (?:\w+ )?sosie|panier|w (?:\w+ )?panierc|nadziew|faszer|cordon)/

/** A ham of peas is a dinner without meat, as tofu is. */
const WITHOUT_MEAT = /(?:^| )(?:well well|lunter|vemondo|bezmies|bezryb|wegan|wegetar|wege\b|vege\b|(?<!olej\w* |tluszcz\w* )roslinn|sojow|seitan|zamiast)/
/** A shelf "Bez glutenu, wegańskie" has all kinds of things on it. */
const SHELF_OF_DIETS = /zdrow|diet|spec|gluten/

/** Cubes of it stand among the spices. */
const BOUILLON = /(?:^| )rosol(?: |$)/

const IN_CHOCOLATE = /(?:^| )(?:(?:w|z) (?:\w+ ){0,2}(?:czekol|polew)|obl\w+ czekol|czekoladow\w+ polew|w (?:\w+ )?karmel)/
const WAFERS = /(?:^| )(?:wafl|krazk)/
/** Those who sell cakes as a powder to bake at home, and the words for it. */
const TO_BAKE = /(?:^| )(?:delecta|oetker|gellwe|celiko|emix|zdrowo namieszane|\w+ w proszku|mieszank\w+|do (?:\w+ )?(?:wypieku|pieczenia|przygotowania))(?: |$)/
const FOR_BAKING = /(?:^| )do (?:\w+ )?wypieku/
const CAKES = /(?:^| )(?:muffin|babeczk|pacz(?:ek|ki)|donut|piernicz)/
const PIZZA_BASES = /(?:^| )(?:pins|spod)/
const SHELF_TO_BAKE = /(?:^| )(?:do (?:\w+ )?(?:wypiek|piecz|ciast)|ciast\w* w prosz|miks|mieszank|sypk)/
/** Pasta with its sauce, sold frozen. */
const FOR_THE_PAN = /(?:^| )na patelni/

/** The shelf of iced tea and one that has the milk on it too are not frozen. */
const FROZEN_SHELF = /^(?!.*(?:kaw|herbat|napoj|nabial|mrozonki i dania)).*mrozon/
const FROZEN = /(?:^| )(?:gleboko )?mrozon|(?:^| )(?:hortex|proste historie|frosta|iglotex)(?: |$)/
/** What is on a menu is made while one waits, and lies in no aisle: whoever has tea on a list does not mean a cup of it. */
const MENU = /(?:^| )menu(?: |$)/
const INSTANT_SHELF = /blyskaw|(?<!gotowe i )instant|w prosz|do kubka/
const TINNED = /konserw(?!ant)|przetwor|puszk|puszc|sloik|w zalew|marynow|marynat|koncentr|passat|przecier|w (?:\w+ )?syrop/
const TIN = /(?:^| )(?:konserwa|puszk\w*|puszc\w*|sloik\w*)(?: |$)/
const SHELF_OF_TINS = /konserw|puszk/
/** "Przetwory, konserwy, oleje" has soups in jars and in bags. */
const SHELF_OF_TINNED_DISHES = /^konserw|puszk/
/** "Przetwory rybne" are herrings in a tub: fish is tinned only where a tin is meant. */
const TINNED_FISH = /konserw(?!ant)|puszk|puszc|(?:tunczyk|szprot|sardyn|makrel)\w* (?:\w+ )*(?:w (?:\w+ )?(?:olej|oliw|sos|wod|pomidor|zalew))/
const DRIED = /suszon|liofil|kandyz/
const DRY_SHELF = /bakali|suszon|orzech|sypk|przekask/
/** Peas among the groceries are tinned, and a banana is dried: what is fresh stands under "Owoce i warzywa". */
const GROCERIES = /^(?:art\w* |produkty )?spozywcze(?: |$)/
const FRESH_SHELF = /warzyw|owoc|swiez|straczk/
/** Herbs in a jar stand with the spices, those in a pot with the vegetables. */
const GROUND = /suszon|mielon|otart|granul|liofil|przypraw|prymat|kamis|kotanyi/

const CHILDREN: Place = { category: null, aisle: 'other', forChildren: true }

interface Thing { words: string, shelves: readonly string[], shelf: readonly Row[] }

const isOn = ({ shelves }: Thing, words: RegExp): boolean => shelves.some((shelf) => words.test(shelf))

export function placeOn(path: readonly string[], name: string): Place | null {
  const words = plain(name)
  if (NEVER_FOOD.test(words)) return null
  const shelves = path.map(plain)
  const shelf = readShelves(shelves)
  const thing: Thing = { words, shelves, shelf }
  const row = settle(readName(words), shelf)
  if (row?.[2] === 'no food') return null
  if (isForChildren(thing, row)) return CHILDREN
  if (row === null) return { category: null, aisle: isOn(thing, FROZEN_SHELF) ? 'frozen' : 'other' }
  if (row[2] === 'alcohol') {
    if (WITH_SPIRITS.test(words) || isOn(thing, SHELF_OF_SWEETS)) return { category: 'sweets', aisle: 'sweets' }
    return WITHOUT_ALCOHOL.test(words) || isOn(thing, WITHOUT_ALCOHOL) ? { category: 'beverages', aisle: 'drinks' } : null
  }
  const category = madeOf(row, thing)
  return { category, aisle: category === null ? 'meat' : whereOf(row, category, thing) }
}

function isForChildren(thing: Thing, row: Row | null): boolean {
  const { words } = thing
  if (MADE_FOR_CHILDREN.test(words) || isOn(thing, SHELF_FOR_CHILDREN)) return true
  if (AGE.test(words) && !RIPENED.test(words)) return true
  return isOn(thing, WIDE_FOR_CHILDREN) && (row === null || MEAL_FOR_CHILDREN.test(words))
}

/** The same word stands for a thing as it is and for what was made of it: for pasta and a dinner of it, for nuts and nuts in chocolate. */
function madeOf(row: Row, thing: Thing): FoodCategory | null {
  const [says, , kind] = row
  const { words, shelves } = thing
  const isMeat = MEATS.has(kind)
  if ((isMeat || kind === 'sausages' || kind === 'fish') && (WITHOUT_MEAT.test(words) || shelves.some((shelf) => WITHOUT_MEAT.test(shelf) && !SHELF_OF_DIETS.test(shelf)))) return 'meals'
  if (isMeat) return ofMeat(kind, thing)
  const category = kind as FoodCategory
  switch (category) {
    case 'sausages':
      return says === 2 && HAMS.test(words) && !READY.test(words) && isAmongRawMeat(thing) ? animalIn(words) ?? 'pork' : category
    case 'spices':
      return BOUILLON.test(words) ? 'soups_sauces' : category
    case 'fish': case 'soups_sauces': case 'vegetables': case 'legumes':
      return WITH_A_SIDE.test(words) ? 'meals' : category
    case 'nuts_seeds': case 'fruits': case 'snacks':
      return IN_CHOCOLATE.test(words) ? 'sweets' : category
    case 'baked':
      if (WAFERS.test(words) && IN_CHOCOLATE.test(words)) return 'sweets'
      return FOR_BAKING.test(words) || (isBakedAtHome(thing) && (says === 2 || CAKES.test(words)) && !PIZZA_BASES.test(words)) ? 'grains' : category
    case 'meals': case 'sweets':
      return FOR_BAKING.test(words) ? 'grains' : category
    case 'grains':
      return isOn(thing, FROZEN_SHELF) || FOR_THE_PAN.test(words) ? 'meals' : category
    default:
      return category
  }
}

const isAmongRawMeat = ({ shelf }: Thing): boolean => shelf.length > 0 && shelf.every(([, , kind]) => kind === 'meat' || kind === 'pork' || kind === 'beef')
const isBakedAtHome = (thing: Thing): boolean => TO_BAKE.test(thing.words) || isOn(thing, SHELF_TO_BAKE)

/** A raw fillet, a sausage or a dinner. */
function ofMeat(kind: Kind, thing: Thing): FoodCategory | null {
  const { words, shelves, shelf } = thing
  if (JELLIED.test(words) || WITH_A_SIDE.test(words) || (DRESSED.test(words) && !shelf.some((row) => MEATS.has(row[2])))) return 'meals'
  if (COOKED.test(words) || (kind !== 'beef' && SLICED.test(words) && !RAW.test(words)) || isOn(thing, TINNED)) return 'sausages'
  const animal = animalIn(words)
  if (animal !== null || kind !== 'meat') return animal ?? kind as FoodCategory
  // "Mięso, drób, wędliny" has no animal to say of what the thing is.
  return new Set(shelf.map((row) => row[2])).size > 1 ? null : animalIn(shelves.join(' '))
}

function whereOf(row: Row, category: FoodCategory, thing: Thing): Aisle {
  const { words } = thing
  if (isOn(thing, MENU)) return 'other'
  if (isOn(thing, FROZEN_SHELF) || (FROZEN.test(words) && category !== 'beverages')) return 'frozen'
  if (category === 'meals' && isOn(thing, INSTANT_SHELF)) return 'dry'
  // The aisle is that of the word, unless the thing was made into something else.
  const aisle = category === row[2] ? row[4] : undefined
  if (aisle !== undefined && !(aisle === 'produce' && (GROUND.test(words) || isOn(thing, GROUND)))) return aisle
  switch (category) {
    case 'sausages':
      return TIN.test(words) || isOn(thing, TINNED) ? 'canned' : 'meat'
    case 'fish':
      return TINNED_FISH.test(words) || isOn(thing, SHELF_OF_TINS) ? 'canned' : 'fish'
    case 'meals':
      return isOn(thing, SHELF_OF_TINNED_DISHES) ? 'canned' : aisleOf({ name: '', category })
    case 'fruits': case 'vegetables': case 'legumes':
      if (category !== 'legumes' && (DRIED.test(words) || isOn(thing, DRY_SHELF))) return 'dry'
      if (TINNED.test(words) || isOn(thing, TINNED)) return 'canned'
      if (category !== 'legumes' && GROCERIES.test(thing.shelves[0] ?? '') && !isOn(thing, FRESH_SHELF)) return category === 'fruits' ? 'dry' : 'canned'
      return aisleOf({ name: '', category })
    default:
      return aisleOf({ name: '', category })
  }
}
