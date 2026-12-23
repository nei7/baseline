/**
 * How an exercise is done, in words only: the guides written after the first ones, for exercises
 * that have no drawing of exactly this movement. The rules are those of exercise-guides.ts, which
 * serves them: a few steps in our own words that say what to do, not what it gives.
 *
 * Keys of the open list look like `Alternate_Hammer_Curl`; keys of our own exercises
 * (apps/api/data/exercise-own.json) are lowercase words joined by "-". An exercise that gets a
 * drawing moves to exercise-guides.ts.
 */
export const GUIDES_IN_WORDS: Record<string, string[]> = {
  // ---- chest and triceps ---------------------------------------------------------------------------
  'Smith_Machine_Incline_Bench_Press': [
    'Ustaw oparcie ławki pod kątem około 30–45° i wsuń ją pod suwnicę tak, by sztanga schodziła na górną część klatki.',
    'Połóż się, ściągnij łopatki i chwyć sztangę trochę szerzej niż barki. Obróć ją, by zwolnić haki.',
    'Opuść sztangę powoli do górnej części klatki i wypchnij ją w górę, aż ręce się wyprostują.',
    'Na koniec obróć sztangę i zaczep haki z powrotem.'
  ],
  'Smith_Machine_Decline_Press': [
    'Wsuń ławkę skośną pod suwnicę tak, by sztanga schodziła na dolną część klatki. Zablokuj nogi pod wałkami i połóż się głową w dół.',
    'Chwyć sztangę trochę szerzej niż barki, ściągnij łopatki i obróć ją, by zwolnić haki.',
    'Opuść sztangę powoli do dolnej części klatki, a potem wypchnij ją w górę.',
    'Po serii zaczep haki, zanim puścisz sztangę.'
  ],
  'Dumbbell_Bench_Press_with_Neutral_Grip': [
    'Połóż się na ławce z hantlami nad klatką, dłońmi skierowanymi do siebie. Ściągnij łopatki, stopy oprzyj o podłogę.',
    'Opuść hantle powoli po bokach klatki. Łokcie prowadź blisko tułowia, a dłonie przez cały ruch zostają zwrócone do siebie.',
    'Wypchnij hantle nad barki, aż ręce się wyprostują.'
  ],
  'Hammer_Grip_Incline_DB_Bench_Press': [
    'Ustaw oparcie pod kątem około 30–45°. Połóż się i przenieś hantle nad barki, dłońmi skierowanymi do siebie.',
    'Opuść hantle powoli po bokach górnej części klatki. Łokcie prowadź bliżej tułowia niż w zwykłym wyciskaniu.',
    'Wypchnij hantle w górę, nie obracając dłoni. Plecy i pośladki zostają na ławce.'
  ],
  'One_Arm_Dumbbell_Bench_Press': [
    'Połóż się na ławce z jedną hantlą przy klatce. Stopy rozstaw szeroko, oprzyj mocno o podłogę i napnij brzuch.',
    'Wypchnij hantlę nad bark, aż ręka się wyprostuje. Wolną rękę połóż na brzuchu albo wyciągnij w bok.',
    'Opuść hantlę powoli do boku klatki. Tułów nie przechyla się w stronę ciężaru.',
    'Po serii zmień rękę.'
  ],
  'Dumbbell_Floor_Press': [
    'Usiądź na podłodze z hantlami na udach, a potem połóż się i przenieś je nad klatkę. Kolana ugnij, stopy oprzyj o podłogę.',
    'Opuść hantle powoli, aż ramiona dotkną podłogi. Łokcie prowadź skośnie, pod kątem około 45° do tułowia.',
    'Zatrzymaj się na moment, nie odbijając łokci od podłogi.',
    'Wypchnij hantle nad barki, aż ręce się wyprostują.'
  ],
  'Floor_Press': [
    'Ustaw haki stojaka nisko, tak by sięgnąć sztangi z podłogi. Połóż się z oczami pod sztangą, ugnij kolana i ściągnij łopatki.',
    'Chwyć sztangę trochę szerzej niż barki, zdejmij ją z haków i utrzymaj nad klatką na wyprostowanych rękach.',
    'Opuść ją powoli, aż ramiona oprą się o podłogę. Zatrzymaj się na moment, bez odbijania.',
    'Wypchnij sztangę w górę, aż ręce się wyprostują. Przy dużym ciężarze poproś kogoś o asekurację.'
  ],
  'One-Arm_Kettlebell_Floor_Press': [
    'Połóż się na boku przy kettlebell, chwyć go oburącz za uchwyt i przetocz się z nim na plecy. Kula opiera się o zewnętrzną stronę przedramienia.',
    'Ugnij kolana i oprzyj stopy o podłogę. Ramię z ciężarem leży na podłodze, skośnie do tułowia, a nadgarstek jest prosty.',
    'Wypchnij kettlebell nad bark, aż ręka się wyprostuje.',
    'Opuść go powoli, aż ramię dotknie podłogi. Po serii zmień rękę.'
  ],
  'Barbell_Guillotine_Bench_Press': [
    'Ustaw zabezpieczenia stojaka albo poproś kogoś o asekurację: sztanga schodzi tu nad szyję. Weź wyraźnie mniejszy ciężar niż w zwykłym wyciskaniu.',
    'Połóż się na ławce, chwyć sztangę szerzej niż barki i ściągnij łopatki. Utrzymaj ją na wyprostowanych rękach nad obojczykami.',
    'Opuść sztangę powoli w stronę obojczyków, z łokciami szeroko na boki. Zatrzymaj się tuż nad nimi albo wcześniej, gdy poczujesz mocne rozciąganie w klatce.',
    'Wypchnij sztangę tą samą drogą w górę. Jeśli czujesz dyskomfort w barkach, wróć do zwykłego wyciskania.'
  ],
  'Reverse_Triceps_Bench_Press': [
    'Połóż się na ławce i chwyć sztangę podchwytem, na szerokość barków albo trochę szerzej. Kciuki obejmują gryf. Ściągnij łopatki.',
    'Poproś kogoś o pomoc przy zdjęciu sztangi: w podchwycie trudno ją samodzielnie wyjąć ze stojaka i odłożyć.',
    'Opuść sztangę powoli do dolnej części klatki. Łokcie prowadź blisko tułowia.',
    'Wypchnij ją w górę i lekko w stronę głowy, aż ręce się wyprostują. Nadgarstki trzymaj prosto.'
  ],
  'Leverage_Chest_Press': [
    'Załóż talerze i ustaw siedzisko tak, by uchwyty były na wysokości środka klatki. Oprzyj plecy i ściągnij łopatki.',
    'Wypchnij uchwyty przed siebie, aż ręce prawie się wyprostują. Barki zostają na oparciu.',
    'Wróć powoli, aż poczujesz rozciąganie w klatce, nie odkładając ciężaru do końca.',
    'Jeśli ramiona maszyny poruszają się osobno, pilnuj, by obie ręce szły równo.'
  ],
  'Leverage_Incline_Chest_Press': [
    'Usiądź na maszynie do wyciskania skośnego i ustaw siedzisko tak, by uchwyty były na wysokości górnej części klatki. Oprzyj plecy i ściągnij łopatki.',
    'Wypchnij uchwyty skośnie w górę, aż ręce prawie się wyprostują.',
    'Wróć powoli, nie odkładając ciężaru do końca. Barki nie unoszą się do uszu, a plecy zostają na oparciu.'
  ],
  'Leverage_Decline_Chest_Press': [
    'Ustaw siedzisko tak, by uchwyty były na wysokości dolnej części klatki. Oprzyj plecy i ściągnij łopatki.',
    'Wypchnij uchwyty przed siebie i skośnie w dół, aż ręce prawie się wyprostują. Łokcie prowadź poniżej barków.',
    'Wróć powoli, aż poczujesz rozciąganie w klatce, nie odkładając ciężaru do końca.'
  ],
  'Cable_Chest_Press': [
    'Ustaw ławkę z oparciem pośrodku bramy, a bloczki na wysokości klatki, trochę za oparciem. Usiądź z uchwytami w dłoniach i ściągnij łopatki.',
    'Zacznij z dłońmi po bokach klatki. Łokcie skieruj skośnie w dół.',
    'Wypchnij uchwyty przed siebie, zbliżając dłonie, aż ręce się wyprostują.',
    'Wróć powoli, aż poczujesz rozciąganie w klatce. Plecy zostają na oparciu.'
  ],
  'Standing_Cable_Chest_Press': [
    'Ustaw bloczki na wysokości klatki i chwyć uchwyty. Zrób krok w przód i wysuń jedną nogę dla równowagi.',
    'Zacznij z dłońmi po bokach klatki, z łokciami skierowanymi do tyłu. Napnij brzuch.',
    'Wypchnij uchwyty przed siebie, aż ręce się wyprostują, a dłonie zbliżą.',
    'Wróć powoli. Tułów się nie rusza i nie wygina w lędźwiach.'
  ],
  'Bench_Press_-_With_Bands': [
    'Przełóż gumę pod ławką na wysokości barków i połóż się na ławce. Chwyć końce gumy przy bokach klatki.',
    'Ściągnij łopatki i wypchnij dłonie nad barki, aż ręce się wyprostują.',
    'Wróć powoli do boków klatki. Guma zostaje napięta przez cały ruch.',
    'Gdy jest za lekko, chwyć gumę krócej albo weź grubszą.'
  ],
  'Svend_Press': [
    'Stań prosto i ściśnij między dłońmi dwa lekkie talerze, na wysokości klatki. Palce skieruj w przód.',
    'Ściskając talerze przez cały czas, wyprostuj ręce przed siebie.',
    'Przyciągnij talerze powoli z powrotem do klatki. Barki nie unoszą się do uszu.'
  ],
  'Decline_Dumbbell_Flyes': [
    'Zablokuj nogi pod wałkami i połóż się głową w dół. Unieś hantle nad klatkę, dłońmi do siebie, i lekko ugnij łokcie.',
    'Opuść ręce szerokim łukiem na boki, aż poczujesz rozciąganie w klatce. Kąt w łokciach się nie zmienia.',
    'Wróć tym samym łukiem nad dolną część klatki.'
  ],
  'Flat_Bench_Cable_Flyes': [
    'Ustaw ławkę pośrodku bramy, a bloczki na samym dole. Chwyć uchwyty, połóż się i unieś dłonie nad klatkę.',
    'Z lekko ugiętymi łokciami opuść ręce szerokim łukiem na boki, aż poczujesz rozciąganie w klatce.',
    'Wróć tym samym łukiem, aż dłonie spotkają się nad klatką. Kąt w łokciach się nie zmienia.'
  ],
  'Incline_Cable_Flye': [
    'Ustaw ławkę z oparciem pod kątem około 30–45° pośrodku bramy, a bloczki na samym dole. Chwyć uchwyty, połóż się i unieś dłonie nad górną część klatki.',
    'Z lekko ugiętymi łokciami opuść ręce łukiem na boki, aż poczujesz rozciąganie w klatce.',
    'Wróć tym samym łukiem, aż dłonie się spotkają. Barki zostają na oparciu.'
  ],
  'Single-Arm_Cable_Crossover': [
    'Ustaw bloczek powyżej głowy i stań do niego bokiem. Chwyć uchwyt bliższą ręką, zrób krok w przód i lekko pochyl tułów.',
    'Z lekko ugiętym łokciem poprowadź dłoń łukiem w dół i przed siebie, aż minie środek ciała.',
    'Wróć powoli, aż poczujesz rozciąganie w klatce. Tułów się nie skręca.',
    'Po serii zmień stronę.'
  ],
  'Cross_Over_-_With_Bands': [
    'Zaczep gumę za sobą na wysokości klatki, na przykład o słupek. Chwyć oba końce i zrób krok w przód, aż guma się napnie.',
    'Rozłóż ręce na boki na wysokości barków, z lekko ugiętymi łokciami.',
    'Poprowadź dłonie łukiem przed siebie, aż się spotkają.',
    'Wróć powoli, aż poczujesz rozciąganie w klatce. Tułów się nie rusza.'
  ],
  'Bent-Arm_Dumbbell_Pullover': [
    'Połóż się na ławce i chwyć jedną hantlę oburącz za wewnętrzną stronę talerza. Utrzymaj ją nad klatką, z lekko ugiętymi łokciami.',
    'Opuść hantlę powoli łukiem za głowę, aż poczujesz rozciąganie w klatce i pod pachami. Kąt w łokciach się nie zmienia.',
    'Wróć tym samym łukiem nad klatkę.',
    'Biodra nie unoszą się, a żebra nie wypychają w górę. Przed serią sprawdź, czy talerze hantli są dobrze dokręcone.'
  ],
  'Single-Arm_Push-Up': [
    'Przyjmij pozycję do pompki ze stopami rozstawionymi szeroko. Jedną dłoń oprzyj pod barkiem, drugą połóż na plecach.',
    'Napnij brzuch i pośladki. Opuść klatkę powoli tuż nad podłogę, z łokciem blisko tułowia.',
    'Odepchnij się, aż ręka się wyprostuje. Biodra i barki zostają równolegle do podłogi.',
    'Gdy jest za ciężko, oprzyj dłoń o ławkę albo skrzynię.'
  ],
  'Suspended_Push-Up': [
    'Stań tyłem do miejsca zaczepienia taśm, chwyć uchwyty i wyprostuj ręce przed sobą. Cofnij stopy i pochyl się, aż ciało będzie proste i oparte na taśmach.',
    'Napnij brzuch i pośladki. Opuść klatkę między dłonie, nie pozwalając uchwytom uciekać na boki.',
    'Odepchnij się, aż ręce się wyprostują. Ciało tworzy prostą linię.',
    'Im dalej cofniesz stopy, tym trudniej.'
  ],
  'Push_Up_to_Side_Plank': [
    'Przyjmij pozycję do pompki, z dłońmi trochę szerzej niż barki i stopami na szerokość bioder.',
    'Opuść klatkę tuż nad podłogę i odepchnij się, aż ręce się wyprostują.',
    'Przenieś ciężar na jedną rękę, obróć całe ciało bokiem i unieś drugą rękę w górę. Biodra nie opadają.',
    'Wróć do podporu, zrób kolejną pompkę i obróć się w drugą stronę.'
  ],
  'Incline_Push-Up_Close-Grip': [
    'Oprzyj dłonie blisko siebie o stabilną ławkę, skrzynię albo nisko ustawioną sztangę. Cofnij stopy, aż ciało będzie proste.',
    'Opuść klatkę do dłoni. Łokcie prowadź blisko tułowia.',
    'Odepchnij się, aż ręce się wyprostują. Im niższe podwyższenie, tym trudniej.'
  ],
  'Ring_Dips': [
    'Ustaw kółka na wysokości bioder, na szerokość barków. Chwyć je i wejdź do podporu na wyprostowanych rękach, z kółkami przy biodrach.',
    'Ustabilizuj się: napnij brzuch, barki ściągnij w dół, a kółka trzymaj blisko ciała.',
    'Opuść się powoli, lekko pochylając tułów, aż ramiona będą mniej więcej równolegle do podłogi.',
    'Wypchnij się w górę do wyprostowanych rąk. Kółka nie rozjeżdżają się na boki.',
    'Najpierw naucz się pewnie stać w samym podporze. Gdy jest za ciężko, oprzyj stopy o podłogę.'
  ],
  'Weighted_Bench_Dip': [
    'Ustaw dwie ławki równolegle. Oprzyj dłonie za sobą o krawędź jednej, a pięty połóż na drugiej.',
    'Połóż talerz na udach, blisko bioder, albo poproś kogoś, by go tam położył.',
    'Opuść biodra, uginając łokcie do tyłu, najwyżej do kąta prostego. Plecy trzymaj blisko ławki.',
    'Wypchnij się w górę, aż ręce się wyprostują. Jeśli czujesz dyskomfort w barkach, skróć ruch.'
  ],
  'Smith_Machine_Close-Grip_Bench_Press': [
    'Ustaw ławkę tak, by sztanga schodziła na dolną część klatki. Połóż się i chwyć sztangę mniej więcej na szerokość barków.',
    'Obróć sztangę, by zwolnić haki, i utrzymaj ją na wyprostowanych rękach.',
    'Opuść ją powoli do dolnej części klatki. Łokcie prowadź blisko tułowia, nadgarstki trzymaj prosto.',
    'Wypchnij sztangę w górę, aż ręce się wyprostują. Na koniec zaczep haki z powrotem.'
  ],
  'Close-Grip_EZ-Bar_Press': [
    'Chwyć sztangę łamaną nachwytem za wygięcia, trochę węziej niż barki. Połóż się z nią na ławce i wypchnij ją nad klatkę.',
    'Ściągnij łopatki i opuść sztangę powoli do dolnej części klatki. Łokcie prowadź blisko tułowia.',
    'Wypchnij ją w górę, aż ręce się wyprostują. Nadgarstki trzymaj prosto.'
  ],
  'JM_Press': [
    'Ustaw zabezpieczenia stojaka albo poproś kogoś o asekurację: sztanga schodzi tu w stronę szyi. Zacznij od małego ciężaru.',
    'Połóż się na ławce i chwyć sztangę trochę węziej niż barki. Utrzymaj ją na wyprostowanych rękach nad górną częścią klatki.',
    'Ugnij łokcie, kierując je skośnie w przód, i opuść sztangę prosto w dół, w stronę podbródka. Zatrzymaj się, gdy przedramiona dotkną bicepsów.',
    'Wyprostuj ręce, wypychając sztangę tą samą drogą w górę.'
  ],
  'Tate_Press': [
    'Połóż się na ławce z hantlami nad klatką, na wyprostowanych rękach. Dłonie skieruj w stronę stóp, a hantle zetknij końcami.',
    'Zegnij łokcie, kierując je na boki, i opuść hantle powoli do środka klatki. Ramiona zostają w miejscu.',
    'Wyprostuj ręce tą samą drogą, aż hantle wrócą nad klatkę.',
    'Weź mniejszy ciężar niż w wyciskaniu francuskim.'
  ],
  'Incline_Barbell_Triceps_Extension': [
    'Ustaw oparcie pod kątem około 45–60° i połóż się ze sztangą trzymaną nachwytem, węziej niż barki.',
    'Unieś sztangę nad głowę na wyprostowanych rękach. Ramiona trzymaj blisko głowy.',
    'Zegnij tylko łokcie i opuść sztangę powoli za głowę, aż poczujesz rozciąganie z tyłu ramion.',
    'Wyprostuj ręce. Łokcie nie rozchodzą się na boki.'
  ],
  'Decline_EZ_Bar_Triceps_Extension': [
    'Zablokuj nogi pod wałkami i połóż się głową w dół. Poproś kogoś o podanie sztangi łamanej albo weź ją na uda, zanim się położysz.',
    'Chwyć ją nachwytem, węziej niż barki, i utrzymaj nad klatką na wyprostowanych rękach.',
    'Zegnij tylko łokcie i opuść sztangę powoli w stronę czoła.',
    'Wyprostuj ręce. Ramiona zostają w miejscu, łokcie nie uciekają na boki.'
  ],
  'Standing_Overhead_Barbell_Triceps_Extension': [
    'Stań prosto i chwyć sztangę nachwytem, węziej niż barki. Unieś ją nad głowę na wyprostowanych rękach.',
    'Zegnij tylko łokcie i opuść sztangę powoli za głowę. Ramiona trzymaj blisko głowy, łokcie skieruj w górę.',
    'Wyprostuj ręce nad głowę.',
    'Napnij brzuch i pośladki, żeby nie wyginać się w lędźwiach. Ze sztangą łamaną nadgarstkom jest wygodniej.'
  ],
  'Seated_Triceps_Press': [
    'Usiądź na ławce z oparciem i chwyć jedną hantlę oburącz za wewnętrzną stronę talerza. Unieś ją nad głowę na wyprostowanych rękach.',
    'Zegnij tylko łokcie i opuść hantlę powoli za głowę, aż poczujesz rozciąganie z tyłu ramion.',
    'Wyprostuj ręce nad głowę. Łokcie zostają blisko siebie, a plecy na oparciu.'
  ],
  'Dumbbell_One-Arm_Triceps_Extension': [
    'Usiądź albo stań prosto i unieś hantlę jedną ręką nad głowę. Ramię trzymaj blisko głowy, łokieć skieruj w górę.',
    'Zegnij łokieć i opuść hantlę powoli za głowę, w stronę przeciwnego barku.',
    'Wyprostuj rękę nad głowę. Ramię się nie rusza, a tułów nie przechyla.',
    'Drugą ręką możesz przytrzymać ramię tuż pod łokciem. Po serii zmień rękę.'
  ],
  'Standing_Bent-Over_Two-Arm_Dumbbell_Triceps_Extension': [
    'Weź hantle, ugnij lekko kolana i pochyl tułów z prostymi plecami, prawie do poziomu.',
    'Unieś ramiona wzdłuż tułowia, tak by łokcie były zgięte pod kątem prostym, a dłonie skierowane do siebie.',
    'Wyprostuj łokcie, odsuwając hantle do tyłu.',
    'Wróć powoli do kąta prostego. Ramiona się nie ruszają i nie opadają.'
  ],
  'Cable_One_Arm_Tricep_Extension': [
    'Załóż pojedynczy uchwyt na wyciąg górny i chwyć go jedną ręką, podchwytem albo nachwytem. Łokieć przyciśnij do tułowia.',
    'Wyprostuj rękę w dół, do uda.',
    'Wróć powoli, aż przedramię będzie trochę powyżej poziomu. Łokieć się nie rusza, a tułów nie przechyla.',
    'Po serii zmień rękę.'
  ],
  'Standing_Low-Pulley_One-Arm_Triceps_Extension': [
    'Załóż pojedynczy uchwyt na wyciąg dolny i chwyć go jedną ręką. Stań tyłem do wyciągu i unieś rękę nad głowę, pomagając sobie drugą.',
    'Zegnij łokieć, tak by dłoń znalazła się za głową. Ramię trzymaj blisko głowy, łokieć skieruj w górę.',
    'Wyprostuj rękę nad głowę.',
    'Wróć powoli, aż poczujesz rozciąganie z tyłu ramienia. Po serii zmień rękę.'
  ],
  'Cable_Lying_Triceps_Extension': [
    'Ustaw ławkę głową w stronę wyciągu dolnego i załóż na niego prosty albo łamany drążek.',
    'Połóż się, chwyć drążek nachwytem, węziej niż barki, i unieś go nad klatkę na wyprostowanych rękach.',
    'Zegnij tylko łokcie i opuść drążek powoli w stronę czoła.',
    'Wyprostuj ręce. Ramiona zostają w miejscu, a łokcie nie uciekają na boki.'
  ],
  'Speed_Band_Overhead_Triceps': [
    'Stań na jednym końcu gumy, a drugi chwyć oburącz za głową. Łokcie skieruj w górę, blisko głowy.',
    'Wyprostuj ręce nad głowę.',
    'Wróć powoli, aż poczujesz rozciąganie z tyłu ramion. Łokcie zostają w miejscu.',
    'Napnij brzuch, żeby nie wyginać się w lędźwiach.'
  ],
  'Kettlebell_Overhead_Triceps_Extension': [
    'Stań prosto i chwyć kettlebell oburącz za boki uchwytu. Unieś go nad głowę, tak by kula wisiała za dłońmi.',
    'Zegnij tylko łokcie i opuść kettlebell powoli za głowę. Ramiona trzymaj pionowo, blisko głowy.',
    'Wyprostuj ręce nad głowę.',
    'Napnij brzuch i nie wypychaj żeber w przód. Łokcie nie rozchodzą się na boki.'
  ],
  'Body_Tricep_Press': [
    'Ustaw sztangę na stojaku albo suwnicy na wysokości bioder lub klatki. Chwyć ją nachwytem na szerokość barków i cofnij stopy, aż ciało będzie proste.',
    'Zegnij tylko łokcie i opuść się powoli, aż głowa znajdzie się pod sztangą. Łokcie prowadź blisko siebie.',
    'Wyprostuj ręce, wypychając się z powrotem. Biodra nie opadają.',
    'Im niżej sztanga i dalej stopy, tym trudniej.'
  ],
  'Body-Up': [
    'Przyjmij pozycję deski na przedramionach, z łokciami pod barkami albo trochę przed nimi i dłońmi płasko na podłodze.',
    'Napnij brzuch i pośladki. Naciśnij dłońmi na podłogę i wyprostuj obie ręce naraz, unosząc łokcie.',
    'Opuść powoli oba przedramiona z powrotem na podłogę. Ciało tworzy prostą linię.',
    'Gdy jest za ciężko, oprzyj kolana o podłogę.'
  ],
  'knee-push-up': [
    'Uklęknij i oprzyj dłonie o podłogę, trochę szerzej niż barki. Przesuń je w przód, aż ciało od głowy do kolan będzie proste.',
    'Napnij brzuch i pośladki. Opuść klatkę tuż nad podłogę, z łokciami skośnie do tyłu.',
    'Odepchnij się, aż ręce się wyprostują. Biodra nie zostają z tyłu ani nie opadają.'
  ],
  'wall-push-up': [
    'Stań przodem do ściany, mniej więcej na długość rąk. Oprzyj o nią dłonie na wysokości barków, trochę szerzej niż one.',
    'Z prostym ciałem ugnij łokcie i zbliż klatkę do ściany. Pięty mogą się lekko unieść.',
    'Odepchnij się, aż ręce się wyprostują. Im dalej od ściany stoją stopy, tym trudniej.'
  ],
  'diamond-push-up': [
    'Oprzyj dłonie o podłogę pod klatką tak, by kciuki i palce wskazujące się stykały. Ciało tworzy prostą linię.',
    'Opuść klatkę do dłoni. Łokcie prowadź do tyłu, blisko tułowia.',
    'Odepchnij się, aż ręce się wyprostują.',
    'Gdy jest za ciężko albo nadgarstkom jest niewygodnie, rozsuń dłonie na kilka centymetrów lub oprzyj kolana o podłogę.'
  ],
  'archer-push-up': [
    'Przyjmij pozycję do pompki z dłońmi rozstawionymi bardzo szeroko, mniej więcej dwa razy szerzej niż barki. Palce skieruj lekko na zewnątrz.',
    'Opuść klatkę w stronę jednej dłoni, uginając tylko tę rękę. Druga prostuje się w bok i tylko podpiera.',
    'Odepchnij się ugiętą ręką z powrotem na środek.',
    'Powtórz na drugą stronę. Biodra zostają równolegle do podłogi.'
  ],
  'spiderman-push-up': [
    'Przyjmij pozycję do pompki, z dłońmi trochę szerzej niż barki.',
    'Opuszczając klatkę, przyciągnij jedno kolano bokiem do łokcia po tej samej stronie. Stopa nie dotyka podłogi.',
    'Odepchnij się i jednocześnie odstaw nogę z powrotem.',
    'Powtórz z drugą nogą. Biodra nie unoszą się i nie skręcają.'
  ],
  'hindu-push-up': [
    'Oprzyj dłonie o podłogę na szerokość barków, a stopy rozstaw szerzej niż biodra. Unieś biodra wysoko, tak by ciało tworzyło odwróconą literę V.',
    'Ugnij łokcie i przesuń się łukiem w dół i w przód: głowa, a potem klatka przechodzą tuż nad podłogą między dłońmi.',
    'Wyprostuj ręce i unieś klatkę. Biodra są teraz nisko, a wzrok skierowany przed siebie.',
    'Z wyprostowanymi rękami wypchnij biodra z powrotem w górę i do tyłu.'
  ],
  'parallette-push-up': [
    'Ustaw uchwyty na podłodze trochę szerzej niż barki, równolegle albo lekko skośnie. Chwyć je i przyjmij pozycję do pompki, z prostymi nadgarstkami.',
    'Opuść klatkę powoli między uchwyty, niżej niż w zwykłej pompce, aż poczujesz rozciąganie w klatce.',
    'Odepchnij się, aż ręce się wyprostują. Ciało tworzy prostą linię.',
    'Schodź tylko tak nisko, jak pozwalają barki. Zamiast uchwytów możesz użyć hantli, które się nie toczą.'
  ],
  'band-push-up': [
    'Przełóż gumę przez plecy na wysokości łopatek, a jej końce przyciśnij dłońmi do podłogi.',
    'Przyjmij pozycję do pompki, z dłońmi trochę szerzej niż barki. Guma jest lekko napięta już na dole.',
    'Opuść klatkę tuż nad podłogę, a potem odepchnij się, aż ręce się wyprostują. Im wyżej, tym większy opór gumy.',
    'Pilnuj, by guma nie zsunęła się na szyję ani spod dłoni.'
  ],
  'machine-assisted-dip': [
    'Ustaw ciężar, który pomaga: im większy, tym łatwiej. Chwyć poręcze i uklęknij albo stań na podpórce.',
    'Zacznij w podporze na wyprostowanych rękach, z barkami ściągniętymi w dół.',
    'Opuść się powoli, aż ramiona będą mniej więcej równolegle do podłogi.',
    'Wypchnij się w górę do wyprostowanych rąk.',
    'Schodź z podpórki powoli, trzymając poręcze: bez obciążenia sama idzie w górę.'
  ],
  'band-assisted-dip': [
    'Zaczep gumę o oba uchwyty poręczy, tak by wisiała między nimi.',
    'Chwyć poręcze, oprzyj kolana albo golenie na gumie i wejdź do podporu na wyprostowanych rękach.',
    'Opuść się powoli, aż ramiona będą mniej więcej równolegle do podłogi.',
    'Wypchnij się w górę do wyprostowanych rąk. Im cieńsza guma, tym mniejsza pomoc.'
  ],
  'straight-bar-dip': [
    'Wejdź do podporu na drążku: ręce wyprostowane, nachwyt na szerokość barków, drążek przy biodrach. Na niski drążek wejdziesz z podskoku.',
    'Pochyl tułów w przód i opuść się powoli, aż drążek znajdzie się na wysokości dolnej części klatki. Nogi wysuń lekko przed siebie dla równowagi.',
    'Łokcie prowadź do tyłu, blisko tułowia.',
    'Wypchnij się w górę do wyprostowanych rąk.'
  ],
  'dumbbell-squeeze-press': [
    'Połóż się na ławce i zetknij hantle nad klatką, dłońmi do siebie.',
    'Ściskając hantle mocno jedną o drugą, opuść je powoli do środka klatki. Łokcie prowadź blisko tułowia.',
    'Wypchnij hantle w górę, aż ręce się wyprostują. Nacisk między nimi nie słabnie przez cały ruch.'
  ],
  'dumbbell-floor-fly': [
    'Połóż się na podłodze z ugiętymi kolanami i unieś hantle nad klatkę, dłońmi do siebie. Łokcie lekko ugnij.',
    'Opuść ręce szerokim łukiem na boki, aż ramiona lekko dotkną podłogi. Nie odkładaj na nią ciężaru.',
    'Wróć tym samym łukiem nad klatkę. Kąt w łokciach się nie zmienia.'
  ],
  'standing-cable-chest-fly': [
    'Ustaw bloczki na wysokości barków i chwyć uchwyty. Zrób krok w przód i wysuń jedną nogę dla równowagi.',
    'Rozłóż ręce na boki, z lekko ugiętymi łokciami, aż poczujesz rozciąganie w klatce.',
    'Poprowadź dłonie łukiem przed siebie, aż spotkają się na wysokości klatki.',
    'Wróć powoli tą samą drogą. Kąt w łokciach się nie zmienia, a tułów się nie rusza.'
  ],
  'suspension-chest-fly': [
    'Stań tyłem do miejsca zaczepienia taśm, chwyć uchwyty i wyprostuj ręce przed klatką, dłońmi do siebie. Pochyl się w przód z prostym ciałem.',
    'Z lekko ugiętymi łokciami rozłóż ręce powoli na boki, opuszczając klatkę między dłonie.',
    'Zbliż dłonie z powrotem przed klatkę tym samym łukiem. Biodra nie opadają.',
    'Im dalej cofniesz stopy, tym trudniej. Zacznij prawie pionowo.'
  ],
  'band-chest-press': [
    'Przełóż gumę przez plecy na wysokości łopatek albo zaczep ją za sobą na wysokości klatki. Chwyć końce przy bokach klatki.',
    'Stań w lekkim wykroku i napnij brzuch.',
    'Wypchnij dłonie przed siebie, aż ręce się wyprostują.',
    'Wróć powoli do boków klatki. Barki nie wysuwają się w przód.'
  ],
  'band-triceps-pushdown': [
    'Zaczep gumę wysoko, na przykład o drążek albo kotwę w drzwiach. Chwyć jej końce i stań tak, by była napięta.',
    'Łokcie przyciśnij do tułowia i lekko pochyl się w przód.',
    'Wyprostuj ręce w dół, do ud.',
    'Wróć powoli, aż przedramiona będą trochę powyżej poziomu. Łokcie się nie ruszają.'
  ],
  'cable-triceps-kickback': [
    'Ustaw bloczek nisko i chwyć linkę albo uchwyt jedną ręką. Pochyl tułów z prostymi plecami, a drugą rękę oprzyj o udo lub maszynę.',
    'Unieś ramię wzdłuż tułowia, z łokciem zgiętym mniej więcej pod kątem prostym.',
    'Wyprostuj łokieć, odsuwając dłoń do tyłu.',
    'Wróć powoli. Ramię się nie rusza. Po serii zmień stronę.'
  ],
  'cross-cable-triceps-extension': [
    'Ustaw oba bloczki bramy wysoko. Chwyć lewą ręką prawą linkę, a prawą lewą, za same końcówki albo uchwyty, i stań pośrodku.',
    'Zrób krok w tył i lekko pochyl się w przód. Łokcie trzymaj przy bokach, a linki skrzyżowane przed klatką.',
    'Wyprostuj ręce w dół i na boki, każdą w swoją stronę.',
    'Wróć powoli, aż dłonie znajdą się przy przeciwnych barkach. Łokcie się nie ruszają.'
  ],
  'seated-ez-bar-overhead-triceps-extension': [
    'Usiądź na ławce z niskim oparciem i chwyć sztangę łamaną nachwytem za wewnętrzne wygięcia. Unieś ją nad głowę na wyprostowanych rękach.',
    'Zegnij tylko łokcie i opuść sztangę powoli za głowę, aż poczujesz rozciąganie z tyłu ramion.',
    'Wyprostuj ręce nad głowę. Ramiona zostają blisko głowy, łokcie nie rozchodzą się na boki.',
    'Plecy trzymaj prosto, bez wyginania się w lędźwiach.'
  ],
  'suspension-triceps-extension': [
    'Stań tyłem do miejsca zaczepienia taśm i chwyć uchwyty nachwytem. Wyprostuj ręce przed sobą na wysokości czoła i pochyl się w przód z prostym ciałem.',
    'Zegnij tylko łokcie i opuść się powoli, aż dłonie znajdą się przy skroniach. Łokcie skieruj w przód, nie na boki.',
    'Wyprostuj ręce, wypychając się z powrotem. Biodra nie opadają.',
    'Im dalej cofniesz stopy, tym trudniej.'
  ],

  // ---- back ----------------------------------------------------------------------------------------
  'V-Bar_Pullup': [
    'Chwyć równoległe uchwyty drążka dłońmi do siebie i zawiśnij na wyprostowanych rękach.',
    'Ściągnij łopatki w dół i podciągnij się, prowadząc łokcie do żeber, aż broda znajdzie się nad dłońmi.',
    'Opuść się powoli do pełnego zwisu, bez bujania.',
    'Gdy drążek nie ma takich uchwytów, przełóż przez niego uchwyt V od wyciągu. Odchyl się wtedy lekko i podciągaj klatkę do uchwytu, żeby nie uderzyć głową w drążek.'
  ],
  'Wide-Grip_Rear_Pull-Up': [
    'Chwyć drążek nachwytem, wyraźnie szerzej niż barki, i zawiśnij na wyprostowanych rękach.',
    'Podciągnij się, pochylając lekko głowę w przód, aż drążek znajdzie się za nią, na wysokości karku. Łokcie prowadź w dół, po bokach tułowia.',
    'Opuść się powoli do pełnego zwisu, bez bujania.',
    'Ta wersja wymaga swobodnego ruchu w barkach. Jeśli czujesz w nich dyskomfort, podciągaj się brodą nad drążek.'
  ],
  'Side_To_Side_Chins': [
    'Chwyć drążek szerokim nachwytem i zawiśnij na wyprostowanych rękach.',
    'Podciągnij się w stronę jednej dłoni, aż broda znajdzie się nad drążkiem tuż przy niej. Druga ręka prostuje się wzdłuż drążka i tylko pomaga.',
    'Opuść się powoli do pełnego zwisu i podciągnij się do drugiej dłoni.',
    'Nie bujaj się. Gdy jest za ciężko, wróć do zwykłego podciągania szerokim chwytem.'
  ],
  'Scapular_Pull-Up': [
    'Chwyć drążek nachwytem, trochę szerzej niż barki, i zawiśnij swobodnie na wyprostowanych rękach.',
    'Nie zginając łokci, ściągnij łopatki w dół, tak by barki oddaliły się od uszu, a ciało uniosło się o kilka centymetrów.',
    'Zatrzymaj na moment i wróć powoli do swobodnego zwisu.',
    'Ruch jest krótki i idzie tylko z łopatek. Nie bujaj nogami.'
  ],
  'Muscle_Up': [
    'Chwyć kółka chwytem głębokim (false grip): nasada dłoni leży na kółku, a nadgarstki są ugięte. Zawiśnij na wyprostowanych rękach.',
    'Podciągnij się mocno i wysoko, prowadząc kółka blisko ciała, aż znajdą się przy klatce.',
    'Przenieś barki szybko w przód, nad dłonie, a łokcie poprowadź do tyłu. Znajdziesz się w dolnej pozycji pompki na kółkach.',
    'Wypchnij się w górę, aż ręce się wyprostują.',
    'Wróć tą samą drogą pod kontrolą. Zanim spróbujesz, opanuj podciąganie do klatki i pompki na kółkach.'
  ],
  'Rope_Climb': [
    'Chwyć linę wysoko obiema rękami i podciągnij kolana. Przełóż linę po zewnętrznej stronie jednej nogi i pod jej stopą, a drugą stopą przydepnij ją od góry.',
    'Stań na tak zablokowanej linie, prostując nogi, i przełóż ręce wyżej.',
    'Poluzuj stopy, podciągnij kolana, zablokuj linę ponownie i znów wstań. Większość pracy wykonują nogi.',
    'Schodź ręka za ręką, hamując stopami. Nie zjeżdżaj po linie w dłoniach.',
    'Zanim wejdziesz wysoko, przećwicz blokowanie stóp nisko nad materacem.'
  ],
  'Wide-Grip_Pulldown_Behind_The_Neck': [
    'Usiądź, dosuń wałki do ud i chwyć drążek nachwytem, szerzej niż barki. Pochyl lekko tułów i głowę w przód.',
    'Ściągnij drążek za głowę, do wysokości karku, prowadząc łokcie w dół. Nie ciągnij go niżej i nie wysuwaj mocno głowy.',
    'Oddaj ciężar powoli, aż ręce się wyprostują.',
    'Ta wersja wymaga swobodnego ruchu w barkach. Jeśli czujesz w nich dyskomfort, ściągaj drążek do klatki.'
  ],
  'One_Arm_Lat_Pulldown': [
    'Załóż pojedynczy uchwyt na wyciąg górny. Usiądź, dosuń wałki do ud i chwyć uchwyt jedną ręką.',
    'Ściągnij go w dół, prowadząc łokieć do boku tułowia, aż dłoń znajdzie się na wysokości barku.',
    'Oddaj ciężar powoli, aż ręka się wyprostuje.',
    'Nie przechylaj tułowia na bok. Po serii zmień stronę.'
  ],
  'Kneeling_Single-Arm_High_Pulley_Row': [
    'Załóż pojedynczy uchwyt na wyciąg górny. Uklęknij przodem do niego, na jednym albo obu kolanach, i chwyć uchwyt wyprostowaną ręką, dłonią w przód.',
    'Ściągnij uchwyt w dół, prowadząc łokieć do boku tułowia. Po drodze obróć dłoń tak, by na dole była zwrócona do tułowia.',
    'Zatrzymaj na moment i oddaj ciężar powoli, aż ręka się wyprostuje i poczujesz rozciąganie z boku pleców.',
    'Tułów zostaje prosto, bez przechylania się na bok. Po serii zmień stronę.'
  ],
  'Rope_Straight-Arm_Pulldown': [
    'Załóż linę na wyciąg górny. Chwyć jej końce, cofnij się o krok i pochyl lekko tułów z prostymi plecami. Ręce są prawie wyprostowane, na wysokości głowy.',
    'Ściągnij linę łukiem do ud, nie zginając łokci. Na dole rozchyl jej końce na boki bioder.',
    'Wróć powoli, aż dłonie znajdą się na wysokości barków lub trochę wyżej. Tułów się nie rusza.'
  ],
  'Bent-Arm_Barbell_Pullover': [
    'Połóż się na ławce, stopy oprzyj o podłogę. Chwyć sztangę nachwytem na szerokość barków i utrzymaj ją nad klatką, z wyraźnie ugiętymi łokciami.',
    'Opuść sztangę łukiem za głowę, aż poczujesz rozciąganie po bokach pleców i w klatce. Kąt w łokciach się nie zmienia.',
    'Wróć tym samym łukiem nad klatkę.',
    'Dolna część pleców nie wygina się mocno nad ławką. Zacznij od małego ciężaru.'
  ],
  'Leverage_High_Row': [
    'Ustaw siedzisko tak, by dosięgnąć uchwytów nad sobą na wyprostowanych rękach. Dosuń wałki do ud i oprzyj klatkę o poduszkę, jeśli maszyna ją ma.',
    'Przyciągnij uchwyty w dół i do siebie, w stronę górnej części brzucha. Łokcie prowadź w dół i do tyłu, łopatki ściągnij.',
    'Wróć powoli do wyprostowanych rąk, nie odkładając ciężaru do końca.',
    'Tułów się nie odchyla: ciężar ciągną ręce i plecy.'
  ],
  'Leverage_Iso_Row': [
    'Ustaw siedzisko tak, by uchwyty były na wysokości dolnej części klatki, a poduszkę tak, by sięgać ich na wyprostowanych rękach. Oprzyj o nią klatkę.',
    'Przyciągnij uchwyty do tułowia, prowadząc łokcie do tyłu, i ściągnij łopatki.',
    'Wróć powoli do wyprostowanych rąk, nie odkładając ciężaru do końca.',
    'Klatka zostaje na poduszce. Nie odchylaj się do tyłu.'
  ],
  'Lying_Cambered_Barbell_Row': [
    'Ustaw ławkę poziomą tak wysoko, by pod nią wyprostować ręce ze sztangą, w razie potrzeby na stabilnych podwyższeniach. Sztangę połóż pod ławką.',
    'Połóż się przodem: klatka i biodra leżą na ławce, nogi są wyprostowane. Chwyć sztangę nachwytem, trochę szerzej niż barki.',
    'Przyciągnij ją w stronę ławki, prowadząc łokcie do tyłu, i ściągnij łopatki.',
    'Opuść sztangę powoli do wyprostowanych rąk. Klatka nie odrywa się od ławki, a nogi nie pomagają.'
  ],
  'Smith_Machine_Bent_Over_Row': [
    'Ustaw sztangę trochę poniżej kolan. Stań blisko niej, ugnij lekko kolana i pochyl tułów z prostymi plecami.',
    'Chwyć sztangę nachwytem, trochę szerzej niż barki, i obróć ją, by zwolnić haki.',
    'Przyciągnij sztangę do brzucha, prowadząc łokcie do tyłu, i ściągnij łopatki.',
    'Opuść ją powoli do wyprostowanych rąk. Tułów zostaje w miejscu. Na koniec zaczep haki z powrotem.'
  ],
  'One-Arm_Long_Bar_Row': [
    'Zablokuj jeden koniec sztangi w uchwycie albo w rogu sali, a na drugi załóż obciążenie. Stań obok sztangi, wzdłuż niej, przy obciążonym końcu.',
    'Ugnij kolana, cofnij biodra i pochyl tułów z prostymi plecami. Chwyć sztangę bliższą ręką tuż za talerzami, a drugą oprzyj o udo.',
    'Przyciągnij koniec sztangi do biodra, prowadząc łokieć blisko ciała.',
    'Opuść go powoli do wyprostowanej ręki. Nie skręcaj tułowia. Po serii zmień stronę.'
  ],
  'Bent_Over_Two-Dumbbell_Row_With_Palms_In': [
    'Weź hantle, ugnij lekko kolana i pochyl tułów z prostymi plecami. Ręce zwisają pod barkami, dłonie skierowane do siebie.',
    'Przyciągnij hantle do bioder, prowadząc łokcie blisko tułowia, i ściągnij łopatki.',
    'Opuść je powoli do wyprostowanych rąk. Tułów zostaje w miejscu, a dłonie nie obracają się po drodze.'
  ],
  'Middle_Back_Shrug': [
    'Ustaw oparcie pod kątem około 30–45° i połóż się na nim przodem. Hantle zwisają na wyprostowanych rękach, dłonie skierowane do siebie.',
    'Nie zginając łokci, ściągnij łopatki do siebie, jakby ściskając coś między nimi. Zatrzymaj na moment.',
    'Rozluźnij powoli i pozwól łopatkom się rozsunąć.',
    'Ruch jest krótki. Barki nie unoszą się w stronę uszu, a klatka zostaje na oparciu.'
  ],
  'One-Arm_Kettlebell_Row': [
    'Postaw kettlebell przed stopami. Ugnij lekko kolana, cofnij biodra i pochyl tułów z prostymi plecami.',
    'Chwyć odważnik jedną ręką, a drugą oprzyj o udo albo o ławkę.',
    'Przyciągnij go do biodra, prowadząc łokieć blisko ciała, i ściągnij łopatkę.',
    'Opuść powoli do wyprostowanej ręki. Nie skręcaj tułowia. Po serii zmień stronę.'
  ],
  'Two-Arm_Kettlebell_Row': [
    'Postaw dwa odważniki kettlebell przed stopami. Ugnij lekko kolana, cofnij biodra i pochyl tułów z prostymi plecami.',
    'Chwyć oba i przyciągnij je do bioder, prowadząc łokcie blisko ciała. Ściągnij łopatki.',
    'Opuść je powoli do wyprostowanych rąk. Tułów zostaje w miejscu, a plecy proste.'
  ],
  'Alternating_Kettlebell_Row': [
    'Postaw dwa odważniki kettlebell obok siebie na podłodze i stań nad nimi w szerokim rozkroku.',
    'Ugnij kolana, cofnij biodra i pochyl tułów z prostymi plecami. Chwyć oba uchwyty.',
    'Jeden odważnik dociśnij do podłogi, a drugi przyciągnij do biodra, prowadząc łokieć blisko ciała.',
    'Odstaw go i powtórz drugą ręką. Tułów nie skręca się w stronę ręki, która ciągnie.'
  ],
  'Alternating_Renegade_Row': [
    'Postaw dwa odważniki kettlebell na szerokość barków i oprzyj się na ich uchwytach w podporze przodem. Stopy rozstaw szerzej niż biodra.',
    'Napnij brzuch i pośladki. Jeden odważnik dociśnij do podłogi, a drugi przyciągnij do biodra.',
    'Odstaw go spokojnie i powtórz drugą ręką.',
    'Biodra zostają równolegle do podłogi i nie kołyszą się na boki.',
    'Wybierz odważniki o szerokiej, płaskiej podstawie, żeby się nie przewróciły. Gdy jest za ciężko, oprzyj kolana o podłogę.'
  ],
  'Seated_One-arm_Cable_Pulley_Rows': [
    'Załóż pojedynczy uchwyt na wyciąg dolny. Usiądź, oprzyj stopy i lekko ugnij kolana. Chwyć uchwyt jedną ręką i wyprostuj plecy.',
    'Przyciągnij uchwyt do boku brzucha, prowadząc łokieć blisko ciała, i ściągnij łopatkę.',
    'Oddaj ciężar powoli, aż ręka się wyprostuje.',
    'Nie skręcaj tułowia za ręką i nie odchylaj się do tyłu. Po serii zmień stronę.'
  ],
  'Shotgun_Row': [
    'Załóż pojedynczy uchwyt na wyciąg dolny i cofnij się o krok lub dwa. Stań w szerokim wykroku, z nogą przeciwną do ręki, która ciągnie, z przodu. Pochyl lekko tułów.',
    'Zacznij z wyprostowaną ręką i barkiem wysuniętym lekko w przód.',
    'Przyciągnij uchwyt do boku tułowia, prowadząc łokieć do tyłu. Po drodze obróć dłoń ku górze.',
    'Oddaj ciężar powoli. Biodra i klatka zostają zwrócone w stronę wyciągu. Po serii zmień stronę.'
  ],
  'Suspended_Row': [
    'Ustaw uchwyty taśm mniej więcej na wysokości klatki. Chwyć je, stań przodem do zaczepu i odchyl się do tyłu na wyprostowanych rękach.',
    'Trzymaj ciało proste, z napiętym brzuchem i pośladkami. Przyciągnij klatkę do uchwytów, prowadząc łokcie blisko tułowia, i ściągnij łopatki.',
    'Wróć powoli do wyprostowanych rąk. Biodra nie opadają.',
    'Im bliżej zaczepu postawisz stopy, tym trudniej.'
  ],
  'Inverted_Row_with_Straps': [
    'Zawieś kółka mniej więcej na wysokości bioder. Chwyć je i zawiśnij pod nimi, z piętami na podłodze i prostym ciałem.',
    'Podciągnij klatkę do dłoni, ściągając łopatki. Łokcie prowadź blisko tułowia.',
    'Opuść się powoli do wyprostowanych rąk. Biodra nie opadają.',
    'Im niżej kółka i im bardziej poziomo ciało, tym trudniej. Tak samo zrobisz to na taśmach TRX.'
  ],
  'Barbell_Shrug_Behind_The_Back': [
    'Ustaw sztangę na stojaku na wysokości ud i stań do niej tyłem. Chwyć ją nachwytem, trochę szerzej niż barki, i zdejmij.',
    'Stań prosto, ze sztangą za udami, na wyprostowanych rękach.',
    'Unieś barki prosto w górę i zatrzymaj na moment.',
    'Opuść je powoli. Nie zginaj łokci i nie wysuwaj głowy w przód.'
  ],
  'Cable_Shrugs': [
    'Załóż prosty drążek na wyciąg dolny. Chwyć go nachwytem na szerokość barków i stań prosto, blisko wyciągu.',
    'Unieś barki prosto w górę i zatrzymaj na moment.',
    'Opuść je powoli. Ręce zostają wyprostowane: nie ciągnij drążka bicepsami.'
  ],
  'Leverage_Shrug': [
    'Stań między uchwytami maszyny. Ugnij nogi, chwyć uchwyty i wstań z prostymi plecami, tak jak przy martwym ciągu.',
    'Stój prosto, z wyprostowanymi rękami. Unieś barki prosto w górę i zatrzymaj na moment.',
    'Opuść je powoli. Nie zginaj łokci i nie krąż barkami.',
    'Po serii odłóż ciężar, uginając nogi, nie plecy.'
  ],
  'Standing_Dumbbell_Upright_Row': [
    'Stań prosto i trzymaj hantle przed udami, nachwytem, na wyprostowanych rękach.',
    'Unieś hantle blisko ciała, prowadząc łokcie w górę i na boki. Łokcie są cały czas wyżej niż dłonie.',
    'Zatrzymaj, gdy łokcie dojdą do wysokości barków, i opuść hantle powoli.',
    'Tułów się nie odchyla. Jeśli czujesz dyskomfort w barkach, unoś niżej.'
  ],
  'Upright_Cable_Row': [
    'Załóż prosty drążek na wyciąg dolny. Chwyć go nachwytem mniej więcej na szerokość barków i stań prosto, blisko wyciągu.',
    'Unieś drążek blisko ciała, prowadząc łokcie w górę i na boki, najwyżej do wysokości barków.',
    'Opuść go powoli do wyprostowanych rąk. Tułów się nie odchyla.',
    'Jeśli czujesz dyskomfort w barkach albo nadgarstkach, zamień drążek na linę.'
  ],
  'Smith_Machine_Upright_Row': [
    'Ustaw sztangę na wysokości połowy ud. Chwyć ją nachwytem mniej więcej na szerokość barków, zwolnij haki i stań prosto.',
    'Unieś sztangę blisko ciała, prowadząc łokcie w górę i na boki, najwyżej do wysokości barków.',
    'Opuść ją powoli do wyprostowanych rąk.',
    'Jeśli czujesz dyskomfort w barkach, chwyć szerzej albo unoś niżej. Na koniec zaczep haki z powrotem.'
  ],
  'Upright_Row_-_With_Bands': [
    'Stań na środku gumy, stopy na szerokość bioder. Chwyć jej końce nachwytem przed udami, tak by była lekko napięta.',
    'Unieś dłonie blisko ciała, prowadząc łokcie w górę i na boki, najwyżej do wysokości barków.',
    'Opuść je powoli, hamując gumę przez całą drogę w dół.',
    'Gdy opór jest za mały, stań szerzej albo chwyć gumę niżej.'
  ],
  'Kettlebell_Sumo_High_Pull': [
    'Stań szeroko nad kettlebell, z palcami stóp lekko na zewnątrz. Ugnij kolana, cofnij biodra i chwyć uchwyt obiema rękami. Plecy trzymaj prosto.',
    'Wyprostuj dynamicznie nogi i biodra. Gdy ciało się prostuje, pociągnij odważnik blisko tułowia w górę, prowadząc łokcie wysoko i na boki.',
    'Zatrzymaj go najwyżej na wysokości brody. Łokcie są wtedy wyżej niż dłonie.',
    'Opuść ręce, a potem ugnij nogi i wróć do pozycji wyjściowej. Ruch zaczynają nogi, nie ręce.'
  ],
  'Weighted_Ball_Hyperextension': [
    'Połóż się brzuchem i biodrami na piłce. Nogi wyprostuj i oprzyj palce stóp szeroko o podłogę, najlepiej przy ścianie.',
    'Skrzyżuj ręce na klatce albo przytrzymaj przy niej talerz. Opuść tułów, otaczając nim piłkę.',
    'Unieś tułów, aż ciało utworzy prostą linię od głowy do pięt. Nie odchylaj się dalej do tyłu.',
    'Opuść się powoli. Zacznij bez obciążenia, bo piłka jest niestabilna.'
  ],
  'Isometric_Neck_Exercise_-_Front_And_Back': [
    'Usiądź albo stań prosto, z głową w naturalnej pozycji. Oprzyj obie dłonie o czoło.',
    'Naciskaj głową na dłonie, a dłońmi stawiaj opór, tak by głowa się nie ruszyła. Napięcie zwiększaj stopniowo i oddychaj spokojnie.',
    'Rozluźnij powoli. Potem spleć dłonie z tyłu głowy i tak samo naciskaj głową do tyłu.',
    'Nie szarp i nie napinaj na maksimum: wystarczy umiarkowany, równy opór.'
  ],
  'Isometric_Neck_Exercise_-_Sides': [
    'Usiądź albo stań prosto, z głową w naturalnej pozycji. Oprzyj lewą dłoń o lewy bok głowy, nad uchem.',
    'Naciskaj głową na dłoń, a dłonią stawiaj opór, tak by głowa się nie ruszyła. Barki zostają nisko.',
    'Rozluźnij powoli i powtórz z prawą dłonią po prawej stronie.',
    'Napięcie zwiększaj stopniowo i oddychaj spokojnie, bez szarpania.'
  ],
  'Lying_Face_Down_Plate_Neck_Resistance': [
    'Połóż się przodem na ławce tak, by głowa i szyja wystawały poza jej krawędź. Przytrzymaj obiema dłońmi lekki talerz z tyłu głowy, najlepiej na złożonym ręczniku.',
    'Opuść głowę powoli, zbliżając brodę do klatki.',
    'Unieś ją z powrotem do linii tułowia i nie odchylaj dalej.',
    'Ruch jest wolny i mały, a ciężar lekki. Zacznij bez obciążenia.'
  ],
  'Lying_Face_Up_Plate_Neck_Resistance': [
    'Połóż się na plecach na ławce tak, by głowa wystawała poza jej krawędź. Przytrzymaj obiema dłońmi lekki talerz na czole, najlepiej na złożonym ręczniku.',
    'Opuść głowę powoli trochę poniżej linii tułowia.',
    'Unieś ją, przyciągając brodę w stronę klatki, i zatrzymaj na moment.',
    'Ruch jest wolny i płynny, a ciężar lekki. Zacznij bez obciążenia.'
  ],
  'Seated_Head_Harness_Neck_Resistance': [
    'Usiądź na końcu ławki, stopy rozstaw szeroko. Załóż uprząż na głowę, gdy ciężar leży jeszcze na podłodze przed ławką.',
    'Wyprostuj plecy i pochyl tułów lekko w przód, tak by ciężar wisiał swobodnie między nogami. Dłonie oprzyj o kolana.',
    'Opuść głowę powoli, zbliżając brodę do klatki.',
    'Unieś ją z powrotem, aż spojrzysz przed siebie. Nie odchylaj jej mocno do tyłu i nie szarp.',
    'Zacznij od małego ciężaru. Po serii odłóż go na podłogę, zanim zdejmiesz uprząż.'
  ],
  'wide-grip-pull-up': [
    'Chwyć drążek nachwytem, wyraźnie szerzej niż barki. Zawiśnij na wyprostowanych rękach, ze stopami nad podłogą.',
    'Ściągnij łopatki w dół i podciągnij się, prowadząc łokcie w dół, po bokach tułowia, aż broda znajdzie się nad drążkiem.',
    'Opuść się powoli do pełnego zwisu, bez bujania.',
    'Jeśli czujesz dyskomfort w barkach, zwęź chwyt.'
  ],
  'negative-pull-up': [
    'Ustaw pod drążkiem stabilną skrzynię albo ławkę. Wejdź na nią i chwyć drążek nachwytem, trochę szerzej niż barki.',
    'Wejdź albo wyskocz do górnej pozycji: broda nad drążkiem, łokcie ugięte, łopatki ściągnięte w dół.',
    'Zdejmij stopy z podwyższenia i opuszczaj się jak najwolniej, aż ręce się wyprostują.',
    'Wróć na skrzynię i zacznij od góry. Skończ serię, gdy nie możesz już hamować opadania.'
  ],
  'machine-assisted-pull-up': [
    'Ustaw obciążenie: na tej maszynie większy ciężar oznacza większą pomoc. Chwyć uchwyty i uklęknij albo stań na platformie.',
    'Zacznij z wyprostowanymi rękami. Ściągnij łopatki w dół i podciągnij się, aż broda znajdzie się nad uchwytami.',
    'Opuść się powoli do wyprostowanych rąk.',
    'Schodź z platformy ostrożnie, trzymając się uchwytów: gdy z niej zejdziesz, szybko wraca w górę.'
  ],
  'ring-pull-up': [
    'Zawieś kółka na szerokość barków, tak wysoko, by zawisnąć na wyprostowanych rękach bez dotykania podłogi.',
    'Chwyć je i zawiśnij. Ściągnij łopatki w dół i podciągnij się, aż dłonie znajdą się przy barkach. Dłonie mogą po drodze obracać się do siebie.',
    'Opuść się powoli do pełnego zwisu.',
    'Trzymaj kółka blisko ciała i nie pozwól im rozjeżdżać się na boki.'
  ],
  'kipping-pull-up': [
    'Chwyć drążek nachwytem, trochę szerzej niż barki. Rozbujaj ciało z barków: na zmianę wypychaj klatkę w przód z nogami w tyle i zaokrąglaj plecy z nogami lekko z przodu.',
    'Gdy nogi wracają z tyłu do przodu, wypchnij mocno biodra w górę i dociągnij się rękami, aż broda znajdzie się nad drążkiem.',
    'Na górze odepchnij się lekko od drążka i wróć płynnie do bujania.',
    'Nogi trzymaj razem, a ruch prowadź z barków i bioder, nie z kolan. Najpierw opanuj zwykłe podciąganie.'
  ],
  'bar-muscle-up': [
    'Chwyć drążek nachwytem na szerokość barków i zawiśnij na wyprostowanych rękach.',
    'Podciągnij się dynamicznie i wysoko: do drążka ma dojść dolna część klatki, nie broda. Ciało odchyl lekko do tyłu.',
    'Gdy klatka dojdzie do drążka, przenieś barki szybko nad niego i obróć nadgarstki, tak by dłonie znalazły się na drążku od góry.',
    'Wypchnij się w górę, aż ręce się wyprostują.',
    'Opuść się pod kontrolą do zwisu. Zanim spróbujesz, opanuj podciąganie do klatki i pompki na poręczach.'
  ],
  'front-lever': [
    'Zawiśnij na drążku nachwytem, na szerokość barków. Ściągnij łopatki w dół i wyprostuj ręce.',
    'Najprostsza wersja: przyciągnij kolana do klatki i unieś biodra, aż plecy będą równolegle do podłogi. Utrzymaj tę pozycję na prostych rękach.',
    'Trudniejsze wersje to coraz bardziej wyprostowane nogi: jedna, obie w rozkroku, w końcu obie razem. Ciało tworzy wtedy prostą linię od barków do stóp.',
    'Skończ, gdy biodra opadają albo łokcie się uginają.'
  ],
  'neutral-grip-lat-pulldown': [
    'Załóż drążek z równoległymi uchwytami. Usiądź, dosuń wałki do ud i chwyć uchwyty dłońmi do siebie, mniej więcej na szerokość barków.',
    'Ściągnij drążek do górnej części klatki, prowadząc łokcie w dół, blisko tułowia. Tułów odchyl tylko lekko.',
    'Oddaj ciężar powoli, aż ręce się wyprostują.'
  ],
  'machine-lat-pulldown': [
    'Ustaw siedzisko tak, by dosięgnąć uchwytów nad głową na wyprostowanych rękach. Usiądź i dosuń wałki do ud.',
    'Ściągnij uchwyty w dół, prowadząc łokcie do boków tułowia, aż dłonie znajdą się na wysokości barków. Łopatki ściągnij w dół.',
    'Wróć powoli do wyprostowanych rąk, nie odkładając ciężaru do końca.',
    'Tułów zostaje prawie pionowo: nie odchylaj się, żeby pomóc.'
  ],
  'machine-pullover': [
    'Ustaw siedzisko tak, by barki były na wysokości osi obrotu maszyny. Usiądź, zapnij pas, jeśli jest, i oprzyj plecy.',
    'Oprzyj łokcie o poduszki i chwyć drążek nad głową. Jeśli maszyna ma pedał, przyciągnij nim ramię do pozycji wyjściowej.',
    'Naciskając łokciami na poduszki, przenieś ramię maszyny łukiem w dół, aż drążek znajdzie się przy brzuchu.',
    'Wróć powoli nad głowę, aż poczujesz rozciąganie po bokach pleców. Plecy zostają na oparciu.'
  ],
  'band-lat-pulldown': [
    'Zaczep gumę wysoko nad głową, na drążku albo w zaczepie na drzwiach. Sprawdź, czy trzyma.',
    'Uklęknij albo usiądź przodem do zaczepu i chwyć końce gumy na wyprostowanych rękach, tak by była już lekko napięta.',
    'Ściągnij dłonie do górnej części klatki, prowadząc łokcie w dół, do boków tułowia. Ściągnij łopatki.',
    'Wróć powoli do wyprostowanych rąk. Tułów się nie odchyla.'
  ],
  'band-straight-arm-pulldown': [
    'Zaczep gumę wysoko nad głową i sprawdź, czy trzyma. Chwyć ją obiema rękami i cofnij się, aż będzie lekko napięta.',
    'Pochyl lekko tułów z prostymi plecami. Ręce są prawie wyprostowane, na wysokości głowy.',
    'Ściągnij dłonie łukiem do ud, nie zginając łokci.',
    'Wróć powoli do wysokości barków. Tułów się nie rusza.'
  ],
  'pendlay-row': [
    'Stań nad sztangą leżącą na podłodze, stopy na szerokość bioder. Ugnij kolana, cofnij biodra i pochyl tułów prawie równolegle do podłogi.',
    'Chwyć sztangę nachwytem, trochę szerzej niż barki. Plecy trzymaj prosto, brzuch napnij.',
    'Przyciągnij sztangę dynamicznie do dolnej części klatki, prowadząc łokcie do tyłu. Tułów zostaje w miejscu.',
    'Odstaw ją na podłogę. Każde powtórzenie zaczyna się od leżącej sztangi.',
    'Gdy tułów unosi się, żeby pomóc, zmniejsz ciężar.'
  ],
  'wide-grip-seated-cable-row': [
    'Załóż długi drążek na wyciąg dolny. Usiądź, oprzyj stopy i lekko ugnij kolana. Chwyć drążek nachwytem, szerzej niż barki, i wyprostuj plecy.',
    'Przyciągnij drążek do dolnej części klatki, prowadząc łokcie na boki i do tyłu. Ściągnij łopatki.',
    'Oddaj ciężar powoli, aż ręce się wyprostują.',
    'Nie odchylaj się do tyłu przy ciągnięciu i nie zaokrąglaj pleców przy oddawaniu.'
  ],
  'one-arm-machine-row': [
    'Ustaw siedzisko i poduszkę tak jak do wiosłowania oburącz. Oprzyj klatkę i chwyć jeden uchwyt, a wolną ręką przytrzymaj się poduszki albo drugiego uchwytu.',
    'Przyciągnij uchwyt do boku tułowia, prowadząc łokieć do tyłu, i ściągnij łopatkę.',
    'Wróć powoli do wyprostowanej ręki, pozwalając łopatce wysunąć się w przód.',
    'Nie skręcaj tułowia za ręką: klatka zostaje na poduszce. Po serii zmień stronę.'
  ],
  'dumbbell-renegade-row': [
    'Ustaw dwie hantle na szerokość barków i oprzyj się na nich w podporze przodem. Stopy rozstaw szerzej niż biodra.',
    'Napnij brzuch i pośladki. Jedną hantlę dociśnij do podłogi, a drugą przyciągnij do biodra, prowadząc łokieć blisko ciała.',
    'Odstaw ją spokojnie i powtórz drugą ręką.',
    'Biodra nie skręcają się i nie kołyszą. Wybierz hantle sześciokątne, bo okrągłe mogą się odtoczyć.',
    'Gdy jest za ciężko, oprzyj kolana o podłogę.'
  ],
  'band-seated-row': [
    'Usiądź na podłodze z nogami przed sobą, kolana lekko ugnij. Zaczep środek gumy o stopy i chwyć jej końce.',
    'Wyprostuj plecy. Przyciągnij dłonie do boków brzucha, prowadząc łokcie do tyłu, i ściągnij łopatki.',
    'Wróć powoli do wyprostowanych rąk.',
    'Tułów zostaje pionowo. Upewnij się, że guma nie zsunie się ze stóp.'
  ],
  'band-bent-over-row': [
    'Stań na środku gumy, stopy na szerokość bioder. Ugnij lekko kolana, cofnij biodra i pochyl tułów z prostymi plecami.',
    'Chwyć końce gumy na wyprostowanych rękach, tak by była już lekko napięta.',
    'Przyciągnij dłonie do bioder, prowadząc łokcie do tyłu, i ściągnij łopatki.',
    'Wróć powoli do wyprostowanych rąk. Tułów zostaje w miejscu.'
  ],
  'underhand-inverted-row': [
    'Ustaw drążek na wysokości bioder. Chwyć go podchwytem na szerokość barków i zawiśnij pod nim, z piętami na podłodze i prostym ciałem.',
    'Podciągnij dolną część klatki do drążka, prowadząc łokcie blisko tułowia. Ściągnij łopatki.',
    'Opuść się powoli do wyprostowanych rąk. Biodra nie opadają.',
    'Im wyżej drążek, tym łatwiej. Możesz też ugiąć kolana i oprzeć całe stopy.'
  ],
  'table-inverted-row': [
    'Wybierz ciężki, stabilny stół i sprawdź, czy nie przechyla się, gdy ciągniesz za krawędź blatu.',
    'Połóż się pod nim, z klatką pod krawędzią. Chwyć krawędź blatu obiema rękami, na szerokość barków. Ciało jest proste, pięty oparte o podłogę.',
    'Podciągnij klatkę do blatu, ściągając łopatki.',
    'Opuść się powoli do wyprostowanych rąk. Łatwiej jest z ugiętymi kolanami i całymi stopami na podłodze.'
  ],
  'smith-machine-shrug': [
    'Ustaw sztangę na wysokości połowy ud. Stań blisko niej, chwyć nachwytem trochę szerzej niż barki i zwolnij haki.',
    'Stój prosto, na wyprostowanych rękach. Unieś barki prosto w górę i zatrzymaj na moment.',
    'Opuść je powoli. Nie zginaj łokci i nie krąż barkami.',
    'Na koniec zaczep haki z powrotem.'
  ],
  'trap-bar-shrug': [
    'Stań w środku sztangi, na szerokość bioder. Ugnij nogi, chwyć uchwyty po bokach i wstań z prostymi plecami.',
    'Stój prosto, z rękami wyprostowanymi wzdłuż tułowia. Unieś barki prosto w górę i zatrzymaj na moment.',
    'Opuść je powoli. Nie zginaj łokci i nie wysuwaj głowy w przód.',
    'Po serii odstaw sztangę, uginając nogi.'
  ],
  'incline-dumbbell-y-raise': [
    'Ustaw oparcie pod kątem około 30–45° i połóż się na nim przodem. Lekkie hantle zwisają na wyprostowanych rękach, dłonie skierowane do siebie.',
    'Unieś proste ręce skośnie w przód i na boki, kciukami do góry, tak by z tułowiem utworzyły literę Y. Zatrzymaj, gdy będą w linii z tułowiem.',
    'Opuść je powoli.',
    'Barki nie unoszą się do uszu, a klatka zostaje na oparciu. Weź dużo mniejszy ciężar niż do wznosów bokiem.'
  ],
  'prone-w-raise': [
    'Połóż się na brzuchu, z czołem tuż nad podłogą i wzrokiem w dół. Ugnij łokcie i ułóż ręce w kształt litery W: łokcie przy żebrach, dłonie na wysokości barków.',
    'Unieś ręce nad podłogę, ściągając łopatki do siebie i w dół. Dłonie są na równi z łokciami albo trochę wyżej.',
    'Zatrzymaj na moment i opuść ręce powoli.',
    'Nie odrywaj klatki wysoko i nie zadzieraj głowy. Barki zostają daleko od uszu.'
  ],
  'dumbbell-deadlift': [
    'Postaw hantle po zewnętrznej stronie stóp i stań na szerokość bioder. Ugnij kolana, cofnij biodra i chwyć hantle. Plecy wyprostuj.',
    'Napnij brzuch i odepchnij podłogę nogami. Hantle idą blisko nóg, a biodra i barki unoszą się razem.',
    'Wyprostuj się do końca, bez odchylania się do tyłu.',
    'Opuść hantle, najpierw cofając biodra, potem uginając kolana. Jeśli plecy zaokrąglają się, zanim hantle dotkną podłogi, kończ ruch wyżej.'
  ],
  'kettlebell-deadlift': [
    'Postaw kettlebell między stopami, na wysokości kostek. Stań trochę szerzej niż biodra.',
    'Cofnij biodra, ugnij kolana i chwyć uchwyt obiema rękami. Plecy wyprostuj, barki ściągnij w dół.',
    'Odepchnij podłogę nogami i wyprostuj biodra, aż staniesz prosto. Ręce zostają wyprostowane.',
    'Opuść odważnik tą samą drogą, cofając biodra, i odstaw go między stopami. Plecy nie zaokrąglają się.'
  ],
  'machine-back-extension': [
    'Usiądź, oprzyj stopy o podnóżek i ustaw wałek na górnej części pleców, na wysokości łopatek. Zapnij pas, jeśli jest.',
    'Skrzyżuj ręce na klatce. Zacznij z tułowiem pochylonym w przód.',
    'Odchyl tułów do tyłu, naciskając plecami na wałek, aż znajdzie się trochę za pionem. Plecy zostają proste.',
    'Wróć powoli. Ruch jest płynny, bez szarpania i bez odpychania się nogami.'
  ],

  // ---- shoulders, biceps and forearms --------------------------------------------------------------
  'Standing_Barbell_Press_Behind_Neck': [
    'Zdejmij sztangę ze stojaka na barki za szyją, jak do przysiadu. Chwyć ją wyraźnie szerzej niż barki i stań na szerokość bioder.',
    'Napnij brzuch i pośladki, a potem wypchnij sztangę prosto nad głowę, aż ręce się wyprostują.',
    'Opuść ją powoli za głowę, mniej więcej do wysokości uszu. Łokcie zostają pod sztangą.',
    'Schodź tylko tak nisko, jak barki pozwalają bez dyskomfortu. Weź mniejszy ciężar niż przy wyciskaniu sprzed głowy.'
  ],
  'Dumbbell_One-Arm_Shoulder_Press': [
    'Stań na szerokość bioder i unieś hantlę do barku, dłonią w przód. Drugą rękę oprzyj na biodrze.',
    'Napnij brzuch i pośladki, a potem wypchnij hantlę nad głowę, aż ręka się wyprostuje.',
    'Opuść ją powoli do barku. Nie przechylaj tułowia w bok. Po serii zmień stronę.'
  ],
  'Standing_Alternating_Dumbbell_Press': [
    'Stań na szerokość bioder i unieś hantle na wysokość barków, dłońmi w przód.',
    'Wypchnij jedną hantlę nad głowę, aż ręka się wyprostuje. Druga czeka przy barku.',
    'Opuść ją powoli i wypchnij drugą. Tułów nie przechyla się na boki.'
  ],
  'Standing_Palms-In_Dumbbell_Press': [
    'Stań na szerokość bioder i unieś hantle przed barki, dłońmi do siebie. Łokcie skieruj w przód.',
    'Napnij brzuch i wypchnij hantle prosto nad głowę, nie obracając dłoni.',
    'Opuść je powoli do barków. Nie odchylaj pleców.'
  ],
  'Shoulder_Press_-_With_Bands': [
    'Stań na środku gumy, stopami na szerokość bioder. Chwyć jej końce i unieś dłonie na wysokość barków, łokcie skieruj w dół.',
    'Napnij brzuch i wypchnij dłonie nad głowę, aż ręce się wyprostują.',
    'Opuść je powoli do barków, nie pozwalając gumie szarpnąć. Nie odchylaj pleców.'
  ],
  'Cable_Shoulder_Press': [
    'Ustaw oba bloczki na samym dole i stań pośrodku między nimi. Chwyć uchwyty i unieś je na wysokość barków, dłońmi w przód.',
    'Napnij brzuch i wypchnij uchwyty nad głowę, aż ręce się wyprostują.',
    'Opuść je powoli do barków. Nie odchylaj pleców.'
  ],
  'One-Arm_Kettlebell_Military_Press_To_The_Side': [
    'Zarzuć kettlebell na bark: kula opiera się o przedramię, nadgarstek jest prosty, a łokieć przy tułowiu.',
    'Napnij brzuch i pośladki, a potem wypchnij kettlebell nad głowę, aż ręka wyprostuje się przy uchu.',
    'Opuść go powoli tą samą drogą na bark. Nie przechylaj tułowia. Po serii zmień stronę.'
  ],
  'Two-Arm_Kettlebell_Military_Press': [
    'Zarzuć oba kettlebell na barki: kule opierają się o przedramiona, nadgarstki są proste, a łokcie przy tułowiu.',
    'Napnij brzuch i pośladki, a potem wypchnij oba ciężary nad głowę, aż ręce się wyprostują.',
    'Opuść je powoli na barki. Nie odchylaj pleców i nie pomagaj sobie nogami.'
  ],
  'One-Arm_Kettlebell_Push_Press': [
    'Zarzuć kettlebell na bark i stań na szerokość bioder. Kula opiera się o przedramię, łokieć jest przy tułowiu.',
    'Ugnij lekko kolana, trzymając tułów pionowo, i od razu mocno je wyprostuj.',
    'Wykorzystaj ten rozpęd i wypchnij kettlebell nad głowę, aż ręka się wyprostuje.',
    'Opuść go na bark, amortyzując nogami. Po serii zmień stronę.'
  ],
  'Clean_and_Press': [
    'Stań nad sztangą jak do martwego ciągu i chwyć ją nachwytem, trochę szerzej niż barki. Plecy trzymaj prosto.',
    'Podnieś ją płynnie do połowy ud, a potem gwałtownie wyprostuj biodra i nogi. Wejdź pod sztangę i przyjmij ją na barki, z wysokimi łokciami.',
    'Stań stabilnie, napnij brzuch i wypchnij sztangę nad głowę samymi rękami.',
    'Opuść ją na barki, potem na uda i na podłogę. To ćwiczenie techniczne: zacznij od małego ciężaru.'
  ],
  'Kettlebell_Thruster': [
    'Zarzuć dwa kettlebell na barki i stań trochę szerzej niż biodra. Łokcie trzymaj przy tułowiu.',
    'Zejdź do przysiadu z prostymi plecami. Kolana prowadź w linii stóp.',
    'Wstań dynamicznie i z tego rozpędu wypchnij ciężary nad głowę, aż ręce się wyprostują.',
    'Opuść je na barki i płynnie przejdź do kolejnego przysiadu.'
  ],
  'Kettlebell_Turkish_Get-Up_Lunge_style': [
    'Połóż się na plecach i wypchnij kettlebell nad bark na wyprostowanej ręce. Ugnij nogę po tej samej stronie i postaw stopę na podłodze, a drugą rękę i nogę odsuń skośnie w bok.',
    'Patrząc na ciężar, podeprzyj się na łokciu wolnej ręki, a potem na dłoni, aż usiądziesz.',
    'Unieś biodra, przełóż wyprostowaną nogę pod sobą i uklęknij na niej. Wyprostuj tułów, odrywając dłoń od podłogi.',
    'Wstań z klęku jak z wykroku. Ręka z ciężarem cały czas jest wyprostowana i pionowa.',
    'Wróć na podłogę tą samą drogą, krok po kroku. Zacznij od lekkiego ciężaru, a po serii zmień stronę.'
  ],
  'Kettlebell_Halo': [
    'Stań na szerokość bioder i chwyć kettlebell oburącz za boki uchwytu, kulą do góry, przed klatką.',
    'Napnij brzuch i pośladki, a potem poprowadź ciężar wokół głowy: obok jednego ucha, za karkiem i obok drugiego ucha, z powrotem przed klatkę.',
    'Łokcie trzymaj blisko głowy, a ciężar blisko ciała. Głowa i biodra się nie ruszają.',
    'Zmieniaj kierunek krążenia co powtórzenie albo po serii.'
  ],
  'One-Arm_Kettlebell_Snatch': [
    'Stań trochę szerzej niż biodra, z kettlebell przed sobą. Cofnij biodra i chwyć go jedną ręką, z prostymi plecami.',
    'Zamachnij nim między nogami, a potem mocno wypchnij biodra w przód i poprowadź ciężar blisko ciała w górę.',
    'Na wysokości głowy wsuń dłoń pod uchwyt i wyprostuj rękę nad głową, tak by kula miękko oparła się o przedramię.',
    'Opuść go łukiem między nogi i znów cofnij biodra. Zacznij od lekkiego ciężaru, a po serii zmień stronę.'
  ],
  'Car_Drivers': [
    'Stań prosto i chwyć talerz oburącz za boki. Unieś go przed siebie na wysokość barków, na prawie wyprostowanych rękach.',
    'Obróć talerz w jedną stronę jak kierownicę, aż jedna dłoń znajdzie się nad drugą.',
    'Wróć i obróć go w drugą stronę. Ręce zostają na wysokości barków, a tułów się nie odchyla.'
  ],
  'Cuban_Press': [
    'Stań prosto z lekkimi hantlami. Unieś łokcie w bok do wysokości barków, tak by przedramiona zwisały pionowo w dół.',
    'Nie ruszając łokci, obróć ramiona, aż przedramiona będą skierowane pionowo w górę.',
    'Z tej pozycji wypchnij hantle nad głowę.',
    'Wróć tą samą drogą: opuść hantle do kąta prostego w łokciach, obróć przedramiona w dół i opuść ręce.'
  ],
  'Front_Two-Dumbbell_Raise': [
    'Stań prosto z hantlami przed udami, dłońmi w stronę ud.',
    'Unieś obie ręce przed siebie do wysokości barków, z lekko ugiętymi łokciami.',
    'Opuść je powoli. Nie odchylaj się do tyłu i nie bujaj tułowiem.'
  ],
  'Front_Cable_Raise': [
    'Stań tyłem do wyciągu dolnego i chwyć uchwyt jedną ręką nachwytem. Linka biegnie obok biodra.',
    'Z lekko ugiętym łokciem unieś rękę przed siebie do wysokości barku.',
    'Opuść ją powoli, nie odkładając ciężaru. Tułów się nie odchyla. Po serii zmień stronę.'
  ],
  'One-Arm_Side_Laterals': [
    'Stań bokiem do słupka lub stojaka i przytrzymaj się go jedną ręką. Hantlę trzymaj w drugiej, przy udzie.',
    'Z lekko ugiętym łokciem unieś rękę w bok do wysokości barku. Ruch prowadzi łokieć, nie dłoń.',
    'Opuść ją powoli. Tułów się nie buja. Po serii zmień stronę.'
  ],
  'One-Arm_Incline_Lateral_Raise': [
    'Ustaw oparcie pod kątem około 30–45° i połóż się na nim bokiem. Hantlę trzymaj w górnej ręce, opuszczonej przed ciałem.',
    'Z lekko ugiętym łokciem unieś rękę w bok, aż będzie w jednej linii z barkami.',
    'Opuść ją powoli przed ciało. Tułów się nie obraca. Po serii zmień stronę.'
  ],
  'Lateral_Raise_-_With_Bands': [
    'Stań na środku gumy i chwyć jej końce, dłońmi do ud. Łokcie lekko ugnij.',
    'Unieś ręce na boki do wysokości barków. Ruch prowadzą łokcie, nie dłonie.',
    'Opuść je powoli, nie pozwalając gumie szarpnąć. Gdy jest za ciężko, stań na gumie jedną stopą albo weź cieńszą.'
  ],
  'Single_Dumbbell_Raise': [
    'Stań prosto i chwyć jedną hantlę oburącz, obejmując jej końce albo splatając dłonie na uchwycie. Trzymaj ją przed udami.',
    'Unieś ją przed siebie do wysokości barków, z lekko ugiętymi łokciami.',
    'Opuść ją powoli. Nie odchylaj się do tyłu.'
  ],
  'Bent_Over_Dumbbell_Rear_Delt_Raise_With_Head_On_Bench': [
    'Stań z hantlami, ugnij lekko kolana i pochyl tułów z prostymi plecami, prawie do poziomu. Ręce zwisają pod barkami, dłonie skierowane do siebie.',
    'Z lekko ugiętymi łokciami unieś ręce szerokim łukiem na boki do wysokości barków.',
    'Opuść je powoli. Tułów się nie podnosi i nie buja.',
    'Żeby unieruchomić tułów, możesz oprzeć czoło o oparcie ławki.'
  ],
  'Bent_Over_Low-Pulley_Side_Lateral': [
    'Stań bokiem do wyciągu dolnego i chwyć uchwyt dalszą ręką. Ugnij lekko kolana i pochyl tułów z prostymi plecami, a wolną dłoń oprzyj o udo.',
    'Z lekko ugiętym łokciem unieś rękę łukiem w bok do wysokości barku.',
    'Opuść ją powoli pod klatkę. Tułów się nie obraca. Po serii zmień stronę.'
  ],
  'Barbell_Rear_Delt_Row': [
    'Chwyć sztangę nachwytem, wyraźnie szerzej niż barki. Ugnij lekko kolana i pochyl tułów z prostymi plecami, prawie do poziomu.',
    'Przyciągnij sztangę do górnej części klatki, prowadząc łokcie szeroko na boki.',
    'Opuść ją powoli do wyprostowanych rąk. Tułów zostaje w miejscu. Wystarczy mniejszy ciężar niż w zwykłym wiosłowaniu.'
  ],
  'Back_Flyes_-_With_Bands': [
    'Zaczep gumę na wysokości klatki, na przykład o słupek stojaka. Chwyć jej końce i cofnij się, aż napnie się przy rękach wyciągniętych przed siebie.',
    'Z lekko ugiętymi łokciami odwiedź ręce na boki i do tyłu, na wysokości barków.',
    'Wróć powoli przed siebie. Barki nie unoszą się do uszu, a tułów się nie odchyla.'
  ],
  'Band_Pull_Apart': [
    'Stań prosto i chwyć gumę nachwytem, na szerokość barków. Unieś ręce przed siebie do wysokości barków.',
    'Rozciągnij gumę na boki, aż dotknie klatki. Ręce zostają prawie wyprostowane, a łopatki zbliżają się do siebie.',
    'Wróć powoli. Barki nie unoszą się do uszu, a plecy się nie wyginają.'
  ],
  'External_Rotation_with_Cable': [
    'Ustaw bloczek na wysokości łokcia i stań bokiem do wyciągu. Chwyć uchwyt dalszą ręką, z łokciem zgiętym pod kątem prostym i dłonią przed brzuchem.',
    'Trzymając łokieć przy tułowiu, obróć przedramię na zewnątrz, tak daleko, jak możesz bez odrywania łokcia.',
    'Wróć powoli przed brzuch. Między łokieć a tułów możesz włożyć zwinięty ręcznik, żeby łokieć zostawał w miejscu.',
    'Weź mały ciężar. Po serii zmień stronę.'
  ],
  'Cable_Internal_Rotation': [
    'Ustaw bloczek na wysokości łokcia i stań bokiem do wyciągu. Gdy bloczek jest tylko na dole, usiądź obok niego.',
    'Chwyć uchwyt bliższą ręką. Łokieć zegnij pod kątem prostym i trzymaj przy tułowiu, a przedramię skieruj w stronę wyciągu.',
    'Przyciągnij dłoń przed brzuch, obracając samo ramię. Łokieć się nie odrywa.',
    'Wróć powoli. Tułów się nie obraca. Weź mały ciężar, a po serii zmień stronę.'
  ],
  'External_Rotation_with_Band': [
    'Zaczep gumę na wysokości łokcia i stań do niej bokiem. Chwyć koniec dalszą ręką, z łokciem zgiętym pod kątem prostym i dłonią przed brzuchem.',
    'Trzymając łokieć przy tułowiu, obróć przedramię na zewnątrz, tak daleko, jak możesz bez odrywania łokcia.',
    'Wróć powoli przed brzuch. Po serii zmień stronę.'
  ],
  'Internal_Rotation_with_Band': [
    'Zaczep gumę na wysokości łokcia i stań do niej bokiem. Chwyć koniec bliższą ręką, z łokciem zgiętym pod kątem prostym i przedramieniem skierowanym w stronę zaczepu.',
    'Trzymając łokieć przy tułowiu, przyciągnij dłoń przed brzuch.',
    'Wróć powoli, nie pozwalając gumie szarpnąć. Tułów się nie obraca. Po serii zmień stronę.'
  ],
  'External_Rotation': [
    'Połóż się na boku, na ławce albo macie. Lekką hantlę trzymaj w górnej ręce, z łokciem przy boku zgiętym pod kątem prostym i przedramieniem przed brzuchem.',
    'Nie odrywając łokcia od boku, obróć przedramię w górę, tak wysoko, jak możesz bez obracania tułowia.',
    'Opuść hantlę powoli przed brzuch. Po serii zmień stronę.'
  ],
  'Alternate_Hammer_Curl': [
    'Stań prosto z hantlami po bokach, dłońmi do siebie.',
    'Zegnij jeden łokieć i unieś hantlę do barku, nie obracając dłoni. Łokieć zostaje przy tułowiu.',
    'Opuść ją powoli do wyprostowanej ręki i powtórz drugą ręką. Nie bujaj tułowiem.'
  ],
  'Cross_Body_Hammer_Curl': [
    'Stań prosto z hantlami po bokach, dłońmi do siebie.',
    'Zegnij jeden łokieć i poprowadź hantlę przed klatką w stronę przeciwnego barku, nie obracając dłoni.',
    'Opuść ją powoli tą samą drogą i powtórz drugą ręką. Łokieć zostaje przy tułowiu.'
  ],
  'Incline_Hammer_Curls': [
    'Ustaw oparcie pod kątem około 45–60° i usiądź, opierając plecy. Ręce zwisają swobodnie, dłonie skierowane do siebie.',
    'Zegnij łokcie i unieś hantle do barków, nie obracając dłoni. Ramiona zostają pionowo.',
    'Opuść je powoli do wyprostowanych rąk. Plecy i głowa zostają na oparciu.'
  ],
  'Seated_Dumbbell_Curl': [
    'Usiądź prosto na końcu ławki, z hantlami po bokach, dłońmi do siebie.',
    'Zegnij łokcie i unieś hantle do barków, po drodze obracając dłonie w górę. Łokcie zostają przy tułowiu.',
    'Opuść je powoli, obracając dłonie z powrotem do siebie. Nie odchylaj się do tyłu.'
  ],
  'One_Arm_Dumbbell_Preacher_Curl': [
    'Usiądź przy modlitewniku i oprzyj o niego całe ramię, z pachą przy górnej krawędzi. Hantlę trzymaj podchwytem.',
    'Zegnij łokieć i unieś hantlę w stronę barku, nie odrywając ramienia od oparcia.',
    'Opuść ją powoli, aż ręka prawie się wyprostuje. Po serii zmień stronę.'
  ],
  'Preacher_Hammer_Dumbbell_Curl': [
    'Usiądź przy modlitewniku i oprzyj o niego całe ramiona. Hantle trzymaj dłońmi do siebie.',
    'Zegnij łokcie i unieś hantle w stronę barków, nie obracając dłoni i nie odrywając ramion od oparcia.',
    'Opuść je powoli, aż ręce prawie się wyprostują.'
  ],
  'Cable_Preacher_Curl': [
    'Ustaw modlitewnik przodem do wyciągu dolnego. Usiądź, oprzyj o niego całe ramiona i chwyć drążek podchwytem.',
    'Zegnij łokcie i przyciągnij drążek w stronę barków, nie odrywając ramion od oparcia.',
    'Wróć powoli, aż ręce prawie się wyprostują. Linka cały czas jest napięta.'
  ],
  'Reverse_Barbell_Preacher_Curls': [
    'Usiądź przy modlitewniku i oprzyj o niego całe ramiona. Chwyć sztangę łamaną nachwytem, na szerokość barków.',
    'Zegnij łokcie i unieś sztangę w stronę barków. Nadgarstki trzymaj prosto.',
    'Opuść ją powoli, aż ręce prawie się wyprostują. Wystarczy mniejszy ciężar niż w podchwycie.'
  ],
  'Close-Grip_EZ_Bar_Curl': [
    'Stań prosto i chwyć sztangę łamaną podchwytem za wewnętrzne zagięcia, węziej niż barki.',
    'Zegnij łokcie i unieś sztangę do barków. Łokcie zostają przy tułowiu.',
    'Opuść ją powoli do wyprostowanych rąk. Nie bujaj tułowiem.'
  ],
  'Close-Grip_Standing_Barbell_Curl': [
    'Stań prosto i chwyć sztangę podchwytem, węziej niż barki.',
    'Zegnij łokcie i unieś sztangę do barków. Łokcie zostają przy tułowiu.',
    'Opuść ją powoli do wyprostowanych rąk. Jeśli czujesz dyskomfort w nadgarstkach, weź sztangę łamaną.'
  ],
  'Wide-Grip_Standing_Barbell_Curl': [
    'Stań prosto i chwyć sztangę podchwytem, wyraźnie szerzej niż barki.',
    'Zegnij łokcie i unieś sztangę do barków. Łokcie zostają przy tułowiu, nie uciekają na boki.',
    'Opuść ją powoli do wyprostowanych rąk. Nie bujaj tułowiem.'
  ],
  'Drag_Curl': [
    'Stań prosto i chwyć sztangę podchwytem, na szerokość barków. Sztanga dotyka ud.',
    'Unieś ją wzdłuż tułowia, cofając łokcie za plecy. Sztanga cały czas sunie blisko ciała.',
    'Zatrzymaj się na wysokości dolnej części klatki i opuść ją powoli tą samą drogą. Barki się nie unoszą.'
  ],
  'Standing_One-Arm_Cable_Curl': [
    'Stań przodem do wyciągu dolnego i chwyć uchwyt jedną ręką podchwytem. Cofnij się o krok, żeby linka była napięta.',
    'Zegnij łokieć i unieś uchwyt do barku. Łokieć zostaje przy tułowiu.',
    'Opuść go powoli do wyprostowanej ręki. Po serii zmień stronę.'
  ],
  'High_Cable_Curls': [
    'Ustaw oba bloczki trochę powyżej barków i stań pośrodku między nimi. Chwyć uchwyty podchwytem i rozłóż ręce na boki, na wysokości barków.',
    'Zegnij łokcie i przyciągnij dłonie w stronę uszu. Ramiona zostają w miejscu.',
    'Wróć powoli, aż ręce prawie się wyprostują. Łokcie nie opadają.'
  ],
  'Reverse_Cable_Curl': [
    'Stań przodem do wyciągu dolnego i chwyć drążek nachwytem, na szerokość barków.',
    'Zegnij łokcie i unieś drążek do barków. Nadgarstki trzymaj prosto, łokcie przy tułowiu.',
    'Opuść go powoli do wyprostowanych rąk.'
  ],
  'Standing_Dumbbell_Reverse_Curl': [
    'Stań prosto z hantlami przed udami, dłońmi do tyłu.',
    'Zegnij łokcie i unieś hantle do barków, grzbietami dłoni do góry. Nadgarstki trzymaj prosto, łokcie przy tułowiu.',
    'Opuść je powoli do wyprostowanych rąk. Wystarczy mniejszy ciężar niż w podchwycie.'
  ],
  'Dumbbell_Prone_Incline_Curl': [
    'Ustaw oparcie pod kątem około 45° i połóż się na nim przodem, z klatką przy górnej krawędzi. Ręce z hantlami zwisają pionowo, dłonie skierowane w przód.',
    'Zegnij łokcie i unieś hantle do barków. Ramiona zostają pionowo, nie cofają się.',
    'Opuść je powoli do wyprostowanych rąk.'
  ],
  'Standing_Concentration_Curl': [
    'Stań w lekkim rozkroku i pochyl tułów z prostymi plecami. Wolną dłoń oprzyj o udo, a ręka z hantlą zwisa pionowo pod barkiem.',
    'Zegnij łokieć i unieś hantlę w stronę barku. Ramię zostaje pionowo.',
    'Opuść ją powoli do wyprostowanej ręki. Po serii zmień stronę.'
  ],
  'Seated_Dumbbell_Palms-Up_Wrist_Curl': [
    'Usiądź na końcu ławki i oprzyj przedramiona na udach, dłońmi w górę. Nadgarstki wystają za kolana.',
    'Opuść hantle, odginając nadgarstki w dół, a potem unieś je tylko ruchem dłoni.',
    'Przedramiona zostają na udach. Weź mały ciężar.'
  ],
  'Seated_Dumbbell_Palms-Down_Wrist_Curl': [
    'Usiądź na końcu ławki i oprzyj przedramiona na udach, dłońmi w dół. Nadgarstki wystają za kolana.',
    'Opuść hantle, zginając nadgarstki, a potem unieś grzbiety dłoni w górę.',
    'Przedramiona zostają na udach. Weź mały ciężar.'
  ],
  'Standing_Palms-Up_Barbell_Behind_The_Back_Wrist_Curl': [
    'Stań prosto ze sztangą za plecami, na wyprostowanych rękach. Chwyć ją na szerokość barków, dłońmi do tyłu.',
    'Pozwól sztandze zsunąć się lekko w palce, a potem zamknij dłonie i zegnij nadgarstki, unosząc ją w górę i do tyłu.',
    'Opuść ją powoli. Ręce zostają wyprostowane, pracują tylko nadgarstki.'
  ],
  'Cable_Wrist_Curl': [
    'Ustaw ławkę przed wyciągiem dolnym. Usiądź, chwyć drążek podchwytem i oprzyj przedramiona na udach, tak by nadgarstki wystawały za kolana.',
    'Opuść drążek, odginając nadgarstki w dół, a potem unieś go tylko ruchem dłoni.',
    'Przedramiona zostają na udach, a linka cały czas jest napięta.'
  ],
  'Wrist_Roller': [
    'Stań prosto i chwyć wałek nachwytem. Unieś ręce przed siebie do wysokości barków, z linką całkiem rozwiniętą.',
    'Obracaj wałek na przemian jedną i drugą dłonią, nawijając linkę, aż ciężarek dojdzie do góry.',
    'Rozwiń linkę tak samo powoli, hamując ciężarek nadgarstkami.',
    'Gdy barki męczą się wcześniej niż przedramiona, opuść ręce niżej.'
  ],
  'Farmers_Walk': [
    'Stań między dwoma ciężarami: hantlami, kettlebell albo uchwytami do spaceru farmera. Ugnij nogi, chwyć je mocno i wstań z prostymi plecami.',
    'Idź krótkimi, równymi krokami. Barki trzymaj nisko i lekko cofnięte, a brzuch napięty.',
    'Po przejściu odcinka albo gdy chwyt słabnie, odstaw ciężary, uginając nogi. Nie garb się i nie przechylaj na boki.'
  ],
  'Plate_Pinch': [
    'Złóż dwa talerze gładkimi stronami na zewnątrz i postaw je przy nodze.',
    'Chwyć je jedną dłonią od góry: palce po jednej stronie, kciuk po drugiej. Wstań z prostymi plecami.',
    'Trzymaj talerze przy udzie na wyprostowanej ręce, ściskając je samymi palcami i kciukiem.',
    'Odstaw je, zanim zaczną się wysuwać, i zmień rękę. Stój tak, by talerze nie były nad stopami.'
  ],
  'pike-push-up': [
    'Oprzyj dłonie o podłogę trochę szerzej niż barki i unieś biodra wysoko, tak by ciało tworzyło odwróconą literę V. Nogi trzymaj proste na tyle, na ile możesz.',
    'Zegnij łokcie i opuść czubek głowy w stronę podłogi, trochę przed linię dłoni. Łokcie prowadź skośnie do tyłu.',
    'Odepchnij się do wyprostowanych rąk. Biodra cały czas zostają wysoko.',
    'Im bliżej dłoni postawisz stopy, tym trudniej.'
  ],
  'elevated-pike-push-up': [
    'Oprzyj palce stóp o stabilną ławkę lub skrzynię, a dłonie o podłogę, trochę szerzej niż barki.',
    'Przejdź dłońmi w stronę podwyższenia i unieś biodra, aż tułów będzie prawie pionowo.',
    'Zegnij łokcie i opuść czubek głowy w stronę podłogi, trochę przed linię dłoni.',
    'Odepchnij się do wyprostowanych rąk. Gdy jest za ciężko, wróć do wersji ze stopami na podłodze.'
  ],
  'wall-handstand-hold': [
    'Stań tyłem do ściany, oprzyj dłonie o podłogę na szerokość barków i wejdź stopami po ścianie.',
    'Przejdź dłońmi w stronę ściany, aż ciało będzie prawie pionowo, brzuchem do ściany.',
    'Wypychaj podłogę rękami i dociągnij barki do uszu. Napnij brzuch i pośladki, patrz między dłonie.',
    'Zejdź, zanim zabraknie sił: odejdź dłońmi od ściany i zejdź stopami na dół.'
  ],
  'landmine-press': [
    'Wsuń jeden koniec sztangi w uchwyt przy podłodze albo zaprzyj go w rogu sali. Drugi koniec unieś oburącz do barku i chwyć jedną ręką.',
    'Stań na szerokość bioder albo w lekkim wykroku i pochyl się nieznacznie w stronę sztangi. Łokieć trzymaj przy tułowiu.',
    'Wypchnij koniec sztangi w górę i w przód, aż ręka się wyprostuje.',
    'Opuść go powoli do barku. Tułów się nie skręca i nie odchyla. Po serii zmień stronę.'
  ],
  'half-kneeling-landmine-press': [
    'Zaprzyj jeden koniec sztangi przy podłodze i uklęknij przodem do niej na jednym kolanie. Drugi koniec trzymaj przy barku, w ręce po stronie kolana opartego o podłogę.',
    'Napnij brzuch i pośladek nogi, na której klęczysz. Łokieć trzymaj przy tułowiu.',
    'Wypchnij koniec sztangi w górę i w przód, aż ręka się wyprostuje.',
    'Opuść go powoli do barku. Biodra i tułów się nie skręcają. Po serii zmień stronę.'
  ],
  'barbell-z-press': [
    'Ustaw haki stojaka nisko, tak by w siadzie sztanga była na wysokości barków. Usiądź pod nią na podłodze, z wyprostowanymi, lekko rozstawionymi nogami.',
    'Chwyć sztangę trochę szerzej niż barki i zdejmij ją na górną część klatki. Usiądź prosto, z napiętym brzuchem.',
    'Wypchnij sztangę nad głowę, aż ręce się wyprostują. Tułów zostaje pionowo, nie odchyla się do tyłu.',
    'Opuść ją powoli na klatkę. Ustaw belki asekuracyjne i weź wyraźnie mniejszy ciężar niż na stojąco.'
  ],
  'dumbbell-z-press': [
    'Usiądź na podłodze z wyprostowanymi, lekko rozstawionymi nogami. Unieś hantle na wysokość barków.',
    'Usiądź prosto, napnij brzuch i wypchnij hantle nad głowę, aż ręce się wyprostują.',
    'Opuść je powoli do barków. Tułów zostaje pionowo, nie odchyla się do tyłu.',
    'Gdy trudno utrzymać proste plecy, usiądź na talerzu albo niskim podwyższeniu.'
  ],
  'dumbbell-push-press': [
    'Stań na szerokość bioder i unieś hantle do barków, dłońmi do siebie. Łokcie skieruj w przód.',
    'Ugnij lekko kolana, trzymając tułów pionowo, i od razu mocno je wyprostuj.',
    'Wykorzystaj ten rozpęd i wypchnij hantle nad głowę, aż ręce się wyprostują.',
    'Opuść je na barki, amortyzując nogami.'
  ],
  'barbell-thruster': [
    'Trzymaj sztangę na barkach przed szyją, chwytem trochę szerszym niż barki, z wysokimi łokciami. Stań trochę szerzej niż biodra.',
    'Zejdź do przysiadu z prostymi plecami. Kolana prowadź w linii stóp, łokcie nie opadają.',
    'Wstań dynamicznie i z tego rozpędu wypchnij sztangę nad głowę, aż ręce się wyprostują.',
    'Opuść ją na barki i płynnie przejdź do kolejnego przysiadu.'
  ],
  'dumbbell-snatch': [
    'Stań trochę szerzej niż biodra, z hantlą na podłodze między stopami. Cofnij biodra, ugnij kolana i chwyć ją jedną ręką nachwytem, z prostymi plecami.',
    'Wyprostuj gwałtownie nogi i biodra, prowadząc hantlę blisko ciała, z łokciem wysoko.',
    'Gdy hantla minie klatkę, wejdź pod nią lekkim ugięciem nóg i przyjmij ją nad głową na wyprostowanej ręce. Wstań.',
    'Opuść ją do barku, a potem na podłogę. Zacznij od lekkiego ciężaru, a po serii zmień stronę.'
  ],
  'kettlebell-clean-and-press': [
    'Stań trochę szerzej niż biodra, z kettlebell przed sobą. Cofnij biodra i chwyć go jedną ręką, z prostymi plecami.',
    'Zamachnij nim między nogami, a potem wypchnij biodra w przód i poprowadź ciężar blisko ciała na bark. Kula nie uderza, tylko miękko obchodzi nadgarstek i opiera się o przedramię.',
    'Stań stabilnie, napnij brzuch i wypchnij kettlebell nad głowę, aż ręka się wyprostuje.',
    'Opuść go na bark, a potem łukiem między nogi. Po serii zmień stronę.'
  ],
  'machine-lateral-raise': [
    'Ustaw siedzisko tak, by barki były na wysokości osi obrotu maszyny. Usiądź i oprzyj ramiona lub przedramiona o poduszki.',
    'Unieś łokcie na boki do wysokości barków. Naciskaj na poduszki ramionami, nie dłońmi.',
    'Wróć powoli, nie odkładając ciężaru do końca. Barki nie unoszą się do uszu.'
  ],
  'barbell-front-raise': [
    'Stań prosto i chwyć sztangę nachwytem, na szerokość barków. Trzymaj ją przed udami.',
    'Unieś ją przed siebie do wysokości barków, z lekko ugiętymi łokciami.',
    'Opuść ją powoli. Nie odchylaj się do tyłu. Gdy musisz się bujać, weź lżejszą sztangę.'
  ],
  'band-front-raise': [
    'Stań na środku gumy, stopami na szerokość bioder, i chwyć jej końce nachwytem przed udami.',
    'Unieś ręce przed siebie do wysokości barków, z lekko ugiętymi łokciami.',
    'Opuść je powoli, nie pozwalając gumie szarpnąć. Nie odchylaj się do tyłu.'
  ],
  'cable-y-raise': [
    'Ustaw oba bloczki na samym dole. Chwyć lewą linkę prawą dłonią, a prawą lewą, i cofnij się o krok, tak by linki krzyżowały się przed biodrami.',
    'Z prawie wyprostowanymi rękami unieś dłonie skośnie w górę i na boki, aż ręce i tułów utworzą literę Y.',
    'Opuść je powoli do skrzyżowania przed biodrami. Barki nie unoszą się do uszu, a plecy się nie wyginają.',
    'Weź mały ciężar: ręce są tu długą dźwignią.'
  ],
  'band-face-pull': [
    'Zaczep gumę na wysokości twarzy, na przykład o słupek stojaka. Chwyć ją oburącz nachwytem i cofnij się, aż się napnie.',
    'Przyciągnij dłonie do twarzy, rozchylając je na boki. Łokcie trzymaj wysoko.',
    'Wróć powoli do wyprostowanych rąk. Tułów się nie odchyla.'
  ],
  'trx-face-pull': [
    'Chwyć uchwyty TRX nachwytem i odchyl się do tyłu na wyprostowanych rękach. Ciało tworzy prostą linię od głowy do pięt.',
    'Przyciągnij się, prowadząc łokcie wysoko na boki, aż dłonie znajdą się po bokach twarzy.',
    'Wróć powoli do wyprostowanych rąk. Biodra nie opadają. Im dalej w przód postawisz stopy, tym trudniej.'
  ],
  'trx-reverse-fly': [
    'Chwyć uchwyty TRX dłońmi do siebie i odchyl się lekko do tyłu na wyprostowanych rękach. Ciało tworzy prostą linię.',
    'Z lekko ugiętymi łokciami rozłóż ręce szerokim łukiem na boki, aż tułów znajdzie się między dłońmi.',
    'Wróć powoli, z taśmami cały czas napiętymi. Biodra nie opadają i nie cofają się.',
    'Zacznij prawie na stojąco: im dalej w przód postawisz stopy, tym trudniej.'
  ],
  'bayesian-cable-curl': [
    'Stań tyłem do wyciągu dolnego i chwyć uchwyt jedną ręką podchwytem. Zrób krok w przód, tak by ręka była lekko cofnięta za tułów.',
    'Zegnij łokieć i unieś uchwyt w stronę barku. Łokieć nie wysuwa się przed tułów.',
    'Opuść powoli do wyprostowanej ręki, aż poczujesz rozciąganie w bicepsie. Po serii zmień stronę.'
  ],
  'band-biceps-curl': [
    'Stań na środku gumy, stopami na szerokość bioder, i chwyć jej końce podchwytem.',
    'Zegnij łokcie i unieś dłonie do barków. Łokcie zostają przy tułowiu.',
    'Opuść je powoli do wyprostowanych rąk, nie pozwalając gumie szarpnąć. Im szerzej stoisz na gumie, tym trudniej.'
  ],
  'trx-biceps-curl': [
    'Chwyć uchwyty TRX podchwytem i odchyl się do tyłu na wyprostowanych rękach. Ciało tworzy prostą linię.',
    'Zegnij łokcie i przyciągnij dłonie do skroni. Łokcie zostają na wysokości barków i nie opadają.',
    'Wróć powoli do wyprostowanych rąk. Biodra nie opadają. Im dalej w przód postawisz stopy, tym trudniej.'
  ],
  'ez-bar-reverse-curl': [
    'Stań prosto i chwyć sztangę łamaną nachwytem w miejscach zagięcia, na szerokość barków.',
    'Zegnij łokcie i unieś sztangę do barków. Nadgarstki trzymaj prosto, łokcie przy tułowiu.',
    'Opuść ją powoli do wyprostowanych rąk. Wystarczy mniejszy ciężar niż w podchwycie.'
  ],
  'dead-hang': [
    'Chwyć drążek nachwytem na szerokość barków, obejmując go kciukami.',
    'Zawiśnij na wyprostowanych rękach, ze stopami nad podłogą. Napnij lekko brzuch, żeby ciało się nie bujało.',
    'Wiś spokojnie i oddychaj. Barki mogą być rozluźnione albo lekko ściągnięte w dół.',
    'Zejdź, zanim chwyt puści. Gdy jest za ciężko, oprzyj palce stóp o skrzynię i odciąż ręce.'
  ],
  'hand-gripper': [
    'Ułóż ściskacz w dłoni: jedna rączka opiera się o nasadę kciuka, drugą obejmij czterema palcami.',
    'Ściśnij go, aż rączki się zetkną albo tak daleko, jak możesz.',
    'Otwórz dłoń powoli, hamując sprężynę. Po serii zmień rękę.'
  ],

  // ---- legs ----------------------------------------------------------------------------------------
  'Zercher_Squats': [
    'Ustaw sztangę na stojaku na wysokości między pasem a klatką. Ułóż ją w zgięciach łokci i złącz dłonie przed sobą.',
    'Zdejmij sztangę, cofnij się o krok i stań na szerokość barków lub trochę szerzej. Łokcie trzymaj przy tułowiu.',
    'Z napiętym brzuchem zejdź w dół, aż łokcie znajdą się między kolanami albo tuż nad udami. Plecy zostają proste.',
    'Odepchnij podłogę i wróć do góry. Gdy sztanga uwiera, owiń ją ręcznikiem albo załóż na nią piankę.'
  ],
  'Overhead_Squat': [
    'Chwyć sztangę szeroko, jak do rwania, i unieś ją nad głowę na wyprostowanych rękach. Stań na szerokość barków lub trochę szerzej.',
    'Zablokuj łokcie i przez cały ruch wypychaj sztangę w górę. Ma zostać nad środkiem stóp.',
    'Zejdź powoli w dół, z tułowiem możliwie pionowo. Kolana prowadź w stronę palców stóp.',
    'Odepchnij podłogę i wróć do góry. Zacznij od samego gryfu: gdy sztanga ucieka w przód, nie schodź głębiej.'
  ],
  'Wide_Stance_Barbell_Squat': [
    'Oprzyj sztangę na górnej części pleców i stań wyraźnie szerzej niż barki. Palce stóp skieruj na zewnątrz.',
    'Napnij brzuch i zejdź w dół, rozsuwając kolana w stronę palców stóp.',
    'Zejdź mniej więcej do poziomu ud, o ile plecy zostają proste, a całe stopy na podłodze.',
    'Odepchnij podłogę i wróć do góry. Kolana nie schodzą się do środka.'
  ],
  'Plie_Dumbbell_Squat': [
    'Stań wyraźnie szerzej niż barki, palce stóp skieruj na zewnątrz. Trzymaj hantlę oburącz za jeden koniec, w opuszczonych rękach.',
    'Zejdź w dół z wyprostowanymi plecami, rozsuwając kolana w stronę palców stóp. Hantla opuszcza się pionowo między nogami.',
    'Odepchnij podłogę całymi stopami i wróć do góry. Ręce tylko trzymają ciężar.',
    'Gdy hantla za wcześnie dotyka podłogi, stań na dwóch stabilnych podestach.'
  ],
  'Front_Squats_With_Two_Kettlebells': [
    'Zarzuć dwa kettlebell na barki: odważniki leżą na przedramionach i opierają się o ramiona, a nadgarstki są proste.',
    'Stań na szerokość barków, palce stóp lekko na zewnątrz. Łokcie trzymaj blisko tułowia i napnij brzuch.',
    'Zejdź w dół między kolana, z tułowiem możliwie pionowo. Pięty zostają na podłodze.',
    'Odepchnij podłogę i wróć do góry.'
  ],
  'Squats_-_With_Bands': [
    'Stań na gumie obiema stopami, na szerokość barków. Jej górną część unieś do barków i trzymaj przy nich dłonie.',
    'Z napiętym brzuchem zejdź mniej więcej do poziomu ud. Kolana prowadź w stronę palców stóp.',
    'Odepchnij podłogę i wróć do góry. Na górze guma ciągnie najmocniej, więc wracaj w dół powoli.'
  ],
  'Weighted_Squat': [
    'Zapnij na biodrach pas z zawieszonym obciążeniem i stań na dwóch stabilnych skrzyniach lub ławkach, tak by ciężar wisiał między nimi.',
    'Ustaw stopy na szerokość barków lub trochę szerzej, palce lekko na zewnątrz. Tułów trzymaj prosto.',
    'Zejdź powoli mniej więcej do poziomu ud. Ciężar opuszcza się między podwyższeniami i nie dotyka podłogi.',
    'Odepchnij się całymi stopami i wróć do góry.',
    'Na maszynie do tego przysiadu stajesz na platformie, a pas zapinasz do dźwigni.'
  ],
  'Freehand_Jump_Squat': [
    'Stań na szerokość barków, palce stóp lekko na zewnątrz.',
    'Zejdź do przysiadu, mniej więcej do poziomu ud, z prostymi plecami.',
    'Wybij się dynamicznie w górę, prostując biodra, kolana i stopy.',
    'Wyląduj miękko na przedniej części stóp, ugnij kolana i przejdź płynnie do następnego przysiadu. Kolana nie schodzą się do środka.'
  ],
  'One_Leg_Barbell_Squat': [
    'Zdejmij sztangę ze stojaka na górną część pleców i stań tyłem do ławki, mniej więcej krok przed nią.',
    'Oprzyj grzbiet jednej stopy na ławce za sobą. Ciężar ciała trzymaj na przedniej nodze.',
    'Opuść się pionowo, aż tylne kolano znajdzie się tuż nad podłogą. Przednie kolano prowadź w stronę palców stopy.',
    'Odepchnij się przednią nogą i wróć do góry. Po serii zmień nogę.',
    'Zacznij od lekkiej sztangi i ćwicz w klatce z podpórkami: tutaj trudno utrzymać równowagę.'
  ],
  'Smith_Single-Leg_Split_Squat': [
    'Ustaw ławkę mniej więcej krok za sztangą. Oprzyj sztangę na górnej części pleców i obróć ją, by zwolnić haki.',
    'Wysuń jedną stopę trochę przed sztangę, a grzbiet drugiej oprzyj na ławce za sobą.',
    'Opuść się powoli, aż tylne kolano znajdzie się tuż nad podłogą.',
    'Odepchnij się przednią nogą i wróć do góry. Po serii zaczep haki i zmień nogę.'
  ],
  'Suspended_Split_Squat': [
    'Ustaw uchwyty taśm mniej więcej na wysokości kolan. Stań tyłem do nich i włóż jedną stopę w pętlę za sobą.',
    'Odsuń przednią nogę na długość kroku. Ciężar ciała trzymaj na niej, tułów prosto.',
    'Opuść się, uginając przednie kolano, aż tylne znajdzie się tuż nad podłogą. Tylna noga cofa się razem z taśmą.',
    'Odepchnij się przednią nogą i wróć do góry. Po serii zmień nogę.'
  ],
  'Barbell_Step_Ups': [
    'Oprzyj sztangę na górnej części pleców i stań przed stabilnym podwyższeniem, nie wyższym niż do kolana. Postaw na nim całą stopę.',
    'Przenieś ciężar na tę nogę i wejdź na górę, jak najmniej odbijając się drugą. Tułów trzymaj prosto.',
    'Zejdź powoli, pod kontrolą. Zmień nogę po powtórzeniu albo po serii.',
    'Zacznij od lekkiej sztangi: ze sztangą na plecach trudniej złapać równowagę.'
  ],
  'Single-Leg_Leg_Extension': [
    'Ustaw oparcie tak, by kolana były w osi obrotu maszyny, a wałek tuż nad stopami. Chwyć uchwyty przy siedzisku.',
    'Wyprostuj jedną nogę i zatrzymaj na moment. Druga zostaje ugięta, poza wałkiem.',
    'Opuść powoli, nie odkładając ciężaru do końca. Po serii zmień nogę.'
  ],
  'Floor_Glute-Ham_Raise': [
    'Uklęknij na miękkiej podkładce i zablokuj pięty pod czymś stabilnym albo poproś kogoś, by je przytrzymał.',
    'Ustaw tułów i uda w jednej linii, napnij brzuch i pośladki. Ręce trzymaj przed klatką.',
    'Opuszczaj się powoli w przód, zginając się tylko w kolanach. Biodra nie cofają się.',
    'Gdy nie możesz już hamować, oprzyj dłonie o podłogę, odepchnij się lekko i wróć do klęku siłą tylnej części ud.'
  ],
  'Ball_Leg_Curl': [
    'Połóż się na plecach, pięty i łydki oprzyj na piłce, ręce ułóż na podłodze po bokach.',
    'Unieś biodra, aż ciało utworzy prostą linię od barków do pięt.',
    'Zegnij kolana i przyciągnij piłkę piętami w stronę pośladków. Biodra zostają w górze.',
    'Wyprostuj nogi powoli, nie opuszczając bioder między powtórzeniami.'
  ],
  'Seated_Band_Hamstring_Curl': [
    'Zaczep gumę nisko o coś stabilnego i ustaw naprzeciw ławkę lub krzesło. Usiądź i załóż gumę za pięty, nogi wyprostuj przed sobą.',
    'Zegnij kolana i przyciągnij pięty pod siedzisko. Uda zostają na miejscu.',
    'Wróć powoli do prawie wyprostowanych nóg, cały czas z napiętą gumą.'
  ],
  'Platform_Hamstring_Slides': [
    'Połóż się na plecach na gładkiej podłodze. Pod pięty włóż ręcznik albo ślizgi, nogi wyprostuj.',
    'Dociśnij pięty do podłogi i unieś lekko biodra.',
    'Przyciągnij pięty w stronę pośladków, sunąc nimi po podłodze. Biodra zostają w górze.',
    'Wysuń nogi powoli z powrotem. Gdy jest za ciężko, wysuwaj je powoli, a wracaj już z biodrami na podłodze.'
  ],
  'Band_Good_Morning': [
    'Stań na gumie obiema stopami, na szerokość bioder. Pochyl się i przełóż drugi koniec pętli przez głowę, na górną część pleców, nie na szyję.',
    'Chwyć gumę przy barkach, lekko ugnij kolana i wyprostuj plecy.',
    'Wyprostuj się, wypychając biodra w przód, aż staniesz prosto.',
    'Wróć do skłonu, cofając biodra, aż poczujesz rozciąganie z tyłu ud. Plecy nie zaokrąglają się.'
  ],
  'Reverse_Hyperextension': [
    'Połóż się przodem na poduszce tak, by biodra były tuż za jej krawędzią, a nogi zwisały. Chwyć uchwyty i załóż pas lub wałek maszyny nad piętami.',
    'Unieś proste nogi do tyłu, mniej więcej do linii tułowia, napinając pośladki i tył ud.',
    'Opuść je powoli, pozwalając im przejść pod poduszkę.',
    'Nie wyrzucaj nóg zamachem i nie unoś ich wyżej niż tułów: dolna część pleców nie powinna się wyginać.'
  ],
  'Smith_Machine_Stiff-Legged_Deadlift': [
    'Ustaw sztangę mniej więcej w połowie ud. Chwyć ją nachwytem na szerokość barków, obróć, by zwolnić haki, i stań prosto.',
    'Stań na szerokość bioder, tak by sztanga schodziła tuż przy nogach. Nogi trzymaj prawie wyprostowane.',
    'Pochyl się z prostymi plecami i opuść sztangę, aż poczujesz rozciąganie z tyłu ud.',
    'Wróć do pozycji stojącej, prostując biodra. Na koniec zaczep haki.'
  ],
  'Kettlebell_One-Legged_Deadlift': [
    'Stań na jednej nodze, z kolanem lekko ugiętym. Kettlebell trzymaj w jednej ręce, zwykle po stronie nogi, która pójdzie do tyłu.',
    'Pochyl tułów z prostymi plecami, cofając biodra, a wolną nogę unieś do tyłu w jednej linii z tułowiem.',
    'Opuść ciężar blisko nogi, na której stoisz, aż poczujesz rozciąganie z tyłu uda. Biodra zostają równolegle do podłogi.',
    'Wróć do pozycji stojącej, wypychając biodra w przód. Po serii zmień stronę.'
  ],
  'Clean': [
    'Stań na szerokość bioder, ze sztangą nad środkiem stóp. Chwyć ją nachwytem tuż obok nóg, opuść biodra i wyprostuj plecy. Barki są lekko przed sztangą.',
    'Podnieś sztangę nogami ponad kolana, nie zmieniając pochylenia pleców. Ręce zostają proste.',
    'Wyprostuj dynamicznie biodra, kolana i stopy i wzrusz barkami. Sztanga idzie blisko ciała.',
    'Wejdź szybko pod sztangę do przysiadu i przyjmij ją na barki, z łokciami wysoko z przodu.',
    'Wstań z przysiadu. To ćwiczenie techniczne: zacznij od pustej sztangi, najlepiej pod okiem trenera.'
  ],
  'Hang_Clean': [
    'Stań prosto ze sztangą przed udami, chwyconą nachwytem trochę szerzej niż barki. Stopy ustaw na szerokość bioder.',
    'Ugnij lekko kolana i cofnij biodra, aż sztanga zsunie się tuż nad kolana. Plecy zostają proste, ręce wyprostowane.',
    'Wyprostuj dynamicznie biodra, kolana i stopy i wzrusz barkami. Sztanga idzie blisko ciała.',
    'Wejdź pod sztangę do przysiadu i przyjmij ją na barki, z łokciami wysoko z przodu.',
    'Wstań i opuść sztangę z powrotem na uda.'
  ],
  'Clean_Pull': [
    'Ustaw się jak do zarzutu: stopy na szerokość bioder, chwyt nachwytem tuż obok nóg, biodra nisko, plecy proste.',
    'Podnieś sztangę nogami ponad kolana, nie zmieniając pochylenia pleców. Ręce zostają proste.',
    'Wyprostuj dynamicznie biodra, kolana i stopy i wzrusz barkami. Łokcie uginają się dopiero na samym końcu, na boki.',
    'Nie wchodź pod sztangę. Opuść ją pod kontrolą na podłogę i ustaw się od nowa.'
  ],
  'Power_Snatch': [
    'Stań na szerokość bioder, ze sztangą nad środkiem stóp. Chwyć ją szeroko nachwytem, opuść biodra i wyprostuj plecy.',
    'Podnieś sztangę nogami ponad kolana, nie zmieniając pochylenia pleców. Ręce zostają proste.',
    'Wyprostuj dynamicznie biodra, kolana i stopy i wzrusz barkami. Sztanga idzie blisko ciała, łokcie w górę i na boki.',
    'Wejdź pod sztangę tylko do płytkiego przysiadu i złap ją nad głową na wyprostowanych rękach.',
    'Wstań, a potem opuść sztangę pod kontrolą. To ćwiczenie techniczne: zacznij od pustej sztangi, najlepiej pod okiem trenera.'
  ],
  'Hang_Snatch': [
    'Stań prosto ze sztangą przed biodrami, chwyconą szeroko nachwytem. Stopy ustaw na szerokość bioder.',
    'Ugnij lekko kolana i cofnij biodra, aż sztanga zsunie się tuż nad kolana. Plecy zostają proste, ręce wyprostowane.',
    'Wyprostuj dynamicznie biodra, kolana i stopy i wzrusz barkami. Sztanga idzie blisko ciała.',
    'Wejdź pod sztangę do przysiadu i złap ją nad głową na wyprostowanych rękach.',
    'Wstań ze sztangą nad głową, a potem opuść ją pod kontrolą.'
  ],
  'Snatch_Deadlift': [
    'Stań na szerokość bioder, ze sztangą nad środkiem stóp. Chwyć ją szeroko nachwytem, jak do rwania.',
    'Opuść biodra, wyprostuj plecy i napnij brzuch. Przez szeroki chwyt zaczynasz niżej niż w zwykłym martwym ciągu.',
    'Odepchnij podłogę nogami. Sztanga idzie blisko goleni i ud, a plecy nie zmieniają pochylenia, dopóki nie minie kolan.',
    'Wyprostuj się do końca, a potem opuść sztangę tą samą drogą.'
  ],
  'Split_Jerk': [
    'Oprzyj sztangę z przodu, na barkach, z łokciami lekko przed nią. Stań na szerokość bioder.',
    'Ugnij płytko kolana, z tułowiem pionowo, i od razu wybij sztangę nogami w górę.',
    'Gdy sztanga leci, wejdź pod nią w nożyce: jedna stopa w przód, druga w tył. Złap sztangę nad głową na wyprostowanych rękach.',
    'Ustabilizuj ją, cofnij przednią stopę o pół kroku, a potem dostaw tylną.',
    'Opuść sztangę pod kontrolą na barki. To ćwiczenie techniczne: zacznij od pustej sztangi, najlepiej pod okiem trenera.'
  ],
  'Power_Jerk': [
    'Oprzyj sztangę z przodu, na barkach, z łokciami lekko przed nią. Stań na szerokość bioder.',
    'Ugnij płytko kolana, z tułowiem pionowo, i od razu wybij sztangę nogami w górę.',
    'Gdy sztanga leci, rozstaw stopy trochę szerzej i wejdź pod nią w płytki przysiad. Złap ją nad głową na wyprostowanych rękach.',
    'Wyprostuj nogi, ustabilizuj sztangę i opuść ją pod kontrolą na barki.'
  ],
  'Dumbbell_Clean': [
    'Stań na szerokość bioder z hantlami po bokach. Cofnij biodra i ugnij kolana, opuszczając hantle obok goleni. Plecy zostają proste.',
    'Wyprostuj dynamicznie biodra i kolana, jak do wyskoku. Ręce zostają proste, dopóki pracują nogi.',
    'Podciągnij hantle blisko ciała i wejdź pod nie w przysiad, obracając łokcie w przód. Hantle lądują na barkach.',
    'Wstań, a potem opuść hantle pod kontrolą.'
  ],
  'One-Arm_Kettlebell_Clean': [
    'Stań trochę szerzej niż biodra, z kettlebell na podłodze między stopami. Cofnij biodra, ugnij kolana i chwyć uchwyt jedną ręką. Plecy zostają proste.',
    'Wyprostuj dynamicznie biodra i kolana, prowadząc odważnik blisko ciała. Łokieć trzymaj przy tułowiu.',
    'Wsuń dłoń głębiej w uchwyt, tak by odważnik okręcił się wokół przedramienia, zamiast w nie uderzyć.',
    'Zatrzymaj go przy barku: leży na przedramieniu, nadgarstek jest prosty. Opuść tą samą drogą i po serii zmień rękę.'
  ],
  'Standing_Barbell_Calf_Raise': [
    'Oprzyj sztangę na górnej części pleców i stań na szerokość bioder. Możesz stanąć przednią częścią stóp na stabilnym podeście.',
    'Wespnij się na palce najwyżej, jak możesz, i zatrzymaj na moment. Kolana zostają prawie proste.',
    'Opuść pięty powoli. Ćwicz przy stojaku albo w klatce: na palcach łatwo stracić równowagę.'
  ],
  'Smith_Machine_Calf_Raise': [
    'Połóż pod sztangą stabilny podest. Stań na nim przednią częścią stóp, oprzyj sztangę na górnej części pleców i obróć ją, by zwolnić haki.',
    'Wespnij się na palce najwyżej, jak możesz, i zatrzymaj na moment. Kolana zostają prawie proste.',
    'Opuść pięty powoli, aż poczujesz rozciąganie w łydkach. Na koniec zaczep haki.'
  ],
  'Barbell_Seated_Calf_Raise': [
    'Usiądź na ławce, a przednią część stóp oprzyj na stabilnym podeście przed nią.',
    'Ułóż sztangę na udach tuż nad kolanami, najlepiej na podkładce, i przytrzymaj ją dłońmi.',
    'Unieś pięty najwyżej, jak możesz, i zatrzymaj na moment.',
    'Opuść je powoli, aż poczujesz rozciąganie w łydkach.'
  ],
  'Dumbbell_Seated_One-Leg_Calf_Raise': [
    'Usiądź na ławce i oprzyj przednią część jednej stopy na stabilnym podeście. Hantlę postaw pionowo na udzie tuż nad kolanem i przytrzymaj ręką.',
    'Unieś piętę najwyżej, jak możesz, i zatrzymaj na moment.',
    'Opuść ją powoli, aż poczujesz rozciąganie w łydce. Po serii zmień nogę.'
  ],
  'Donkey_Calf_Raises': [
    'Stań przednią częścią stóp na podeście maszyny, pięty wystają za krawędź. Pochyl tułów, oprzyj przedramiona, a poduszkę ustaw na dolnej części pleców, tuż nad biodrami.',
    'Wespnij się na palce najwyżej, jak możesz, i zatrzymaj na moment. Kolana zostają prawie proste.',
    'Opuść pięty powoli, aż poczujesz rozciąganie w łydkach.',
    'Bez maszyny oprzyj ręce o ławkę i zawieś obciążenie na pasie przy biodrach.'
  ],
  'Calf_Raises_-_With_Bands': [
    'Stań na gumie przednią częścią stóp, na szerokość bioder. Jej górną część unieś do barków i trzymaj przy nich dłonie.',
    'Wespnij się na palce najwyżej, jak możesz, i zatrzymaj na moment.',
    'Opuść pięty powoli. Ręce i kolana się nie ruszają.'
  ],
  'Cable_Hip_Adduction': [
    'Zapnij opaskę wyciągu dolnego na kostce nogi bliższej maszynie. Stań bokiem, odsuń się o krok i chwyć się czegoś stabilnego.',
    'Stań na nodze dalszej od wyciągu. Noga z opaską jest odsunięta w bok, w stronę bloczka.',
    'Przyciągnij ją do nogi, na której stoisz, i lekko przed nią. Tułów i biodra się nie ruszają.',
    'Wróć powoli w stronę wyciągu. Po serii zmień nogę.'
  ],
  'Band_Hip_Adductions': [
    'Zaczep gumę nisko o coś stabilnego i załóż ją na kostkę nogi bliższej zaczepu. Stań bokiem i odsuń się, aż guma się napnie.',
    'Stań na dalszej nodze. W razie potrzeby przytrzymaj się ściany lub krzesła.',
    'Przyciągnij nogę z gumą do nogi, na której stoisz, i lekko przed nią. Kolano zostaje proste, tułów pionowo.',
    'Wróć powoli. Po serii zmień nogę.'
  ],
  'bulgarian-split-squat': [
    'Stań tyłem do ławki, mniej więcej krok przed nią, i oprzyj grzbiet jednej stopy na ławce za sobą.',
    'Trzymaj tułów prosto albo lekko pochylony, a ciężar ciała na przedniej nodze.',
    'Opuść się pionowo, aż tylne kolano znajdzie się tuż nad podłogą. Przednie kolano prowadź w stronę palców stopy.',
    'Odepchnij się przednią nogą i wróć do góry. Po serii zmień nogę.'
  ],
  'bodyweight-split-squat': [
    'Stań w wykroku: jedna stopa z przodu, druga z tyłu na palcach, obie na szerokość bioder.',
    'Opuść się pionowo, uginając oba kolana, aż tylne znajdzie się tuż nad podłogą. Tułów trzymaj prosto.',
    'Odepchnij się głównie przednią nogą i wróć do góry. Stopy nie zmieniają miejsca.',
    'Po serii zmień nogę z przodu.'
  ],
  'dumbbell-static-split-squat': [
    'Stań w wykroku z hantlami po bokach: jedna stopa z przodu, druga z tyłu na palcach, obie na podłodze.',
    'Opuść się pionowo, uginając oba kolana, aż tylne znajdzie się tuż nad podłogą. Tułów trzymaj prosto.',
    'Odepchnij się głównie przednią nogą i wróć do góry. Stopy nie zmieniają miejsca.',
    'Po serii zmień nogę z przodu.'
  ],
  'bodyweight-lunge': [
    'Stań prosto, stopy na szerokość bioder, ręce na biodrach albo przed sobą.',
    'Zrób długi krok w przód i opuść się, aż tylne kolano znajdzie się tuż nad podłogą. Przednie kolano prowadź w stronę palców stopy.',
    'Odepchnij się przednią nogą i wróć do pozycji stojącej. Potem druga noga.'
  ],
  'bodyweight-reverse-lunge': [
    'Stań prosto, stopy na szerokość bioder, ręce na biodrach albo przed sobą.',
    'Zrób długi krok do tyłu i opuść się, aż tylne kolano znajdzie się tuż nad podłogą. Tułów trzymaj prosto.',
    'Odepchnij się przednią nogą i wróć do pozycji stojącej. Potem druga noga.'
  ],
  'barbell-reverse-lunge': [
    'Stań prosto ze sztangą na górnej części pleców, stopy na szerokość bioder.',
    'Zrób długi krok do tyłu i opuść się, aż tylne kolano znajdzie się tuż nad podłogą. Tułów trzymaj prosto.',
    'Odepchnij się przednią nogą i wróć do pozycji stojącej. Potem druga noga.'
  ],
  'smith-machine-reverse-lunge': [
    'Oprzyj sztangę na górnej części pleców, stopy ustaw pod nią albo lekko przed nią. Obróć sztangę, by zwolnić haki.',
    'Zrób krok do tyłu jedną nogą i opuść się, aż tylne kolano znajdzie się tuż nad podłogą.',
    'Odepchnij się przednią nogą i dostaw tylną. Rób całą serię na jedną nogę albo zmieniaj je na przemian.',
    'Na koniec zaczep haki.'
  ],
  'dumbbell-walking-lunge': [
    'Stań prosto z hantlami po bokach. Przygotuj sobie miejsce na kilka kroków.',
    'Zrób długi krok w przód i opuść się, aż tylne kolano znajdzie się tuż nad podłogą.',
    'Odepchnij się i od razu przejdź do kroku drugą nogą. Tułów trzymaj prosto, hantle wiszą spokojnie.'
  ],
  'lateral-lunge': [
    'Stań prosto, stopy na szerokość bioder.',
    'Zrób szeroki krok w bok. Cofnij biodra i ugnij nogę, którą stawiasz, a druga zostaje prosta, z całą stopą na podłodze.',
    'Kolano prowadź w stronę palców stopy, plecy trzymaj proste.',
    'Odepchnij się ugiętą nogą i wróć do pozycji stojącej. Potem w drugą stronę.',
    'Z obciążeniem trzymaj hantlę lub kettlebell oburącz przy klatce.'
  ],
  'cossack-squat': [
    'Stań w szerokim rozkroku, palce stóp lekko na zewnątrz. Ręce wyciągnij przed siebie dla równowagi.',
    'Przenieś ciężar na jedną nogę i zejdź na niej nisko, z piętą na podłodze. Druga noga zostaje prosta, a jej palce mogą się unieść.',
    'Tułów trzymaj możliwie prosto. Schodź tak głęboko, jak pozwalają biodra i kostki.',
    'Odepchnij się, wróć do rozkroku i zejdź na drugą nogę.'
  ],
  'bodyweight-sumo-squat': [
    'Stań wyraźnie szerzej niż barki, palce stóp skieruj na zewnątrz. Ręce złącz przed klatką.',
    'Zejdź w dół z wyprostowanymi plecami, rozsuwając kolana w stronę palców stóp.',
    'Zejdź mniej więcej do poziomu ud. Pięty zostają na podłodze.',
    'Odepchnij podłogę i wróć do góry. Kolana nie schodzą się do środka.'
  ],
  'pistol-squat': [
    'Stań na jednej nodze, drugą wyprostuj przed sobą nad podłogą. Ręce wyciągnij w przód dla równowagi.',
    'Cofnij biodra i zejdź powoli jak najniżej. Pięta zostaje na podłodze, a kolano idzie w stronę palców stopy.',
    'Odepchnij podłogę całą stopą i wróć do góry, nie dotykając podłogi drugą nogą.',
    'Gdy jest za ciężko, siadaj na ławce albo przytrzymaj się czegoś stabilnego.'
  ],
  'sissy-squat': [
    'Stań na szerokość bioder i przytrzymaj się jedną ręką czegoś stabilnego.',
    'Wespnij się na palce i wypchnij kolana w przód, jednocześnie odchylając tułów do tyłu. Kolana, biodra i barki zostają w jednej linii.',
    'Opuść się tak nisko, jak możesz to kontrolować, aż poczujesz rozciąganie z przodu ud.',
    'Wróć do góry, prostując kolana. Nie zginaj się w biodrach.'
  ],
  'reverse-nordic-curl': [
    'Uklęknij na miękkiej podkładce, kolana na szerokość bioder, grzbiety stóp na podłodze. Tułów i uda ustaw w jednej linii.',
    'Napnij brzuch i pośladki i odchylaj się powoli do tyłu, zginając się tylko w kolanach.',
    'Zatrzymaj się tam, gdzie jeszcze kontrolujesz ruch i czujesz rozciąganie z przodu ud.',
    'Wróć do klęku siłą ud, bez zginania się w biodrach. Zakres zwiększaj stopniowo.'
  ],
  'wall-sit': [
    'Oprzyj plecy o ścianę i wysuń stopy przed siebie, na szerokość bioder.',
    'Zsuń się w dół, aż uda będą mniej więcej równolegle do podłogi, a kolana nad kostkami.',
    'Dociśnij plecy do ściany i wytrzymaj. Rąk nie opieraj o uda.',
    'Na koniec wstań, przesuwając plecy po ścianie w górę. Łatwiej jest, gdy zatrzymasz się wyżej.'
  ],
  'bodyweight-step-up': [
    'Stań przed stabilną skrzynią lub ławką i postaw na niej całą stopę.',
    'Przenieś ciężar na tę nogę i wejdź na górę, jak najmniej odbijając się drugą.',
    'Wyprostuj się na górze, a potem zejdź powoli tą samą drogą.',
    'Zmień nogę po powtórzeniu albo po serii. Im wyższe podwyższenie, tym trudniej.'
  ],
  'single-leg-press': [
    'Oprzyj plecy i biodra, a jedną stopę ustaw na środku platformy. Drugą postaw na podłodze albo trzymaj ugiętą z boku.',
    'Zwolnij blokadę i opuść platformę powoli, uginając kolano. Zatrzymaj się, zanim biodro oderwie się od oparcia.',
    'Wypchnij platformę całą stopą. Kolano prowadź w stronę palców stopy i nie blokuj go gwałtownie na górze.',
    'Zacznij od mniej niż połowy ciężaru, którego używasz na dwie nogi. Po serii zaciągnij blokadę i zmień nogę.'
  ],
  'horizontal-leg-press': [
    'Ustaw siedzisko tak, by na początku kolana były ugięte mniej więcej pod kątem prostym. Oprzyj plecy, a stopy ustaw na platformie na szerokość barków.',
    'Odepchnij się całymi stopami, aż nogi prawie się wyprostują. Zależnie od maszyny odsuwa się platforma albo siedzisko.',
    'Wróć powoli, nie odkładając ciężaru do końca. Biodra i plecy zostają na oparciu.'
  ],
  'low-bar-squat': [
    'Ułóż sztangę niżej niż zwykle: na tylnej części barków, tuż pod grzebieniami łopatek. Chwyć ją ciasno i ściągnij łopatki.',
    'Zdejmij sztangę, cofnij się i stań trochę szerzej niż barki, palce stóp na zewnątrz.',
    'Napnij brzuch, cofnij biodra i zejdź w dół. Tułów pochyla się bardziej niż przy sztandze ułożonej wysoko, ale plecy zostają proste.',
    'Zejdź mniej więcej do poziomu ud i odepchnij podłogę. Biodra i klatka idą w górę razem.',
    'Ustaw podpórki zabezpieczające tuż poniżej najniższego punktu ruchu.'
  ],
  'landmine-squat': [
    'Wsuń jeden koniec sztangi w uchwyt przy podłodze albo zaprzyj go w rogu. Drugi koniec unieś oburącz do klatki.',
    'Stań na szerokość barków lub trochę szerzej, lekko pochylony w stronę sztangi. Łokcie trzymaj pod jej końcem.',
    'Zejdź w dół między kolana, z wyprostowanymi plecami. Pięty zostają na podłodze.',
    'Odepchnij podłogę i wróć do góry. Koniec sztangi cały czas zostaje przy klatce.'
  ],
  'heel-elevated-goblet-squat': [
    'Oprzyj pięty na klinie lub talerzu, palce stóp na podłodze. Stopy ustaw wąsko, najwyżej na szerokość bioder.',
    'Trzymaj hantlę lub kettlebell oburącz przy klatce, tułów pionowo.',
    'Zejdź prosto w dół, pozwalając kolanom wysunąć się daleko przed palce stóp.',
    'Odepchnij podłogę i wróć do góry. Podwyższenie musi leżeć stabilnie i nie może się ślizgać.'
  ],
  'pendulum-squat': [
    'Stań na platformie, oprzyj plecy o poduszkę, a barki pod wałkami. Stopy ustaw na szerokość barków.',
    'Wyprostuj nogi i zwolnij blokadę.',
    'Opuść się powoli tak głęboko, jak możesz, z plecami i biodrami na oparciu. Oparcie porusza się po łuku.',
    'Wypchnij się w górę całymi stopami, bez gwałtownego blokowania kolan. Na koniec zaciągnij blokadę.'
  ],
  'kettlebell-swing': [
    'Stań trochę szerzej niż barki, z kettlebell na podłodze przed sobą. Cofnij biodra, lekko ugnij kolana i chwyć uchwyt oburącz. Plecy zostają proste.',
    'Zamachnij odważnik do tyłu między nogi, wysoko przy kroczu.',
    'Wypchnij dynamicznie biodra w przód i stań prosto. Odważnik wznosi się sam, mniej więcej do wysokości klatki, a ręce go tylko trzymają.',
    'Gdy opada, poczekaj, aż ramiona dotkną tułowia, i dopiero wtedy cofnij biodra. To skłon w biodrach, nie przysiad.'
  ],
  'dumbbell-romanian-deadlift': [
    'Stań na szerokość bioder z hantlami przed udami. Kolana lekko ugnij i zostaw je w tym kącie.',
    'Cofnij biodra i opuść hantle blisko nóg, aż poczujesz rozciąganie z tyłu ud. Plecy zostają proste.',
    'Wróć, wypychając biodra w przód. Hantle nie muszą dotknąć podłogi.'
  ],
  'single-leg-dumbbell-romanian-deadlift': [
    'Stań na jednej nodze, z kolanem lekko ugiętym. Hantle trzymaj przed udami albo weź jedną, w rękę po stronie nogi, która pójdzie do tyłu.',
    'Pochyl tułów z prostymi plecami, cofając biodra, a wolną nogę unieś do tyłu w jednej linii z tułowiem.',
    'Opuść hantle blisko nogi, na której stoisz, aż poczujesz rozciąganie z tyłu uda. Biodra zostają równolegle do podłogi.',
    'Wróć do pozycji stojącej, wypychając biodra w przód. Po serii zmień nogę.'
  ],
  'hang-power-clean': [
    'Stań prosto ze sztangą przed udami, chwyconą nachwytem trochę szerzej niż barki. Stopy ustaw na szerokość bioder.',
    'Ugnij lekko kolana i cofnij biodra, aż sztanga zsunie się tuż nad kolana. Plecy zostają proste, ręce wyprostowane.',
    'Wyprostuj dynamicznie biodra, kolana i stopy i wzrusz barkami. Sztanga idzie blisko ciała.',
    'Wejdź pod sztangę tylko do płytkiego przysiadu i przyjmij ją na barki, z łokciami wysoko z przodu.',
    'Wstań i opuść sztangę z powrotem na uda.'
  ],
  'single-leg-lying-leg-curl': [
    'Połóż się przodem, tak by kolana były tuż za krawędzią ławki, a wałek nad piętami.',
    'Zegnij jedno kolano i przyciągnij wałek w stronę pośladka. Biodra zostają na ławce, druga noga leży swobodnie.',
    'Opuść powoli do prawie wyprostowanej nogi. Po serii zmień nogę.'
  ],
  'single-leg-seated-leg-curl': [
    'Ustaw oparcie tak, by kolana były w osi obrotu maszyny. Dociśnij poduszkę do ud.',
    'Zostaw na wałku jedną nogę, a drugą zdejmij i trzymaj z boku.',
    'Zegnij kolano, ściągając wałek pod siedzisko.',
    'Wróć powoli do prawie wyprostowanej nogi. Po serii zmień nogę.'
  ],
  'cable-standing-leg-curl': [
    'Zapnij opaskę wyciągu dolnego na kostce. Stań przodem do maszyny, chwyć się jej i pochyl lekko tułów.',
    'Stań na jednej nodze, a udo drugiej trzymaj pionowo, obok niej.',
    'Zegnij kolano i przyciągnij piętę w stronę pośladka. Udo się nie rusza.',
    'Opuść stopę powoli. Po serii zmień nogę.'
  ],
  'dumbbell-lying-leg-curl': [
    'Połóż się przodem na ławce, z kolanami tuż za jej krawędzią. Ściśnij hantlę między stopami albo poproś kogoś, by ją podał.',
    'Zegnij kolana i unieś hantlę, aż golenie będą prawie pionowo. Biodra zostają na ławce.',
    'Opuść powoli do prawie wyprostowanych nóg. Stopy ściskają hantlę przez cały czas.',
    'Zacznij od lekkiej hantli: ciężar trzymają tylko stopy.'
  ],
  'band-lying-leg-curl': [
    'Zaczep gumę nisko o coś stabilnego i załóż ją na kostki. Połóż się przodem, stopami w stronę zaczepu, tak daleko, by guma była lekko napięta.',
    'Zegnij kolana i przyciągnij pięty w stronę pośladków. Biodra zostają na podłodze.',
    'Wróć powoli do prawie wyprostowanych nóg. Możesz też ćwiczyć jedną nogą naraz.'
  ],
  'trx-leg-curl': [
    'Ustaw pętle TRX mniej więcej na wysokości łydek. Połóż się na plecach i włóż w nie pięty, ręce ułóż na podłodze po bokach.',
    'Unieś biodra, aż ciało utworzy prostą linię od barków do pięt.',
    'Zegnij kolana i przyciągnij pięty w stronę pośladków. Biodra zostają w górze.',
    'Wyprostuj nogi powoli. Gdy jest za ciężko, opuszczaj biodra między powtórzeniami.'
  ],
  'bodyweight-calf-raise': [
    'Stań przednią częścią stóp na stopniu lub stabilnym podeście, pięty wystają za krawędź. Przytrzymaj się czegoś dla równowagi.',
    'Wespnij się na palce najwyżej, jak możesz, i zatrzymaj na moment.',
    'Opuść pięty powoli poniżej krawędzi, aż poczujesz rozciąganie w łydkach.',
    'Możesz też ćwiczyć na podłodze, ale zakres ruchu jest wtedy mniejszy.'
  ],
  'single-leg-calf-raise': [
    'Stań przednią częścią jednej stopy na stopniu lub stabilnym podeście, pięta wystaje za krawędź. Drugą nogę ugnij i przytrzymaj się czegoś.',
    'Wespnij się na palce najwyżej, jak możesz, i zatrzymaj na moment. Kolano zostaje prawie proste.',
    'Opuść piętę powoli poniżej krawędzi, aż poczujesz rozciąganie w łydce. Po serii zmień nogę.'
  ],
  'single-leg-dumbbell-calf-raise': [
    'Stań przednią częścią jednej stopy na stabilnym podeście, pięta wystaje za krawędź. Hantlę trzymaj w ręce po tej samej stronie, drugą ręką przytrzymaj się czegoś.',
    'Wespnij się na palce najwyżej, jak możesz, i zatrzymaj na moment.',
    'Opuść piętę powoli, aż poczujesz rozciąganie w łydce. Po serii zmień nogę i rękę.'
  ],
  'copenhagen-plank': [
    'Połóż się bokiem przy ławce i oprzyj się na przedramieniu, łokieć pod barkiem. Górną nogę połóż na ławce, wewnętrzną stroną kolana albo kostki.',
    'Dociśnij górną nogę do ławki i unieś biodra, aż ciało utworzy prostą linię. Dolną nogę dostaw od spodu do ławki.',
    'Wytrzymaj, nie pozwalając biodrom opaść ani się obrócić.',
    'Oparcie na kolanie jest łatwiejsze niż na kostce. Po serii zmień stronę.'
  ],
  'copenhagen-adduction': [
    'Połóż się bokiem przy ławce i oprzyj się na przedramieniu, łokieć pod barkiem. Górną nogę połóż na ławce, wewnętrzną stroną kolana albo kostki.',
    'Dociśnij górną nogę do ławki i unieś biodra, aż ciało utworzy prostą linię. Dolną nogę dostaw od spodu do ławki.',
    'Opuść powoli biodra i dolną nogę w stronę podłogi, a potem unieś je z powrotem.',
    'Oparcie na kolanie jest łatwiejsze niż na kostce. Po serii zmień stronę.'
  ],
  'side-lying-hip-adduction': [
    'Połóż się na boku, głowę oprzyj na ręce. Górną nogę ugnij i postaw jej stopę na podłodze przed dolną nogą.',
    'Dolną nogę wyprostuj, z palcami stopy skierowanymi w przód.',
    'Unieś ją nad podłogę tak wysoko, jak możesz bez obracania bioder, i zatrzymaj na moment.',
    'Opuść powoli, nie odkładając jej do końca. Po serii zmień stronę.'
  ],

  // ---- glutes and abdomen --------------------------------------------------------------------------
  'Butt_Lift_Bridge': [
    'Połóż się na plecach, ugnij kolana i ustaw stopy płasko, na szerokość bioder. Ręce ułóż wzdłuż ciała.',
    'Odepchnij się piętami i unieś biodra, aż tułów i uda utworzą prostą linię.',
    'Napnij pośladki na moment i opuść biodra powoli. Nie wyginaj dolnej części pleców.'
  ],
  'Single_Leg_Glute_Bridge': [
    'Połóż się na plecach, ugnij kolana i ustaw stopy płasko. Jedną nogę unieś, przyciągając kolano w stronę klatki.',
    'Odepchnij się piętą drugiej nogi i unieś biodra, aż tułów i udo utworzą prostą linię.',
    'Opuść biodra powoli. Miednica zostaje równo, bez opadania na bok. Po serii zmień nogę.'
  ],
  'Hip_Lift_with_Band': [
    'Zaczep gumę nisko po obu stronach, na przykład o kołki klatki albo o ciężkie hantle, które się nie przesuną.',
    'Połóż się na plecach tak, by guma leżała na biodrach. Ugnij kolana i ustaw stopy płasko.',
    'Odepchnij się piętami i unieś biodra, napinając gumę, aż tułów i uda utworzą prostą linię.',
    'Zatrzymaj na moment i opuść biodra powoli. Barki zostają na podłodze.'
  ],
  'Glute_Kickback': [
    'Przejdź do klęku podpartego: dłonie pod barkami, kolana pod biodrami. Napnij brzuch.',
    'Unieś jedną nogę ugiętą w kolanie, kierując podeszwę stopy w sufit, aż udo znajdzie się w linii tułowia.',
    'Napnij pośladek na moment i opuść kolano powoli. Dolna część pleców się nie wygina, biodra nie obracają się w bok.',
    'Zmień nogę po powtórzeniu albo po serii.'
  ],
  'One-Legged_Cable_Kickback': [
    'Załóż opaskę wyciągu dolnego nad kostką. Stań przodem do wyciągu, przytrzymaj się ramy i lekko pochyl tułów.',
    'Z napiętym brzuchem poprowadź nogę łukiem do tyłu, pracując pośladkiem. Kolano zostaje lekko ugięte.',
    'Zatrzymaj na moment, zanim dolna część pleców zacznie się wyginać.',
    'Wróć powoli, nie odkładając ciężaru do końca. Po serii zmień nogę.'
  ],
  'Hip_Extension_with_Bands': [
    'Zaczep gumę nisko o stabilny słupek, a drugi koniec załóż nad kostką. Stań przodem do zaczepu i przytrzymaj się czegoś.',
    'Z prostym tułowiem poprowadź nogę do tyłu, nie zginając kolana.',
    'Wróć powoli. Plecy się nie wyginają, a tułów nie pochyla się w przód. Po serii zmień nogę.'
  ],
  'Monster_Walk': [
    'Załóż gumę mini band nad kolanami albo wokół kostek. Stań trochę szerzej niż biodra, tak by guma była napięta.',
    'Ugnij lekko kolana, cofnij biodra i idź krótkimi krokami w przód, stawiając stopy szeroko.',
    'Po kilku krokach wróć tyłem tą samą drogą. Kolana nie schodzą się do środka, a guma przez cały czas jest napięta.'
  ],
  'Step-up_with_Knee_Raise': [
    'Stań przodem do stabilnej skrzyni lub ławki i postaw na niej całą stopę.',
    'Wejdź na górę, prostując tę nogę, a kolano drugiej unieś wysoko przed siebie.',
    'Zejdź powoli tą samą drogą. Zmień nogę po powtórzeniu albo po serii.'
  ],
  'Ab_Crunch_Machine': [
    'Usiądź, oprzyj plecy i chwyć uchwyty. Stopy zablokuj pod wałkami, jeśli maszyna je ma.',
    'Zwiń tułów w przód, zbliżając żebra do bioder. Ruch wychodzi z brzucha, nie z rąk ani nóg.',
    'Wróć powoli, nie odkładając ciężaru do końca.'
  ],
  'Weighted_Crunches': [
    'Połóż się na plecach, z ugiętymi kolanami i stopami na podłodze lub ławce. Talerz albo hantlę trzymaj oburącz przy klatce.',
    'Unieś barki nad podłogę, zbliżając żebra do bioder. Dolna część pleców zostaje na podłodze.',
    'Opuść się powoli. Ciężar przez cały czas leży w tym samym miejscu.'
  ],
  'Tuck_Crunch': [
    'Połóż się na plecach i unieś nogi tak, by uda były pionowo, a kolana ugięte. Ręce skrzyżuj na klatce.',
    'Unieś barki nad podłogę, zbliżając żebra do bioder. Nogi zostają w miejscu.',
    'Opuść się powoli. Dolna część pleców przez cały czas dotyka podłogi.'
  ],
  'Exercise_Ball_Crunch': [
    'Usiądź na piłce i przejdź stopami w przód, aż dolna część pleców oprze się na piłce. Stopy ustaw płasko, na szerokość barków.',
    'Skrzyżuj ręce na klatce i odchyl tułów lekko w tył, aż poczujesz rozciąganie brzucha.',
    'Zwiń tułów w górę, zbliżając żebra do bioder. Biodra i piłka się nie ruszają.',
    'Opuść się powoli do lekkiego odchylenia.'
  ],
  'Cross-Body_Crunch': [
    'Połóż się na plecach, ugnij kolana i ustaw stopy na podłodze. Dłonie trzymaj lekko przy głowie.',
    'Unieś barki i skręć tułów, kierując prawy bark w stronę lewego kolana. Kolano możesz unieść mu naprzeciw.',
    'Opuść się powoli i powtórz na drugą stronę. Skręca się cały tułów, nie sam łokieć.'
  ],
  'Decline_Oblique_Crunch': [
    'Zablokuj nogi na ławce skośnej i połóż się głową w dół. Jedną dłoń trzymaj przy głowie, drugą na udzie.',
    'Unieś tułów ze skrętem, kierując łokieć w stronę przeciwnego kolana.',
    'Opuść się powoli, z napiętym brzuchem. Po serii zmień stronę.'
  ],
  'Oblique_Crunches_-_On_The_Floor': [
    'Połóż się na boku, z lekko ugiętymi kolanami i nogami jedna na drugiej. Dłoń górnej ręki trzymaj przy głowie.',
    'Unieś bark i górną część tułowia w bok, zbliżając żebra do biodra.',
    'Zatrzymaj na moment i opuść się powoli. Po serii zmień stronę.'
  ],
  'Alternate_Heel_Touchers': [
    'Połóż się na plecach, ugnij kolana i ustaw stopy na podłodze, trochę szerzej niż biodra. Ręce ułóż wzdłuż ciała.',
    'Unieś lekko barki i zegnij tułów w bok, sięgając prawą dłonią do prawej pięty.',
    'Wróć do środka i sięgnij lewą dłonią do lewej pięty. Barki przez cały czas zostają nad podłogą.'
  ],
  'Jackknife_Sit-Up': [
    'Połóż się na plecach, z wyprostowanymi nogami i rękami wyciągniętymi za głowę.',
    'Unieś jednocześnie proste nogi i tułów, sięgając dłońmi w stronę stóp, aż ciało ułoży się w literę V.',
    'Opuść się powoli, bez opadania na podłogę. Gdy jest za ciężko, ugnij kolana.'
  ],
  'Cocoons': [
    'Połóż się na plecach, z wyprostowanymi nogami i rękami wyciągniętymi za głowę.',
    'Przyciągnij kolana do klatki i jednocześnie unieś barki, przenosząc ręce w przód, w stronę kolan.',
    'Wyprostuj się powoli. Dolna część pleców zostaje przy podłodze, gdy nogi się prostują.'
  ],
  'Decline_Reverse_Crunch': [
    'Połóż się na ławce skośnej głową przy wyższym końcu i chwyć oburącz wałki albo krawędź ławki za głową.',
    'Unieś lekko ugięte nogi nad ławkę.',
    'Przyciągnij kolana w stronę klatki i podwiń miednicę, aż biodra oderwą się od ławki.',
    'Opuść nogi powoli. Nie rozpędzaj ich przed kolejnym powtórzeniem.'
  ],
  'Leg_Pull-In': [
    'Połóż się na plecach, z wyprostowanymi nogami. Dłonie ułóż przy biodrach albo pod pośladkami.',
    'Unieś stopy tuż nad podłogę, a potem przyciągnij kolana w stronę klatki.',
    'Wyprostuj nogi powoli, nie kładąc stóp na podłodze. Dolna część pleców zostaje dociśnięta.'
  ],
  'Seated_Leg_Tucks': [
    'Usiądź na krawędzi ławki i chwyć ją po bokach, za biodrami. Odchyl tułów do tyłu i wyprostuj nogi tuż nad podłogą.',
    'Przyciągnij kolana do klatki i jednocześnie pochyl ku nim tułów.',
    'Wróć powoli do odchylenia z wyprostowanymi nogami. Stopy nie dotykają podłogi.'
  ],
  'Bottoms_Up': [
    'Połóż się na plecach, z rękami wzdłuż ciała. Przyciągnij kolana do klatki, a potem wyprostuj nogi do pionu.',
    'Podwiń miednicę i unieś biodra nad podłogę, kierując stopy prosto w sufit.',
    'Opuść biodra powoli. Nie rozpędzaj nóg i nie odpychaj się mocno rękami.'
  ],
  'Hanging_Pike': [
    'Zawiśnij na drążku nachwytem, trochę szerzej niż barki, na wyprostowanych rękach.',
    'Unieś nogi przed siebie i podwiń miednicę, aż stopy albo golenie znajdą się przy drążku.',
    'Opuść nogi powoli do pełnego zwisu, bez bujania.',
    'Gdy jest za ciężko, unoś nogi tylko do poziomu albo ugnij kolana.'
  ],
  'Cable_Seated_Crunch': [
    'Usiądź na ławce tyłem do wyciągu górnego. Chwyć linę oburącz i przytrzymaj jej końce przy barkach.',
    'Zwiń tułów w przód, kierując łokcie w stronę ud. Biodra zostają w miejscu.',
    'Wróć powoli do wyprostu, nie odkładając ciężaru do końca.'
  ],
  'Standing_Rope_Crunch': [
    'Stań tyłem do wyciągu górnego i chwyć linę oburącz. Przytrzymaj jej końce przy barkach.',
    'Zwiń tułów w przód i w dół, zbliżając żebra do bioder. Biodra nie cofają się.',
    'Zatrzymaj na moment i wróć powoli do wyprostu. Ręce tylko trzymają linę.'
  ],
  'Kneeling_Cable_Crunch_With_Alternating_Oblique_Twists': [
    'Uklęknij przodem do wyciągu górnego i trzymaj linę przy głowie.',
    'Zwiń tułów w dół ze skrętem, kierując łokieć w stronę przeciwnego kolana. Biodra zostają w miejscu.',
    'Wróć powoli i powtórz ze skrętem w drugą stronę. Ręce tylko trzymają linę.'
  ],
  'Standing_Cable_Wood_Chop': [
    'Ustaw bloczek wysoko i stań bokiem do wyciągu, w rozkroku trochę szerszym niż barki. Chwyć uchwyt oburącz, ręce prawie proste.',
    'Pociągnij uchwyt skosem w dół, w stronę dalszego kolana, obracając tułów i biodra. Stopę bliższą wyciągu obróć na palcach.',
    'Wróć powoli tą samą drogą. Ręce prowadzą uchwyt, a ruch wychodzi z tułowia. Po serii zmień stronę.'
  ],
  'Standing_Cable_Lift': [
    'Ustaw bloczek na samym dole i stań bokiem do wyciągu, w rozkroku trochę szerszym niż barki. Ugnij kolana i chwyć uchwyt oburącz przy bliższym kolanie.',
    'Pociągnij uchwyt skosem w górę, ponad dalszy bark, prostując nogi i obracając tułów. Stopę bliższą wyciągu obróć na palcach.',
    'Wróć powoli tą samą drogą, z prostymi plecami. Po serii zmień stronę.'
  ],
  'Pallof_Press': [
    'Ustaw bloczek na wysokości klatki i stań bokiem do wyciągu. Chwyć uchwyt oburącz i odejdź w bok, aż linka się napnie.',
    'Stań na szerokość bioder, ugnij lekko kolana i trzymaj uchwyt przy środku klatki.',
    'Wypchnij ręce prosto przed siebie i zatrzymaj na moment. Tułów nie obraca się w stronę wyciągu.',
    'Wróć dłońmi do klatki. Po serii stań drugim bokiem.'
  ],
  'Dumbbell_Side_Bend': [
    'Stań prosto, stopy na szerokość barków. Hantlę trzymaj w jednej ręce przy udzie, drugą dłoń oprzyj na biodrze.',
    'Pochyl tułów powoli w bok, w stronę hantli, pozwalając jej zjechać wzdłuż uda.',
    'Wyprostuj się, pracując przeciwnym bokiem tułowia. Nie pochylaj się w przód ani w tył.',
    'Po serii zmień rękę.'
  ],
  'Barbell_Side_Bend': [
    'Oprzyj sztangę na górnej części pleców i stań na szerokość barków. Zacznij od lekkiego ciężaru.',
    'Z napiętym brzuchem pochyl tułów powoli w bok, zginając się tylko w pasie.',
    'Wróć do pionu i pochyl się w drugą stronę. Biodra zostają w miejscu, tułów nie pochyla się w przód.'
  ],
  'Seated_Barbell_Twist': [
    'Usiądź na końcu ławki, stopy ustaw na szerokość barków. Oprzyj lekką sztangę na górnej części pleców i chwyć ją szeroko.',
    'Z prostymi plecami obróć tułów powoli w jedną stronę, tak daleko, jak jest wygodnie.',
    'Wróć do środka i obróć się w drugą stronę. Nie rozpędzaj sztangi, biodra zostają na ławce.'
  ],
  'Landmine_180s': [
    'Włóż jeden koniec sztangi w uchwyt landmine albo oprzyj go w rogu. Drugi koniec unieś oburącz na wysokość barków i stań w szerokim rozkroku.',
    'Na prawie prostych rękach przenieś koniec sztangi łukiem w dół, do jednego biodra, obracając tułów i biodra.',
    'Wróć tym samym łukiem przez środek na drugą stronę. Brzuch jest napięty, a ruch płynny, bez szarpania.'
  ],
  'Barbell_Ab_Rollout_-_On_Knees': [
    'Załóż na sztangę okrągłe talerze i uklęknij przed nią. Chwyć ją nachwytem na szerokość barków, z rękami pod barkami.',
    'Napnij brzuch i pośladki, a potem tocz sztangę powoli przed siebie, tak daleko, jak utrzymasz proste plecy.',
    'Wróć, pracując brzuchem. Biodra nie opadają, a dolna część pleców się nie wygina.'
  ],
  'Exercise_Ball_Pull-In': [
    'Przejdź do podporu przodem na wyprostowanych rękach, z goleniami opartymi na piłce. Ciało tworzy prostą linię.',
    'Przyciągnij kolana w stronę klatki, tocząc piłkę ku dłoniom. Barki zostają nad dłońmi.',
    'Wyprostuj nogi powoli, wracając do prostej linii. Biodra nie opadają.'
  ],
  'Suspended_Reverse_Crunch': [
    'Ustaw uchwyty TRX nisko nad podłogą. Włóż w nie stopy i przejdź do podporu przodem na wyprostowanych rękach.',
    'Z napiętym brzuchem przyciągnij kolana w stronę klatki, lekko unosząc biodra.',
    'Wyprostuj nogi powoli, wracając do prostej linii. Biodra nie opadają.'
  ],
  'Suspended_Fallout': [
    'Ustaw uchwyty TRX poniżej bioder. Chwyć je i pochyl się w przód na wyprostowanych rękach, z ciałem w prostej linii.',
    'Napnij brzuch i pośladki, a potem pozwól rękom powoli wysunąć się w przód i w górę, w stronę głowy. Ciało opada jako całość.',
    'Wróć, ściągając proste ręce z powrotem pod barki. Biodra nie opadają.',
    'Im dalej cofniesz stopy, tym trudniej.'
  ],
  'Kettlebell_Windmill': [
    'Wyciśnij kettlebell nad głowę jedną ręką i zablokuj łokieć. Stań szerzej niż biodra, a stopy skieruj skośnie, w stronę przeciwną do ręki z ciężarem.',
    'Patrz na kettlebell. Wypchnij biodro w stronę ręki z ciężarem i pochyl tułów, sunąc wolną dłonią po wewnętrznej stronie nogi w dół.',
    'Zejdź tak nisko, jak pozwalają proste plecy, najdalej do dotknięcia podłogi.',
    'Wróć do pionu tą samą drogą. Ręka z ciężarem przez cały czas jest pionowo. Po serii zmień stronę.'
  ],
  'dumbbell-glute-bridge': [
    'Połóż się na plecach, ugnij kolana i ustaw stopy płasko. Hantlę ułóż na biodrach i przytrzymaj ją dłońmi.',
    'Odepchnij się piętami i unieś biodra, aż tułów i uda utworzą prostą linię.',
    'Napnij pośladki na moment i opuść biodra powoli.'
  ],
  'feet-elevated-glute-bridge': [
    'Połóż się na plecach i oprzyj pięty na stabilnej ławce lub stopniu, z ugiętymi kolanami. Ręce ułóż wzdłuż ciała.',
    'Odepchnij się piętami i unieś biodra, aż tułów i uda utworzą prostą linię.',
    'Zatrzymaj na moment i opuść biodra powoli, tuż nad podłogę.'
  ],
  'frog-pump': [
    'Połóż się na plecach, złącz podeszwy stóp i przysuń je do pośladków. Kolana rozchyl na boki.',
    'Dociśnij zewnętrzne krawędzie stóp do podłogi i unieś biodra, napinając pośladki.',
    'Zatrzymaj na moment i opuść biodra powoli. Kolana zostają rozchylone, a dolna część pleców się nie wygina.'
  ],
  'bodyweight-hip-thrust': [
    'Usiądź na podłodze i oprzyj łopatki o krawędź stabilnej ławki. Ugnij kolana i ustaw stopy płasko, na szerokość bioder.',
    'Wypchnij biodra w górę, aż tułów i uda utworzą prostą linię. Golenie stoją wtedy pionowo.',
    'Napnij pośladki na moment i opuść biodra powoli. Nie wyginaj dolnej części pleców.'
  ],
  'dumbbell-hip-thrust': [
    'Oprzyj łopatki o krawędź stabilnej ławki, a hantlę ułóż na biodrach i przytrzymaj dłońmi. Stopy ustaw płasko.',
    'Wypchnij biodra w górę, aż tułów i uda utworzą prostą linię. Golenie stoją wtedy pionowo.',
    'Napnij pośladki i opuść biodra powoli. Nie wyginaj dolnej części pleców.'
  ],
  'single-leg-hip-thrust': [
    'Oprzyj łopatki o krawędź stabilnej ławki i ustaw jedną stopę płasko, na wprost biodra. Drugą nogę unieś, z ugiętym kolanem.',
    'Odepchnij się piętą i wypchnij biodra w górę, aż tułów i udo utworzą prostą linię.',
    'Opuść biodra powoli. Miednica zostaje równo, bez opadania na stronę uniesionej nogi. Po serii zmień nogę.'
  ],
  'smith-machine-hip-thrust': [
    'Ustaw ławkę równolegle do sztangi i opuść sztangę nisko. Oprzyj łopatki o krawędź ławki, a sztangę z podkładką ułóż na biodrach.',
    'Ustaw stopy płasko, tak by na górze golenie stały pionowo. Unieś lekko sztangę i obróć ją, by zwolnić haki.',
    'Wypchnij biodra w górę, aż tułów i uda utworzą prostą linię, a potem opuść je powoli.',
    'Na koniec zaczep haki z powrotem.'
  ],
  'hip-thrust-machine': [
    'Usiądź w maszynie, oprzyj plecy o poduszkę i zapnij pas na biodrach. Stopy ustaw płasko na platformie, na szerokość bioder.',
    'Wypchnij biodra w górę, aż tułów i uda utworzą prostą linię. Przy pierwszym powtórzeniu zwolnij blokadę, jeśli maszyna ją ma.',
    'Napnij pośladki na moment i opuść biodra powoli, nie odkładając ciężaru do końca.'
  ],
  'glute-kickback-machine': [
    'Stań w maszynie, oprzyj klatkę albo przedramiona o poduszkę i chwyć uchwyty. Stopę jednej nogi oprzyj o płytę za sobą.',
    'Wypchnij płytę w tył i w górę, prostując biodro. Plecy się nie wyginają.',
    'Wróć powoli, nie odkładając ciężaru do końca. Po serii zmień nogę.'
  ],
  'cable-hip-abduction': [
    'Załóż opaskę wyciągu dolnego nad kostką nogi dalszej od wyciągu. Stań bokiem do niego i przytrzymaj się ramy.',
    'Z prostym tułowiem odwiedź tę nogę w bok, prowadząc ruch piętą. Palce stopy kierują się w przód.',
    'Wróć powoli, nie odkładając ciężaru do końca. Tułów nie przechyla się w stronę wyciągu. Po serii zmień nogę.'
  ],
  'band-standing-hip-abduction': [
    'Załóż gumę mini band wokół kostek albo nad kolanami. Stań prosto i przytrzymaj się czegoś stabilnego.',
    'Przenieś ciężar na jedną nogę, a drugą odwiedź w bok, napinając gumę. Palce stopy kierują się w przód.',
    'Wróć powoli, nie luzując gumy do końca. Tułów zostaje pionowo. Po serii zmień nogę.'
  ],
  'band-seated-hip-abduction': [
    'Usiądź na krawędzi ławki i załóż gumę mini band tuż nad kolanami. Stopy ustaw płasko, na szerokość bioder.',
    'Rozsuń kolana na boki, napinając gumę. Stopy zostają na podłodze.',
    'Zatrzymaj na moment i wróć powoli, nie luzując gumy do końca.'
  ],
  'side-lying-hip-abduction': [
    'Połóż się na boku, z głową na ręce. Dolną nogę możesz ugiąć, górną wyprostuj w linii tułowia.',
    'Unieś górną nogę, prowadząc ruch piętą. Palce stopy kierują się w przód, nie w sufit.',
    'Opuść ją powoli. Biodra nie przetaczają się do tyłu. Po serii zmień stronę.'
  ],
  'side-lying-clamshell': [
    'Połóż się na boku, z ugiętymi biodrami i kolanami, stopy jedna na drugiej. Głowę oprzyj na ręce.',
    'Nie rozłączając stóp, unieś górne kolano tak wysoko, jak się da bez obracania miednicy.',
    'Opuść je powoli. Biodra przez cały czas leżą jedno nad drugim. Po serii zmień stronę.'
  ],
  'fire-hydrant': [
    'Przejdź do klęku podpartego: dłonie pod barkami, kolana pod biodrami. Napnij brzuch.',
    'Unieś jedno ugięte kolano w bok, mniej więcej do wysokości biodra.',
    'Opuść je powoli. Tułów nie przechyla się na drugą stronę, ręce zostają proste. Po serii zmień nogę.'
  ],
  'lateral-band-walk': [
    'Załóż gumę mini band nad kolanami albo wokół kostek. Stań na szerokość bioder, ugnij lekko kolana i cofnij biodra.',
    'Zrób krok w bok jedną nogą, a drugą dostaw tylko tyle, by guma została napięta.',
    'Przejdź kilka kroków i wróć w drugą stronę, nie obracając się. Stopy kierują się w przód, kolana nie schodzą się do środka.'
  ],
  'bird-dog': [
    'Przejdź do klęku podpartego: dłonie pod barkami, kolana pod biodrami. Plecy trzymaj prosto.',
    'Napnij brzuch i wyprostuj jednocześnie prawą rękę w przód i lewą nogę w tył, do linii tułowia.',
    'Zatrzymaj na moment. Biodra zostają równo, a dolna część pleców się nie wygina.',
    'Wróć powoli i powtórz lewą ręką i prawą nogą.'
  ],
  'curtsy-lunge': [
    'Stań prosto, stopy na szerokość bioder. Dłonie oprzyj na biodrach albo złącz przed klatką.',
    'Zrób jedną nogą krok do tyłu i na skos, za nogę podporową, i opuść się, aż tylne kolano znajdzie się tuż nad podłogą.',
    'Biodra i barki zostają skierowane w przód, a przednie kolano nad stopą.',
    'Odepchnij się przednią nogą i wróć. Zmień nogę po powtórzeniu albo po serii.'
  ],
  'dumbbell-curtsy-lunge': [
    'Stań prosto z hantlami po bokach, stopy na szerokość bioder.',
    'Zrób jedną nogą krok do tyłu i na skos, za nogę podporową, i opuść się, aż tylne kolano znajdzie się tuż nad podłogą.',
    'Biodra i barki zostają skierowane w przód, a tułów prosto.',
    'Odepchnij się przednią nogą i wróć. Zmień nogę po powtórzeniu albo po serii.'
  ],
  'hanging-knee-raise': [
    'Zawiśnij na drążku nachwytem, na wyprostowanych rękach.',
    'Przyciągnij kolana w stronę klatki i podwiń miednicę, tak by dolna część pleców lekko się zaokrągliła.',
    'Opuść nogi powoli, bez bujania.'
  ],
  'hanging-oblique-knee-raise': [
    'Zawiśnij na drążku nachwytem, na wyprostowanych rękach.',
    'Przyciągnij złączone kolana skosem w górę, w stronę jednego barku, skręcając biodra.',
    'Opuść nogi powoli do zwisu i powtórz w drugą stronę, bez bujania.'
  ],
  'captains-chair-leg-raise': [
    'Oprzyj przedramiona na poduszkach, a plecy o oparcie. Nogi zwisają.',
    'Unieś prawie wyprostowane nogi przed siebie, co najmniej do poziomu, lekko podwijając miednicę.',
    'Opuść je powoli, bez bujania. Plecy zostają przy oparciu.'
  ],
  'hollow-body-hold': [
    'Połóż się na plecach i dociśnij dolną część pleców do podłogi.',
    'Unieś barki i wyprostowane nogi nisko nad podłogę. Ręce wyciągnij za głowę albo wzdłuż ciała.',
    'Oddychaj spokojnie i trzymaj pozycję. Skończ, gdy dolna część pleców odrywa się od podłogi.',
    'Łatwiej jest z ugiętymi kolanami albo z nogami uniesionymi wyżej.'
  ],
  'l-sit': [
    'Oprzyj dłonie na poręczach, paraletkach albo podłodze, tuż przy biodrach. Wyprostuj ręce i ściągnij barki w dół.',
    'Unieś biodra i wyprostowane, złączone nogi do poziomu, tak by ciało ułożyło się w literę L.',
    'Oddychaj spokojnie i trzymaj pozycję. Skończ, gdy nogi opadają albo barki unoszą się do uszu.',
    'Łatwiej jest z ugiętymi kolanami albo z jedną nogą wyprostowaną.'
  ],
  'dragon-flag': [
    'Połóż się na ławce i chwyć mocno jej krawędź za głową.',
    'Unieś nogi i biodra, aż ciało oprze się tylko na górnej części pleców i utworzy prostą linię.',
    'Opuszczaj wyprostowane ciało powoli, nie zginając bioder, aż znajdzie się tuż nad ławką.',
    'Unieś je z powrotem w tej samej linii. To trudne ćwiczenie: zacznij od samego opuszczania albo od ugiętych kolan.'
  ],
  'lying-windshield-wipers': [
    'Połóż się na plecach, z rękami rozłożonymi na boki, dłońmi do podłogi. Unieś złączone nogi do pionu.',
    'Opuść nogi powoli na jedną stronę, tuż nad podłogę. Oba barki zostają na podłodze.',
    'Wróć przez środek i opuść nogi na drugą stronę. Łatwiej jest z ugiętymi kolanami.'
  ],
  'hanging-windshield-wipers': [
    'Zawiśnij na drążku nachwytem i unieś wyprostowane nogi do drążka, tak by tułów był mniej więcej poziomo.',
    'Z napiętymi plecami i rękami obróć złączone nogi w jedną stronę, mniej więcej do poziomu.',
    'Wróć przez środek i obróć je w drugą stronę. Biodra zostają wysoko.',
    'To trudne ćwiczenie. Łatwiej jest z ugiętymi kolanami.'
  ],
  'plank-shoulder-tap': [
    'Przejdź do podporu przodem na wyprostowanych rękach, z dłońmi pod barkami. Stopy ustaw szerzej niż biodra.',
    'Napnij brzuch i pośladki. Oderwij jedną dłoń i dotknij nią przeciwnego barku.',
    'Odstaw dłoń i powtórz drugą ręką. Biodra nie kołyszą się na boki.'
  ],
  'plank-up-down': [
    'Zacznij w desce na przedramionach, z ciałem w prostej linii.',
    'Oprzyj jedną dłoń pod barkiem, potem drugą, i wyprostuj ręce do podporu przodem.',
    'Zejdź z powrotem na przedramiona, ręka po ręce. Biodra nie kołyszą się na boki.',
    'W kolejnym powtórzeniu zacznij od drugiej ręki.'
  ],
  'side-plank-hip-raise': [
    'Ułóż się w desce bocznej na przedramieniu, z łokciem pod barkiem i nogami jedna na drugiej.',
    'Opuść biodra powoli tuż nad podłogę.',
    'Unieś je z powrotem do prostej linii albo trochę wyżej. Tułów nie obraca się w przód ani w tył.',
    'Po serii zmień stronę.'
  ],
  'exercise-ball-plank': [
    'Oprzyj przedramiona na piłce, z łokciami pod barkami. Cofnij stopy, aż ciało utworzy prostą linię.',
    'Napnij brzuch i pośladki. Stopy ustaw szerzej, jeśli trudno utrzymać równowagę.',
    'Oddychaj spokojnie i trzymaj pozycję. Skończ, gdy biodra zaczynają opadać.'
  ],
  'trx-pike': [
    'Ustaw uchwyty TRX nisko nad podłogą. Włóż w nie stopy i przejdź do podporu przodem na wyprostowanych rękach.',
    'Z prostymi nogami unieś biodra wysoko, przyciągając stopy w stronę dłoni.',
    'Opuść biodra powoli do prostej linii i nie pozwól im opaść niżej.'
  ],
  'band-pallof-press': [
    'Zaczep gumę na wysokości klatki i stań bokiem do zaczepu. Chwyć ją oburącz i odejdź w bok, aż się napnie.',
    'Stań na szerokość bioder, ugnij lekko kolana i trzymaj dłonie przy środku klatki.',
    'Wypchnij ręce prosto przed siebie i zatrzymaj na moment. Tułów nie obraca się w stronę zaczepu.',
    'Wróć dłońmi do klatki. Po serii stań drugim bokiem.'
  ],
  'cable-torso-rotation': [
    'Ustaw bloczek na wysokości klatki i stań bokiem do wyciągu, w rozkroku trochę szerszym niż barki. Chwyć uchwyt oburącz, ręce prawie proste.',
    'Obróć tułów od wyciągu, prowadząc uchwyt poziomym łukiem przed sobą. Dłonie zostają na wysokości klatki.',
    'Wróć powoli, nie odkładając ciężaru do końca. Po serii zmień stronę.'
  ],
  'torso-rotation-machine': [
    'Usiądź w maszynie, oprzyj się o poduszki i chwyć uchwyty. Ustaw start tak, by tułów był lekko skręcony względem bioder.',
    'Obróć się powoli w drugą stronę, tak daleko, jak jest wygodnie, bez rozpędu.',
    'Wróć powoli, nie odkładając ciężaru do końca. Po serii przestaw maszynę na drugą stronę.'
  ],
  'cable-side-bend': [
    'Ustaw bloczek na samym dole i stań bokiem do wyciągu. Chwyć uchwyt bliższą ręką, drugą dłoń oprzyj na biodrze.',
    'Pozwól, by ciężar pochylił tułów lekko w stronę wyciągu.',
    'Wyprostuj się i pochyl w przeciwną stronę. Ręka z uchwytem zostaje prosta.',
    'Wróć powoli. Nie pochylaj się w przód ani w tył. Po serii zmień stronę.'
  ],
  'roman-chair-side-bend': [
    'Ułóż się bokiem na ławce rzymskiej: biodro na poduszce, stopy zablokowane jedna za drugą. Ręce skrzyżuj na klatce.',
    'Opuść tułów powoli w bok, w stronę podłogi.',
    'Unieś go z powrotem do linii nóg, pracując bokiem tułowia. Nie obracaj się w przód ani w tył.',
    'Po serii zmień stronę.'
  ],
  'ghd-sit-up': [
    'Usiądź na poduszce ławki GHD tak, by biodra wystawały lekko za jej krawędź. Zablokuj stopy.',
    'Odchyl się powoli do tyłu, z lekko ugiętymi kolanami. Dopóki nie znasz ćwiczenia, schodź najdalej do poziomu.',
    'Wyprostuj mocno kolana i unieś tułów do siadu.',
    'To wymagające ćwiczenie: zacznij od krótkiego ruchu i wydłużaj go stopniowo.'
  ],
  'band-kneeling-crunch': [
    'Zaczep gumę wysoko, na przykład o drążek. Uklęknij przodem do zaczepu i trzymaj końce gumy przy głowie.',
    'Zwiń tułów, zbliżając łokcie do ud. Biodra zostają w miejscu.',
    'Wróć powoli, nie luzując gumy do końca. Pracuje brzuch, ręce tylko trzymają gumę.'
  ],
  'suitcase-carry': [
    'Stań obok hantli lub kettlebell. Ugnij kolana, chwyć ciężar jedną ręką i wstań z prostymi plecami.',
    'Idź równym krokiem, z ciężarem przy udzie. Barki trzymaj na jednej wysokości.',
    'Tułów nie przechyla się ani w stronę ciężaru, ani od niego.',
    'Odstaw ciężar, zmień rękę i wróć tą samą drogą.'
  ],

  // ---- conditioning, stretching and mobility -------------------------------------------------------
  'Running_Treadmill': [
    'Stań na bocznych listwach, przypnij klips bezpieczeństwa i uruchom taśmę na wolnym tempie.',
    'Wejdź na taśmę i zwiększaj prędkość stopniowo, aż dojdziesz do swojego tempa biegu.',
    'Biegnij z wyprostowanym tułowiem i wzrokiem przed siebie. Ręce pracują swobodnie, nie trzymaj się poręczy.',
    'Na koniec zwolnij do marszu i zejdź dopiero, gdy taśma się zatrzyma.'
  ],
  'Walking_Treadmill': [
    'Stań na bocznych listwach, przypnij klips bezpieczeństwa i uruchom taśmę na wolnym tempie.',
    'Wejdź na taśmę i ustaw prędkość, przy której idziesz żwawo, ale nie musisz podbiegać.',
    'Idź z wyprostowanym tułowiem i pracuj rękami jak w zwykłym marszu. Poręczy trzymaj się tylko dla równowagi.',
    'Trudność zmieniaj prędkością albo nachyleniem taśmy. Zejdź dopiero, gdy taśma się zatrzyma.'
  ],
  'Bicycling_Stationary': [
    'Ustaw siodełko tak, by w najniższym położeniu pedału kolano było lekko ugięte.',
    'Usiądź, oprzyj dłonie na kierownicy i zacznij pedałować na małym oporze.',
    'Ustaw opór i tempo, które chcesz utrzymać. Kolana prowadź w linii stóp, nie do środka.',
    'Barki trzymaj luźno i nie wieszaj się na kierownicy. Na koniec zmniejsz opór i pedałuj chwilę spokojnie.'
  ],
  'Recumbent_Bike': [
    'Usiądź i oprzyj plecy. Przesuń siedzisko tak, by przy wyprostowanej nodze kolano zostawało lekko ugięte.',
    'Chwyć uchwyty po bokach siedziska i zacznij pedałować na małym oporze.',
    'Ustaw opór i tempo, które chcesz utrzymać. Plecy zostają na oparciu, a kolana prowadź w linii stóp.'
  ],
  'Bicycling': [
    'Ustaw siodełko tak, by w najniższym położeniu pedału kolano było lekko ugięte.',
    'Jedź z luźnymi barkami i lekko ugiętymi łokciami. Kolana prowadź w linii stóp.',
    'Dobieraj przełożenie tak, by pedałować płynnie, bez przepychania pedałów na siłę.',
    'Pod górę zmień bieg na lżejszy, zanim nogi zaczną zwalniać. Na drodze jedź w kasku.'
  ],
  'Elliptical_Trainer': [
    'Wejdź na pedały, trzymając się nieruchomych uchwytów, i ustaw całe stopy płasko.',
    'Chwyć ruchome ramiona i zacznij ruch w przód, jak w płynnym marszu. Stopy nie odrywają się od pedałów.',
    'Stój prosto i pchaj oraz ciągnij ramiona w rytmie nóg. Nie pochylaj się i nie opieraj ciężaru na rękach.',
    'Trudność zmieniaj oporem. Zejdź dopiero, gdy pedały się zatrzymają.'
  ],
  'Fan_Bike': [
    'Ustaw siodełko tak, by w najniższym położeniu pedału kolano było lekko ugięte. Usiądź i chwyć ruchome ramiona.',
    'Pedałuj i jednocześnie pchaj oraz ciągnij ramiona: nogi i ręce pracują w jednym rytmie.',
    'Opór rośnie razem z tempem: im szybciej się ruszasz, tym jest ciężej. Zacznij spokojnie i przyspieszaj stopniowo.',
    'Tułów trzymaj prosto, bez kołysania na boki. Po mocnym odcinku pedałuj chwilę luźno, zanim zejdziesz.'
  ],
  'Rowing_Stationary': [
    'Usiądź, zapnij stopy paskami i chwyć rączkę nachwytem. Ugnij kolana, wyprostuj ręce i pochyl lekko tułów w przód, z prostymi plecami.',
    'Zacznij od nóg: odepchnij się mocno stopami. Gdy nogi są prawie proste, odchyl lekko tułów i dociągnij rączkę do dolnych żeber.',
    'Wracaj w odwrotnej kolejności: wyprostuj ręce, pochyl tułów, a dopiero potem ugnij kolana.',
    'Rączkę prowadź po prostej linii i nie zaokrąglaj pleców. Powrót jest spokojniejszy niż pociągnięcie.'
  ],
  'Stairmaster': [
    'Stań na pedałach, chwyć lekko poręcze i wybierz poziom oporu.',
    'Naciskaj pedały na przemian, całą stopą. Nie dobijaj ich do samego dołu ani do samej góry.',
    'Stój prosto, z biodrami nad stopami. Poręcze służą do równowagi, nie do podpierania ciężaru ciała.'
  ],
  'Step_Mill': [
    'Wejdź na stopnie, chwyć lekko poręcze i uruchom maszynę na wolnym tempie.',
    'Wchodź krok za krokiem, stawiając na stopniu całą stopę. Patrz przed siebie, nie pod nogi.',
    'Stój prosto i nie wieszaj się na poręczach: trzymaj je tylko dla równowagi.',
    'Tempo zwiększaj stopniowo. Przed zejściem zwolnij i poczekaj, aż stopnie się zatrzymają.'
  ],
  'Rope_Jumping': [
    'Dobierz długość: gdy staniesz na środku skakanki, rączki sięgają mniej więcej do pach.',
    'Trzymaj łokcie blisko tułowia i kręć skakanką z nadgarstków, nie z całych rąk.',
    'Skacz nisko, na przodostopiu, z lekko ugiętymi kolanami. Wystarczy tyle, by linka przeszła pod stopami.',
    'Ląduj miękko i utrzymuj równy rytm. Gdy linka się zaplącze, po prostu zacznij od nowa.'
  ],
  'Jumping_Jacks': [
    'Stań prosto, ze stopami razem i rękami wzdłuż tułowia.',
    'Podskocz i rozstaw stopy szerzej niż barki, jednocześnie unosząc ręce bokiem nad głowę.',
    'Kolejnym podskokiem wróć do pozycji wyjściowej.',
    'Ląduj miękko na przodostopiu, z lekko ugiętymi kolanami, i utrzymuj równy rytm.'
  ],
  'Burpees': [
    'Stań prosto. Zrób przysiad i oprzyj dłonie o podłogę przed stopami.',
    'Wyrzuć nogi w tył do podporu, z napiętym brzuchem, i opuść klatkę do podłogi.',
    'Odepchnij się, doskocz stopami do dłoni i wstań.',
    'Wyskocz w górę z rękami nad głową i wyląduj miękko, na lekko ugięte nogi.',
    'Gdy jest za ciężko, odstawiaj nogi krokami i pomiń wyskok.'
  ],
  'Swimming_Freestyle': [
    'Połóż się płasko na wodzie, twarzą w dół, ze wzrokiem skierowanym na dno.',
    'Ciągnij rękami na przemian: jedna sięga daleko w przód, druga odpycha wodę pod tułowiem aż do biodra.',
    'Pracuj nogami bez przerwy, drobnymi ruchami od bioder, z luźnymi stopami.',
    'Wdech bierz bokiem, obracając głowę razem z tułowiem. Powietrze wydychaj do wody.'
  ],
  'Swimming_Breaststroke': [
    'Połóż się płasko na wodzie, z rękami wyciągniętymi przed siebie i złączonymi nogami.',
    'Rozgarnij wodę rękami na boki i zagarnij ją pod klatkę. W tym czasie unieś głowę i weź wdech.',
    'Podciągnij pięty do pośladków, wyciągnij ręce w przód i odepchnij się nogami okrężnym ruchem na zewnątrz i do tyłu.',
    'Złącz nogi i przez chwilę płyń w wyciągniętej pozycji, z twarzą w wodzie. Wtedy wydychaj powietrze.'
  ],
  'Sled_Push': [
    'Załaduj sanki i chwyć uchwyty. Pochyl się w przód, tak by ciało tworzyło prostą linię od głowy do tylnej pięty.',
    'Napnij brzuch i pchaj sanki, odpychając się mocno od podłoża krótkimi krokami.',
    'Ręce mogą być wyprostowane albo ugięte blisko klatki, ale nie zmieniaj ich ustawienia w trakcie. Plecy zostają proste.',
    'Zacznij od małego ciężaru: sanki mają jechać płynnie, bez zatrzymywania się po każdym kroku.'
  ],
  'Sled_Drag_-_Harness': [
    'Załaduj sanki i przypnij linę do uprzęży albo pasa na biodrach. Stań tyłem do sanek i napnij linę.',
    'Pochyl się lekko w przód z prostymi plecami i ruszaj, odpychając się od podłoża.',
    'Idź albo biegnij równymi krokami, tak by lina była cały czas napięta. Nie szarp.'
  ],
  'Backward_Drag': [
    'Załaduj sanki i chwyć linę albo uchwyty. Stań przodem do sanek i cofnij się, aż lina się napnie.',
    'Ugnij kolana, cofnij biodra i odchyl się lekko do tyłu, z prostymi plecami i wyprostowanymi rękami.',
    'Idź tyłem krótkimi krokami, odpychając się od podłoża od palców do pięty. Lina jest cały czas napięta.',
    'Sprawdź wcześniej, czy droga za plecami jest wolna.'
  ],
  'Battling_Ropes': [
    'Chwyć końce liny, po jednym w każdą dłoń, i cofnij się, aż lina będzie lekko luźna.',
    'Stań w lekkim rozkroku, ugnij kolana i cofnij biodra. Plecy trzymaj prosto.',
    'Unoś i opuszczaj ręce szybko na przemian, tak by fale dochodziły do miejsca zaczepienia liny.',
    'Tułów zostaje nieruchomy. Skończ, gdy fale przestają dochodzić do końca liny.'
  ],
  'Overhead_Slam': [
    'Stań na szerokość barków i trzymaj piłkę oburącz przed sobą.',
    'Unieś piłkę nad głowę, prostując całe ciało.',
    'Rzuć nią mocno w podłogę tuż przed stopami, zginając tułów i cofając biodra.',
    'Złap piłkę po odbiciu albo podnieś ją z ugiętych nóg, z prostymi plecami. Uważaj na twarz: sprężysta piłka odbija się wysoko.'
  ],
  'Tire_Flip': [
    'Przykucnij przy leżącej oponie i oprzyj o nią klatkę i barki. Włóż palce pod krawędź opony, z rękami szerzej niż kolana.',
    'Z prostymi plecami wypchnij się nogami w przód i w górę, napierając klatką na oponę. Podnoszą ją nogi i biodra, nie ręce.',
    'Gdy opona jest na wysokości bioder, przełóż szybko dłonie do pchania i zrób krok w jej stronę.',
    'Przewróć oponę pchnięciem i podejdź do niej przed kolejnym powtórzeniem. Nie stawiaj stóp tam, gdzie opona może opaść.'
  ],
  'Front_Box_Jump': [
    'Stań przodem do stabilnej skrzyni, mniej więcej krok od niej, ze stopami na szerokość bioder.',
    'Ugnij lekko nogi, zamachnij się rękami do tyłu i wyskocz, wyrzucając ręce w przód.',
    'Wyląduj miękko całymi stopami na środku skrzyni, z ugiętymi kolanami, i wyprostuj się.',
    'Zejdź krokiem, nie zeskakuj. Zacznij od niskiej skrzyni, a wysokość dodawaj dopiero, gdy lądujesz pewnie.'
  ],
  'Knee_Tuck_Jump': [
    'Stań na szerokość bioder, z lekko ugiętymi kolanami.',
    'Zrób krótki zamach w dół i wyskocz jak najwyżej, przyciągając kolana do klatki.',
    'Wyprostuj nogi przed lądowaniem i wyląduj miękko na przodostopiu, uginając kolana.',
    'Tułów trzymaj prosto: to kolana idą do klatki, nie klatka do kolan.'
  ],
  'Scissors_Jump': [
    'Stań w wykroku: przednia stopa płasko, tylne kolano tuż nad podłogą, tułów prosto.',
    'Wyskocz w górę z obu nóg i w powietrzu zamień je miejscami.',
    'Wyląduj miękko w wykroku na drugą nogę i od razu zejdź w dół.',
    'Przednie kolano prowadź w linii stopy. Gdy tracisz równowagę, zwolnij albo rób zwykłe wykroki.'
  ],
  'Standing_Long_Jump': [
    'Stań na szerokość bioder, z palcami stóp przy linii.',
    'Ugnij nogi, cofnij biodra i zamachnij się rękami do tyłu.',
    'Wybij się z obu nóg w przód i w górę, wyrzucając ręce przed siebie.',
    'Wyląduj na obie stopy, uginając kolana, i utrzymaj równowagę. Skacz na podłożu, które się nie ślizga.'
  ],
  'Mountain_Climbers': [
    'Przyjmij podpór przodem: dłonie pod barkami, ręce proste, ciało w jednej linii.',
    'Przyciągnij jedno kolano pod klatkę, a potem szybko zamień nogi, jakby biegnąc w miejscu.',
    'Biodra trzymaj na wysokości barków: nie unoś ich i nie pozwól im opadać.',
    'Utrzymuj równy rytm. Łatwiej jest wolniej, odstawiając stopy krokami.'
  ],
  'Plyo_Push-up': [
    'Przyjmij pozycję do pompki: dłonie trochę szerzej niż barki, ciało w prostej linii.',
    'Opuść klatkę tuż nad podłogę, a potem odepchnij się tak mocno, by dłonie oderwały się od podłogi.',
    'Wyląduj na lekko ugiętych rękach i od razu przejdź do kolejnego opuszczenia.',
    'Klaśnięcie w powietrzu dodaj dopiero, gdy lądujesz pewnie. Łatwiej jest z dłońmi na podwyższeniu.'
  ],
  'Lateral_Bound': [
    'Stań na jednej nodze, z lekko ugiętym kolanem i tułowiem pochylonym w przód.',
    'Odbij się w bok i wyląduj miękko na drugiej nodze. Wolną nogę poprowadź za tę, na której stoisz.',
    'Zatrzymaj się na moment, złap równowagę i odbij się z powrotem.',
    'Kolano nogi, na której lądujesz, zostaje nad stopą i nie ucieka do środka.'
  ],
  'Childs_Pose': [
    'Uklęknij, złącz duże palce stóp i usiądź na piętach. Kolana możesz rozsunąć.',
    'Pochyl tułów w przód, połóż czoło na podłodze i wyciągnij ręce przed siebie albo ułóż je wzdłuż ciała.',
    'Rozluźnij barki i pozwól biodrom opadać w stronę pięt. Rozciąganie czuć w plecach i biodrach.',
    'Oddychaj spokojnie i zostań w pozycji, bez sprężynowania i dociskania na siłę.'
  ],
  'Cat_Stretch': [
    'Uklęknij i oprzyj dłonie pod barkami, a kolana pod biodrami. Plecy ustaw płasko.',
    'Wciągnij brzuch i wypchnij plecy w górę, zaokrąglając je od miednicy po kark. Głowę opuść swobodnie.',
    'Zatrzymaj się na chwilę, czując rozciąganie wzdłuż kręgosłupa, i wróć do płaskich pleców.',
    'Możesz płynnie przejść dalej: opuść brzuch, unieś lekko głowę i klatkę, a potem znów zaokrąglij plecy. Ruszaj się powoli, w rytmie oddechu.'
  ],
  'Worlds_Greatest_Stretch': [
    'Zrób długi wykrok i oprzyj obie dłonie o podłogę po wewnętrznej stronie przedniej stopy. Tylna noga zostaje wyprostowana.',
    'Opuść łokieć ręki bliższej przedniej nodze w stronę podłogi, obok stopy. Rozciąganie czuć w biodrze i pachwinie.',
    'Tę samą rękę unieś w górę, obracając klatkę w stronę przedniego kolana. Wzrok idzie za dłonią.',
    'Postaw dłonie po obu stronach stopy, cofnij biodra i wyprostuj przednią nogę, unosząc palce stopy. Teraz rozciąga się tył uda.',
    'W każdej pozycji zostań na kilka spokojnych oddechów, bez sprężynowania, a potem zmień stronę.'
  ],
  'Inchworm': [
    'Stań ze stopami blisko siebie, zrób skłon i oprzyj dłonie o podłogę przed stopami. Jeśli trzeba, ugnij lekko kolana.',
    'Idź dłońmi w przód małymi krokami, aż dojdziesz do podporu przodem. Biodra nie opadają.',
    'Zatrzymaj dłonie i małymi krokami dojdź stopami do rąk, z nogami możliwie prostymi.',
    'Rozciąganie czuć z tyłu ud i w łydkach. Ruszaj się powoli, bez szarpania.'
  ],
  'Arm_Circles': [
    'Stań prosto i unieś wyprostowane ręce w bok, na wysokość barków.',
    'Zataczaj rękami małe koła w przód i stopniowo je powiększaj.',
    'Po chwili zmień kierunek. Barki trzymaj nisko, a tułów nieruchomo.'
  ],
  'Front_Leg_Raises': [
    'Stań bokiem do ściany albo stojaka i przytrzymaj się jedną ręką.',
    'Zrób swobodny wymach wyprostowaną nogą w przód, a potem pozwól jej przejść w tył.',
    'Stopniowo zwiększaj zakres. Tułów zostaje prosto: nie garb się przy wymachu w przód i nie wyginaj pleców przy wymachu w tył.',
    'Po serii zmień nogę.'
  ],
  'Side_Leg_Raises': [
    'Stań przodem do ściany albo stojaka i przytrzymaj się rękami.',
    'Zrób wymach wyprostowaną nogą w bok, a wracając, pozwól jej przejść przed nogą, na której stoisz.',
    'Stopniowo zwiększaj zakres. Tułów zostaje pionowo, a biodra skierowane w przód.',
    'Po serii zmień nogę.'
  ],
  'Kneeling_Hip_Flexor': [
    'Uklęknij na jednym kolanie, a drugą stopę postaw przed sobą, z kolanem nad kostką. Pod kolano możesz podłożyć matę.',
    'Podwiń miednicę i napnij pośladek nogi, na której klęczysz.',
    'Przesuń biodra w przód, aż poczujesz rozciąganie z przodu biodra tylnej nogi. Nie wyginaj dolnej części pleców.',
    'Oddychaj spokojnie i trzymaj pozycję bez sprężynowania, a potem zmień stronę.'
  ],
  'Calf_Stretch_Hands_Against_Wall': [
    'Stań przodem do ściany i oprzyj o nią dłonie. Jedną nogę cofnij o duży krok.',
    'Ustaw tylną stopę palcami w przód i dociśnij piętę do podłogi. Tylne kolano jest proste.',
    'Ugnij przednie kolano i przesuń biodra w stronę ściany, aż poczujesz rozciąganie w łydce tylnej nogi.',
    'Oddychaj spokojnie i trzymaj pozycję bez sprężynowania, a potem zmień nogę.'
  ],
  'Standing_Toe_Touches': [
    'Stań ze stopami na szerokość bioder.',
    'Pochyl się w przód od bioder i pozwól tułowiowi, głowie i rękom zwisać swobodnie. Kolana mogą być lekko ugięte.',
    'Rozciąganie czuć z tyłu ud. Oddychaj spokojnie i nie sprężynuj, by sięgnąć niżej.',
    'Wracaj powoli, z lekko ugiętymi kolanami.'
  ],
  'Leg-Up_Hamstring_Stretch': [
    'Połóż się na plecach. Jedną nogę ugnij i postaw stopę na podłodze.',
    'Unieś drugą nogę, chwyć ją oburącz za udo albo łydkę i prostuj kolano na tyle, na ile możesz.',
    'Przyciągaj nogę do siebie, aż poczujesz rozciąganie z tyłu uda. Biodra i głowa zostają na podłodze.',
    'Oddychaj spokojnie i trzymaj pozycję bez sprężynowania, a potem zmień nogę. Gdy nie sięgasz, przełóż przez stopę ręcznik albo taśmę.'
  ],
  'Ankle_On_The_Knee': [
    'Połóż się na plecach, ugnij kolana i postaw stopy na podłodze.',
    'Oprzyj kostkę jednej nogi na kolanie drugiej, tak by nogi ułożyły się w czwórkę.',
    'Chwyć oburącz udo dolnej nogi i przyciągnij obie nogi do klatki, aż poczujesz rozciąganie w pośladku nogi założonej na wierzch.',
    'Głowę i barki zostaw na podłodze. Oddychaj spokojnie i trzymaj pozycję bez szarpania, a potem zmień stronę.'
  ],
  'Knee_Across_The_Body': [
    'Połóż się na plecach, z jedną nogą wyprostowaną. Drugą ugnij i przenieś kolano na przeciwną stronę ciała.',
    'Przytrzymaj kolano ręką z tej strony, na którą je przenosisz. Drugą rękę odłóż w bok i obróć głowę w jej stronę.',
    'Oba barki zostają na podłodze. Kolano nie musi dotykać podłogi.',
    'Rozciąganie czuć w dolnej części pleców i w pośladku. Oddychaj spokojnie i trzymaj pozycję bez dociskania, a potem zmień stronę.'
  ],
  'Hug_Knees_To_Chest': [
    'Połóż się na plecach i przyciągnij oba kolana do klatki.',
    'Obejmij nogi rękami pod kolanami i dociągnij je delikatnie w stronę barków.',
    'Głowa i barki zostają na podłodze. Rozciąganie czuć w dolnej części pleców i w pośladkach.',
    'Oddychaj spokojnie i trzymaj pozycję bez szarpania.'
  ],
  'Shoulder_Stretch': [
    'Stań albo usiądź prosto i wyciągnij jedną rękę w poprzek klatki, na wysokości barku.',
    'Drugą ręką chwyć ją powyżej łokcia i dociągnij do klatki.',
    'Bark rozciąganej ręki trzymaj nisko i nie skręcaj tułowia. Rozciąganie czuć z tyłu barku.',
    'Oddychaj spokojnie i trzymaj pozycję bez szarpania, a potem zmień rękę.'
  ],
  'Triceps_Stretch': [
    'Unieś jedną rękę nad głowę i ugnij łokieć, tak by dłoń zsunęła się między łopatki.',
    'Drugą ręką chwyć łokieć i dociągnij go delikatnie w stronę głowy.',
    'Nie wyginaj pleców i nie wysuwaj żeber. Rozciąganie czuć z tyłu ramienia.',
    'Oddychaj spokojnie i trzymaj pozycję bez sprężynowania, a potem zmień rękę.'
  ],
  'Standing_Biceps_Stretch': [
    'Stań prosto i spleć dłonie za plecami, z wyprostowanymi rękami.',
    'Obróć dłonie wnętrzem w dół i unoś ręce za sobą, bez pochylania tułowia.',
    'Zatrzymaj się, gdy poczujesz rozciąganie w bicepsach i z przodu barków.',
    'Oddychaj spokojnie i trzymaj pozycję bez sprężynowania.'
  ],
  'Side_Neck_Stretch': [
    'Usiądź albo stań prosto, z rozluźnionymi barkami.',
    'Przechyl głowę w bok, zbliżając ucho do barku. Drugi bark zostaje nisko.',
    'Możesz położyć dłoń na głowie i pozwolić, by jej ciężar pogłębił pozycję. Nie ciągnij.',
    'Rozciąganie czuć z boku szyi. Oddychaj spokojnie i trzymaj pozycję, a potem zmień stronę.'
  ],
  'Kneeling_Forearm_Stretch': [
    'Uklęknij i oprzyj dłonie płasko o podłogę przed kolanami, palcami skierowanymi w stronę kolan.',
    'Z wyprostowanymi łokciami cofaj powoli biodra w stronę pięt. Dłonie zostają płasko na podłodze.',
    'Zatrzymaj się, gdy poczujesz rozciąganie po wewnętrznej stronie przedramion i w nadgarstkach.',
    'Oddychaj spokojnie i trzymaj pozycję bez sprężynowania.'
  ],
  'Standing_Lateral_Stretch': [
    'Stań trochę szerzej niż biodra, z lekko ugiętymi kolanami. Jedną dłoń oprzyj na biodrze.',
    'Drugą rękę unieś nad głowę i pochyl tułów w bok, w stronę ręki opartej na biodrze.',
    'Nie pochylaj się w przód ani w tył, a ciężar trzymaj równo na obu nogach. Rozciąganie czuć z boku tułowia.',
    'Oddychaj spokojnie i trzymaj pozycję bez sprężynowania, a potem zmień stronę.'
  ],
  'Superman': [
    'Połóż się na brzuchu, z rękami wyciągniętymi przed siebie i wyprostowanymi nogami.',
    'Unieś jednocześnie ręce, klatkę i nogi nad podłogę. Patrz w dół, by nie zadzierać głowy.',
    'Wytrzymaj chwilę z napiętymi pośladkami i plecami, a potem opuść się powoli.',
    'Unoś się tylko tak wysoko, jak możesz bez szarpania.'
  ],
  'Stomach_Vacuum': [
    'Stań prosto, z dłońmi na biodrach. Możesz też ćwiczyć w klęku podpartym albo leżąc na plecach.',
    'Weź wdech, a potem wypuść powoli całe powietrze.',
    'Na wydechu wciągnij brzuch jak najgłębiej, jakby pępek miał dotknąć kręgosłupa, i trzymaj.',
    'W trakcie trzymania oddychaj płytko. Potem rozluźnij brzuch i weź spokojny wdech.'
  ],
  'Scissor_Kick': [
    'Połóż się na plecach, z rękami wzdłuż ciała albo pod pośladkami. Dociśnij dolną część pleców do podłogi.',
    'Unieś prawie wyprostowane nogi tuż nad podłogę.',
    'Unoś jedną nogę wyżej, a drugą opuszczaj, i płynnie je zamieniaj, bez odkładania stóp.',
    'Gdy dolna część pleców odrywa się od podłogi, trzymaj nogi wyżej.'
  ],
  'Toe_Touchers': [
    'Połóż się na plecach i unieś nogi do pionu, z lekko ugiętymi kolanami. Ręce wyciągnij w stronę stóp.',
    'Unieś barki i łopatki nad podłogę, sięgając dłońmi do palców stóp. Dolna część pleców zostaje na podłodze.',
    'Opuść się powoli, bez odkładania głowy do końca. Nogi zostają nieruchomo, bez bujania.'
  ],
  'Quadriceps-SMR': [
    'Połóż się przodem i oprzyj na przedramionach. Wałek podłóż pod przód jednego uda.',
    'Rozluźnij nogę i przesuwaj się powoli na wałku od miejsca nad kolanem do biodra.',
    'W miejscu, które jest wyraźnie napięte, zatrzymaj się na kilka oddechów.',
    'Nacisk zmieniaj tym, ile ciężaru zostawiasz na rękach i drugiej nodze. Potem zmień nogę.'
  ],
  'Hamstring-SMR': [
    'Usiądź z wałkiem pod tyłem jednego uda. Dłonie oprzyj za sobą, a drugą stopę postaw na podłodze.',
    'Unieś biodra i przesuwaj się powoli na wałku od pośladka do miejsca nad kolanem.',
    'W napiętym miejscu zatrzymaj się na kilka oddechów, z rozluźnioną nogą.',
    'Żeby zwiększyć nacisk, połóż drugą nogę na tej rolowanej. Potem zmień stronę.'
  ],
  'Calves-SMR': [
    'Usiądź z wałkiem pod łydką jednej nogi. Dłonie oprzyj za sobą.',
    'Unieś biodra i przesuwaj się powoli na wałku od miejsca nad kostką do miejsca pod kolanem.',
    'Obróć stopę lekko do środka i na zewnątrz, by objąć boki łydki. W napiętym miejscu zatrzymaj się na kilka oddechów.',
    'Żeby zwiększyć nacisk, załóż drugą nogę na tę rolowaną. Potem zmień stronę.'
  ],
  'Iliotibial_Tract-SMR': [
    'Połóż się na boku i podłóż wałek pod zewnętrzną stronę uda. Oprzyj się na przedramieniu.',
    'Górną nogę postaw stopą na podłodze przed sobą: nią regulujesz nacisk.',
    'Przesuwaj się powoli na wałku od biodra do miejsca nad kolanem.',
    'W napiętym miejscu zatrzymaj się na kilka oddechów. Potem zmień stronę.'
  ],
  'Piriformis-SMR': [
    'Usiądź na wałku i oprzyj dłonie za sobą. Załóż kostkę jednej nogi na kolano drugiej.',
    'Przechyl się na pośladek nogi założonej na wierzch.',
    'Przesuwaj się powoli po pośladku małymi ruchami. W napiętym miejscu zatrzymaj się na kilka oddechów.',
    'Potem zmień stronę.'
  ],
  'Latissimus_Dorsi-SMR': [
    'Połóż się na boku, z wałkiem pod pachą, i wyciągnij dolną rękę nad głowę.',
    'Odchyl się lekko do tyłu, tak by wałek leżał pod bokiem pleców, tuż za pachą.',
    'Przesuwaj się powoli w dół, do wysokości dolnych żeber, i z powrotem.',
    'W napiętym miejscu zatrzymaj się na kilka oddechów. Potem zmień stronę.'
  ],
  'Rhomboids-SMR': [
    'Połóż się na plecach, z wałkiem w poprzek pod łopatkami. Ugnij kolana i postaw stopy na podłodze.',
    'Skrzyżuj ręce na klatce, tak by łopatki się rozsunęły, i unieś biodra.',
    'Przesuwaj się powoli, odpychając się stopami, od dołu łopatek do górnej części pleców.',
    'Nie schodź wałkiem na dolną część pleców ani na szyję. W napiętym miejscu zatrzymaj się na kilka oddechów.'
  ],
  'outdoor-running': [
    'Zacznij od marszu albo bardzo wolnego truchtu.',
    'Biegnij z wyprostowanym tułowiem, wzrokiem przed siebie i rozluźnionymi barkami. Ręce ugięte w łokciach pracują wzdłuż ciała.',
    'Stawiaj stopy pod sobą, krótkim krokiem, zamiast sięgać nogą daleko w przód.',
    'Trzymaj tempo, przy którym oddychasz równo. Na koniec przejdź do marszu.'
  ],
  'outdoor-walking': [
    'Idź żwawym krokiem, z wyprostowanym tułowiem i wzrokiem przed siebie.',
    'Stawiaj stopę od pięty i przetaczaj ją do palców.',
    'Ręce ugięte w łokciach pracują naprzemiennie z nogami. Barki zostają rozluźnione.',
    'Tempo zmieniaj długością i szybkością kroku albo wybierając trasę pod górę.'
  ],
  'running-sprint': [
    'Zrób porządną rozgrzewkę: trucht, wymachy nóg i kilka przebieżek z rosnącą prędkością.',
    'Rusz z lekkiego pochylenia w przód i przyspieszaj, odpychając się mocno od podłoża.',
    'Biegnij na przodostopiu, z wysoko prowadzonymi kolanami. Ręce ugięte w łokciach pracują energicznie w przód i w tył.',
    'Po odcinku wyhamuj stopniowo i odpocznij w marszu, zanim ruszysz ponownie.'
  ],
  'ski-ergometer': [
    'Stań przodem do maszyny, ze stopami na szerokość bioder, i chwyć uchwyty nad głową, z lekko ugiętymi łokciami.',
    'Pociągnij uchwyty w dół, zginając tułów i cofając biodra, jak przy odepchnięciu kijkami. Kolana uginają się tylko lekko.',
    'Dokończ ruch, prowadząc dłonie obok ud, za biodra.',
    'Wyprostuj się i unieś ręce z powrotem nad głowę. Pracuje całe ciało: nie ciągnij samymi rękami.'
  ],
  'high-knees': [
    'Stań prosto i zacznij biec w miejscu albo powoli w przód.',
    'Unoś kolana na wysokość bioder i ląduj na przodostopiu, pod sobą.',
    'Ręce ugięte w łokciach pracują naprzemiennie z nogami.',
    'Tułów trzymaj pionowo: nie odchylaj się do tyłu, gdy kolano idzie w górę. Krok jest krótki, a rytm szybki.'
  ],
  'butt-kicks': [
    'Stań prosto i zacznij biec w miejscu albo powoli w przód.',
    'Przy każdym kroku uginaj mocno kolano, tak by pięta zbliżała się do pośladka. Uda zostają prawie pionowo.',
    'Ląduj na przodostopiu, a ręce ugięte w łokciach prowadź jak w biegu.',
    'Tułów trzymaj prosto, z lekkim pochyleniem w przód. Krok jest krótki, a rytm szybki.'
  ],
  'bear-crawl': [
    'Uklęknij i oprzyj dłonie pod barkami, a kolana pod biodrami. Podwiń palce stóp i unieś kolana tuż nad podłogę.',
    'Rusz w przód, przestawiając jednocześnie prawą rękę i lewą stopę, a potem lewą rękę i prawą stopę.',
    'Rób małe kroki. Plecy zostają płasko, a biodra nisko i bez kołysania na boki.',
    'Tak samo możesz iść w tył i w bok.'
  ],
  'dumbbell-thruster': [
    'Stań trochę szerzej niż biodra i trzymaj hantle przy barkach, dłońmi do siebie, z łokciami skierowanymi w przód.',
    'Zejdź do pełnego przysiadu, z prostymi plecami i piętami na podłodze.',
    'Wstań dynamicznie i wykorzystaj rozpęd, by jednym ruchem wycisnąć hantle nad głowę.',
    'Opuść je do barków i płynnie przejdź do kolejnego przysiadu.'
  ],
  'wall-ball': [
    'Stań przodem do ściany, mniej więcej na długość ręki od niej, i trzymaj piłkę oburącz pod brodą, z łokciami pod piłką.',
    'Zejdź do pełnego przysiadu, z tułowiem możliwie pionowo i piętami na podłodze.',
    'Wstań dynamicznie i wyrzuć piłkę w górę, w wybrany punkt na ścianie.',
    'Złap piłkę na ugięte ręce i od razu zejdź do kolejnego przysiadu.'
  ],
  'butterfly-stretch': [
    'Usiądź prosto, złącz podeszwy stóp i przyciągnij pięty do siebie na tyle, na ile jest wygodnie.',
    'Chwyć stopy dłońmi i pozwól kolanom opadać na boki.',
    'Żeby pogłębić pozycję, pochyl tułów w przód od bioder, z prostymi plecami. Nie dociskaj kolan rękami.',
    'Rozciąganie czuć po wewnętrznej stronie ud. Oddychaj spokojnie i trzymaj pozycję bez sprężynowania.'
  ],
  'pigeon-stretch': [
    'Z klęku podpartego wysuń jedno kolano w przód, do dłoni po tej samej stronie, a stopę przesuń w stronę drugiej dłoni.',
    'Drugą nogę wyprostuj za sobą i opuść biodra. Oba biodra są skierowane w przód.',
    'Oprzyj się na rękach albo zejdź na przedramiona i pochyl tułów nad przednią nogą.',
    'Rozciąganie czuć w pośladku przedniej nogi. Jeśli biodro wisi w powietrzu, podłóż pod nie zwinięty koc.',
    'Oddychaj spokojnie i trzymaj pozycję bez sprężynowania, a potem zmień stronę.'
  ],
  'hip-90-90-stretch': [
    'Usiądź na podłodze. Jedną nogę ułóż przed sobą, a drugą z boku, obie ugięte w kolanach do kąta prostego.',
    'Przednia goleń leży w poprzek przed tułowiem, a tylna jest skierowana do tyłu. Wyprostuj plecy, dłonie możesz oprzeć o podłogę.',
    'Pochyl tułów w przód od bioder, nad przednią goleń, aż poczujesz rozciąganie w pośladku przedniej nogi.',
    'Oddychaj spokojnie i trzymaj pozycję bez sprężynowania. Żeby zmienić stronę, przenieś kolana na drugą stronę bez odrywania pięt.'
  ],
  'couch-stretch': [
    'Uklęknij tyłem do ławki albo ściany i oprzyj o nią grzbiet jednej stopy. Kolano tej nogi leży na macie, blisko ławki.',
    'Drugą nogę postaw przed sobą, stopą płasko na podłodze.',
    'Podwiń miednicę, napnij pośladek i prostuj tułów do pionu, aż poczujesz rozciąganie z przodu uda i biodra.',
    'Nie wyginaj dolnej części pleców. Im dalej kolano od ławki, tym łatwiej.',
    'Oddychaj spokojnie i trzymaj pozycję bez sprężynowania, a potem zmień nogę.'
  ],
  'standing-quad-stretch': [
    'Stań prosto. Dla równowagi możesz przytrzymać się ściany.',
    'Ugnij jedną nogę i chwyć stopę ręką z tej samej strony. Przyciągnij piętę w stronę pośladka.',
    'Kolana trzymaj blisko siebie, podwiń miednicę i wypchnij lekko biodro w przód. Rozciąganie czuć z przodu uda.',
    'Oddychaj spokojnie i trzymaj pozycję bez sprężynowania i wyginania pleców, a potem zmień nogę.'
  ],
  'cobra-stretch': [
    'Połóż się na brzuchu, z wyprostowanymi nogami i dłońmi na podłodze pod barkami.',
    'Odepchnij się rękami i unieś klatkę, zostawiając biodra na podłodze. Łokcie mogą zostać lekko ugięte.',
    'Barki trzymaj nisko, z dala od uszu, i patrz przed siebie. Rozciąganie czuć w brzuchu.',
    'Unoś się tylko tak wysoko, jak jest wygodnie dla dolnej części pleców. Oddychaj spokojnie i trzymaj pozycję bez sprężynowania.'
  ],
  'quadruped-thoracic-rotation': [
    'Uklęknij i oprzyj dłonie pod barkami, a kolana pod biodrami. Jedną dłoń połóż z tyłu głowy.',
    'Skieruj łokieć tej ręki w dół, w stronę ręki, na której się opierasz.',
    'Obróć klatkę i poprowadź łokieć jak najwyżej w górę. Wzrok idzie za łokciem.',
    'Biodra zostają nad kolanami: obraca się górna część pleców, nie miednica. Ruszaj się powoli, a po serii zmień stronę.'
  ],
  'wall-slides': [
    'Stań plecami do ściany, ze stopami kawałek od niej. Oprzyj o ścianę pośladki, plecy i tył głowy.',
    'Unieś ręce w bok, z łokciami ugiętymi do kąta prostego na wysokości barków. Łokcie i grzbiety dłoni dotykają ściany.',
    'Przesuwaj ręce po ścianie w górę, aż prawie się wyprostują, a potem ściągnij łokcie w dół, w stronę żeber.',
    'Żebra nie wysuwają się w przód, a plecy nie odrywają się od ściany. Idź tylko tak wysoko, jak ręce zostają przy ścianie.'
  ],
  'scapular-push-up': [
    'Przyjmij podpór przodem: dłonie pod barkami, ręce proste, ciało w jednej linii.',
    'Bez zginania łokci pozwól klatce opaść między barki, aż łopatki zbliżą się do siebie.',
    'Odepchnij podłogę i rozsuń łopatki, wypychając górną część pleców w górę.',
    'Ruch jest krótki: łokcie zostają proste, a biodra się nie ruszają. Łatwiej jest z kolanami na podłodze.'
  ],
  'doorway-chest-stretch': [
    'Stań bokiem do ściany albo futryny drzwi. Oprzyj o nią dłoń i przedramię, z łokciem ugiętym na wysokości barku.',
    'Zrób mały krok w przód nogą bliższą ścianie i obróć tułów od opartej ręki.',
    'Zatrzymaj się, gdy poczujesz rozciąganie w klatce i z przodu barku. Bark nie unosi się do ucha.',
    'Oddychaj spokojnie i trzymaj pozycję bez sprężynowania, a potem zmień stronę.'
  ],
  'kneeling-lat-stretch': [
    'Uklęknij przed ławką i oprzyj na niej łokcie albo dłonie, na szerokość barków. Zamiast ławki możesz wyciągnąć ręce daleko przed siebie na podłodze.',
    'Cofnij biodra w stronę pięt i opuść klatkę między ręce.',
    'Zatrzymaj się, gdy poczujesz rozciąganie w bokach pleców i pod pachami. Nie wyginaj mocno dolnej części pleców.',
    'Oddychaj spokojnie i trzymaj pozycję bez sprężynowania.'
  ],
  'half-kneeling-ankle-mobilization': [
    'Uklęknij na jednym kolanie przodem do ściany. Przednią stopę postaw płasko, z palcami kilka centymetrów od ściany.',
    'Przesuwaj przednie kolano w przód, nad palce stopy, aż dotknie ściany albo pięta zacznie się odrywać.',
    'Pięta zostaje na podłodze, a kolano idzie w linii stopy, nie do środka. Rozciąganie czuć w dole łydki.',
    'Wróć i powtórz powoli. Gdy kolano łatwo dotyka ściany, odsuń stopę odrobinę dalej. Potem zmień nogę.'
  ]
}
