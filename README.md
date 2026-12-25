# Baseline

Jedna aplikacja do codziennych nawyków, treningu siłowego, żywienia, dziennika i planu dnia, z asystentem AI. Działa w przeglądarce, instaluje się na telefonie jako PWA, a na Androidzie jest też aplikacją we Flutterze. Backend jest osobnym API w TypeScripcie z kontraktem OpenAPI, z którego korzystają oba klienty.

Jest dla osób, które czują się dobrze i chcą się rozwijać: budować nawyki, nabierać siły, dobrze jeść i spać, dobrze wykorzystywać dni. Podpowiedzi opierają się na badaniach zdrowych dorosłych, z podanym źródłem i uczciwą oceną siły dowodów, a asystent pomaga zobaczyć to we własnych danych. Baseline nie leczy i nie zastępuje lekarza ani terapeuty.

<p align="center">
  <a href="https://github.com/nei7/baseline/releases/latest"><img src="https://img.shields.io/github/v/release/nei7/baseline?style=for-the-badge&label=Pobierz%20na%20Androida&color=0f766e" alt="Pobierz najnowszą wersję na Androida"></a>
</p>

<p align="center">
  <img src="docs/readme/aplikacja.gif" width="300" alt="Nagranie z aplikacji: przewijanie ekranu „Dziś”, odhaczanie nawyków, dziennik jedzenia i zaliczanie serii w trakcie treningu">
</p>

| Twój dzień | Trening | Sen |
|:---:|:---:|:---:|
| <img src="docs/readme/dzis.webp" width="250" alt="Ekran „Dziś”: nastrój, ocena snu, regeneracja, obciążenie i cele"> | <img src="docs/readme/trening.webp" width="250" alt="Trening w trakcie: trzy zaliczone serie przysiadu i odliczanie przerwy"> | <img src="docs/readme/sen.webp" width="250" alt="Jedna noc: fazy snu, tętno i HRV oraz godziny zaśnięcia i pobudki"> |
| Nawyki, nastrój i cele na jednym ekranie | Podpowiedź ciężaru i licznik przerwy | Fazy snu, tętno i HRV z opaski albo zegarka |
| **Jedzenie** | **Przepisy** | **Postępy** |
| <img src="docs/readme/jedzenie.webp" width="250" alt="Dziennik jedzenia: energia, białko, tłuszcz i węglowodany wobec celu"> | <img src="docs/readme/przepis.webp" width="250" alt="Przepis na pieczonego łososia z oceną dla zdrowia i wartościami porcji"> | <img src="docs/readme/postepy.webp" width="250" alt="Postępy: poziom, cztery obszary i wyzwania tygodnia"> |
| Kalorie i makroskładniki wobec Twojego celu | Gotowanie krok po kroku i ocena dania | Poziomy i wyzwania tygodnia |

Na zrzutach są wymyślone dane.

## Pobierz

1. Na telefonie z Androidem 7.0 albo nowszym otwórz [najnowsze wydanie](https://github.com/nei7/baseline/releases/latest) i pobierz plik `.apk`. Android zapyta, czy pozwolić na instalację z tego źródła.
2. Aplikacja potrzebuje serwera, na którym są Twoje dane. Jeśli ktoś dał Ci zaproszenie, wybierz „Mam zaproszenie” i wklej link. Jeśli nie, postaw własny serwer: potrzebny jest Docker i domena, a robi to [jedno polecenie](#zwykły-serwer).
3. Zaloguj się adresem swojego serwera. Ten sam adres otwiera Baseline w przeglądarce, także na iPhonie i komputerze.

Wspólnego, publicznego serwera nie ma.

## Stan

Gotowe:

- **Fundament (etap 0):** logowanie na zaproszenie, profil i onboarding, księga aktywności z poziomami, powłoka aplikacji na telefon i komputer, instalacja jako PWA.
- **Dziś, nawyki, check-in (etap 1):** nawyki z harmonogramem, intencją i wersją minimum, biblioteka nawyków ze źródłami i oceną siły dowodów, spójność i wybaczająca seria, check-in nastroju, tryb gorszego dnia, praca bez połączenia z kolejką zmian na urządzeniu, kopie zapasowe bazy.

- **Trening (etap 2):** katalog 1058 ćwiczeń (602 z polską nazwą i opisem wykonania krok po kroku, 126 z nich z rysunkami początku i końca ruchu), z pokazanymi na sylwetce mięśniami, które pracują i które pomagają, i własne ćwiczenia ze zdjęciem, opisem krok po kroku i linkiem do filmu na YouTube, własne plany, podgląd ćwiczenia w trakcie treningu, szukanie po rodzaju (siłowe, rozciąganie i mobilność, rolowanie, cardio, skoki i dynamika) i po partii: grupie (np. plecy), mięśniu albo jego części (np. górna klatka, tył barków), logowanie serii z podpowiedzią ciężaru i licznikiem przerwy, działające bez zasięgu, minutnik ćwiczeń na czas, który sam zapisuje serię i włącza przerwę, rekordy, historia, wykres szacowanego 1RM, twarde serie na partię w tygodniu, z podziałem na jej części, waga z trendem i obwody.

- **Dziennik i samopoczucie (etap 3):** dziennik z siedmioma rodzajami wpisów (także bez połączenia), wykres nastroju z check-inów. Nawyki mogą zaliczać się same, według reguły.

- **Jedzenie (etap 4, rdzeń):** katalog 6443 produktów ogólnych z makro- i mikroskładnikami (478 z polską nazwą; wyszukiwanie po polsku i po angielsku, także bez polskich liter i w innej odmianie słowa), własne produkty z etykiety, dziennik posiłków na wagę albo szybkim wpisem samych liczb, także bez połączenia (z ostatnio jedzonych), cele dzienne z kalkulatora, który mówi, na czym się opiera, i nie schodzi poniżej potrzeb spoczynkowych.

- **Plan (etap 5):** zadania i wydarzenia z dniem, godziną, ważnością i potrzebną energią, skrzynka na zadania bez dnia, powtarzanie (kolejna runda powstaje po odhaczeniu, spóźnione nie mnożą się w kolejce), kalendarz miesiąca pokazujący plan razem z treningami, oceny aktywności przed i po, a w gorszy dzień ekran „Dziś” zostawia tylko lekkie zadania. Działa bez połączenia.

- **Asystent AI (etap 6):** rozmowa, w której model sam zagląda do danych (tylko tych, na które jest zgoda, osobno dla każdej części), proponuje zadania, wydarzenia, nawyki, plany treningowe, ćwiczenia, przepisy, wpisy posiłków i zakupy jako karty do zatwierdzenia (także na podstawie promocji), oraz podsumowania dnia i tygodnia z liczbami policzonymi przez aplikację. Tydzień ma też pełny przegląd: obszar po obszarze, dzień po dniu, obok tygodnia wcześniej, pisany na przycisk albo sam w poniedziałek, jeśli osoba to włączy. Numery pomocy pojawiają się od razu po słowach o śmierci lub samookaleczeniu, bez czekania na model. Miesięczny limit kosztu na osobę.

  Sprawdzone na atrapie API mówiącej jego formatem, przez prawdziwe SDK. Rozmowy z prawdziwym modelem jeszcze nie było: wymaga klucza.

- **Inne asystenty (MCP):** Claude albo inny asystent AI, podłączony kluczem z Ustawień, czyta te części danych, na które jest zgoda, a po włączeniu także dodaje, odhacza i zmienia. Niczego nie usuwa, a każdą zmianę da się przywrócić. Opis niżej, w „Inne asystenty (MCP)”.

- **Postępy (etap 7):** poziom i cztery obszary, wyzwania tygodnia dobrane do średniej z ostatnich tygodni, cele wagi i ciężaru z prognozą przy obecnym tempie (bez celów poniżej granicy niedowagi WHO), mapa roku, osiągnięcia za pojawianie się, także za powrót po przerwie. Przypomnienia push o planie, treningu i check-inie, a po włączeniu także o nawykach o ich godzinie, tylko gdy jest o czym, bez danych w treści. Pod powiadomieniem są przyciski: nawyk odhacza się bez otwierania aplikacji, a przypomnienie można odłożyć o godzinę albo wyciszyć na dziś. Prawdziwego dostarczenia powiadomienia jeszcze nie sprawdzono: wymaga kluczy i HTTPS.

- **Utwardzenie (etap 8):** hamulec na zgadywanie haseł (na konto i na adres), polityka bezpieczeństwa stron, która nie dopuszcza obcych skryptów, zmiana hasła, pobranie wszystkich swoich danych w jednym pliku i usunięcie konta razem z każdym wierszem.

- **Jedzenie i trening, część zaawansowana:** witaminy i minerały jako średnia z 7 lub 28 dni wobec wartości EFSA, z informacją, ilu danych brakuje; przepisy, które stają się zwykłym produktem; posiłek „jak dzień wcześniej”; zapotrzebowanie policzone z własnego dziennika i wagi. W treningu: dokładanie ciężaru, gdy zapas powtórzeń był wyraźnie większy niż w planie, oraz rozpoznawanie ćwiczenia, które stoi w miejscu, z propozycją lżejszej sesji i uczciwym opisem, jak mało o niej wiadomo.

- **Przepisy i zakupy:** przepis ze składnikami (gramy i miary: łyżki, sztuki, puszki) i krokami dodawanymi po kolei, każdy z własnym minutnikiem i zdjęciem, oraz ze zdjęciem gotowego dania. Ekran gotowania prowadzi krok po kroku, przelicza porcje i nie gasi ekranu, a minutniki widać w całej aplikacji. Do tego 47 gotowych przepisów, które można zmienić po swojemu, i lista zakupów ułożona działami sklepu, działająca bez zasięgu: składniki z kilku przepisów sumują się na niej same. Każde danie ma ocenę dla zdrowia liczoną ze składników: na liście (z filtrem „Ocena od 70”), na stronie przepisu i w kreatorze posiłków, a w przeglądarce także na żywo podczas pisania przepisu. List zakupów może być wiele: każda to karta z nazwą i liczbą rzeczy do kupienia, a przy dodawaniu z przepisu wybiera się, na którą trafią składniki. Główna lista zawsze zostaje.
- **Jadłospisy:** od 1 do 14 dni jedzenia pod jedną nazwą, bez dat, z przepisów i produktów. Puste posiłki może wypełnić propozycja: dobiera przepisy do celu energii i białka, bez AI, i niczego nie zmienia, dopóki się jej nie przyjmie. Na 47 gotowych przepisach (cele od 1600 do 3500 kcal, 7 i 14 dni) dzień różnił się od celu energii średnio o 2%, a najwyżej o 7%. Bez mięsa wychodzi gorzej: do 15% różnicy, dania się powtarzają, a białka bywa wyraźnie mniej niż w celu. Jadłospis i każdy jego dzień mają ocenę dla zdrowia: średnią ocen tego, co w nich jest, ważoną energią, jak u autorów Food Compass. Osobno widać energię i białko obok celów oraz witaminy, których jest mało. Z jadłospisu robi się listę zakupów na wybrane dni i liczbę osób, a dzień albo posiłek można zapisać w dzienniku. Dziennik oceny nie ma.

- **Sklepy (tylko w przeglądarce):** sklepy w pobliżu wpisanego miejsca albo własnej lokalizacji, z odległością, adresem i godzinami.

- **Produkty i promocje (tylko w przeglądarce):** na jednej stronie „Produkty” stoi jedzenie i picie z 28 sieci i sklepów internetowych, razem z promocjami osoby. Są wśród nich Biedronka, Lidl, Dino, Żabka, Carrefour, Auchan, E.Leclerc, Kaufland, Netto, Aldi, Stokrotka, Intermarché, Spar, Społem, Lewiatan i Frisco, a wszystkie, z liczbami, wymienia tabela „Sieci i sklepy internetowe” niżej. 25 grudnia 2026 było to 188 415 produktów i 86 770 różnych rzeczy, bo to samo sprzedaje wiele sieci. Taka rzecz stoi na liście raz, z dopiskiem, ile innych sieci ją ma, a im jest ich więcej, tym jest wyżej. Alkoholu, karmy dla zwierząt i rzeczy do domu tu nie ma. Wyszukiwanie rozumie odmianę („jajka” znajdują „Jaja”), znaki w nazwach („lays” to „Lay's”) i wielkość zapisaną na różne sposoby („woda 1,5 l”). Do tego dochodzą rzeczy marek własnych, które zna tylko Open Food Facts. O nich nikt nie mówi, czy są jeszcze w sprzedaży: karta to pisze i podaje miesiąc ostatniego zdjęcia, stoją na końcu, a filtr „Potwierdzone w sklepie” je chowa. Karta mówi, z którego sklepu i działu jest produkt, ile kosztuje i skąd jest ta cena, do kiedy trwa promocja i co trzeba zrobić, żeby ją dostać („przy zakupie 3”, „z aplikacją”). Promocja i produkt, o którym jest, to jedna karta, także gdy promocji na niego jest kilka (inna cena, inne dni albo ta sama odczytana dwa razy): karta pokazuje tę, która trwa dziś, a pod nią pozostałe. Poprawić albo usunąć je można na stronie produktu. Rzecz z gazetki, ze strony sieci albo z wpisanej promocji zostaje na stronie jako produkt jeszcze 90 dni po końcu ostatniej promocji: karta mówi wtedy „Ostatnio w promocji: …”, nie liczy się do filtra „W promocji”, a jej cena to cena sklepu, cena wpisana przez Ciebie albo cena sprzed promocji. „Usuń z produktów” zdejmuje ją razem z jej promocjami. Produkty można filtrować (sklep, promocja, cena, dział, cechy, ocena), ułożyć od najtańszych, od najwyższej oceny albo od najwięcej białka za złotówkę i dodać do listy zakupów. Pasek na dole mówi, ile rzeczy jest na liście i ile to około kosztuje. Cenę ma 92 na 100 produktów, a reszta ma napis „Bez ceny” i miejsce na własną. Sieci, które nie mają spisu na własnej stronie albo nie dają go programom, czytamy u tych, którzy z nich dowożą (Glovo, Wolt, Pyszne.pl i Bolt). Karta mówi, skąd jest cena, bo przy dostawie bywa drożej niż w sklepie. Pod wynikami wyszukiwania stoją „Inne produkty z Open Food Facts”: bez sklepu i ceny, ale można je dodać do listy. Szuka ich własny serwer w swojej kopii, więc wpisane słowa nigdzie nie idą. Produkty wczytuje raz osoba, która prowadzi serwer (`catalog:shop-products` albo `catalog:take-lists`): bez tego na stronie są tylko rzeczy z promocji. Potem serwer sam sprawdza raz na tydzień, co nowe.

  Karta prowadzi do **strony produktu**, która ma własny adres i działa także po odświeżeniu i bez zasięgu. Jest na niej wszystko, co aplikacja o nim wie: zdjęcie, cena i skąd jest, ocena z powodami, wartości w 100 g i w całym opakowaniu, skład rozpisany na składniki, Twoje sklepy tej sieci, ta sama rzecz w innych sieciach i inne o tej samej nazwie, wszystkie promocje, historia cen, wielkość i kod kreskowy, podobne produkty (przy tańszych widać, o ile) i przepisy, w których można go użyć. Czego nie wiadomo, strona mówi wprost, na przykład że nie wiemy, czy produkt leży dziś na półce.

  **Historia cen** jest przy każdym produkcie. Składają się na nią wszystkie promocje, jakie aplikacja o nim zna, ceny sprzed tych promocji, ceny ze stron i sklepów internetowych sieci i od tych, którzy z nich dowożą (serwer dopisuje je przy każdym odświeżeniu i trzyma przez dwa lata, także wtedy, gdy produkt na jakiś czas zniknie ze strony), ceny wpisane przez Ciebie, także z wcześniejszą datą, i ceny z Open Prices po kodzie kreskowym. Wykres pojawia się, gdy cena choć raz się zmieniła. Historia zaczyna się od dnia, w którym aplikacja pierwszy raz zobaczyła cenę, bo wcześniejszych cen sieci nie publikują. Ile rzecz kosztowała między znanymi dniami, aplikacja nie zgaduje. Przy części cen sieć podaje ostatni dzień: karta go pokazuje, a po nim taka cena już się nie liczy.

  Karta i strona produktu pokazują wartości w 100 g i ocenę dla zdrowia, a strona także skład. Skład jest rozłożony na pojedyncze substancje w kolejności z etykiety: przy każdej jest procent, jeśli go podano, a przy dodatku numer E i to, po co go dodano. Dodane witaminy, składniki mineralne i aminokwasy stoją razem, a skład słowo w słowo jest pod spodem. Czego nie wiemy, o tym strona mówi. Przy każdej z tych rzeczy widać, skąd jest. Pierwszeństwo ma strona sieci. Gdy ona milczy, bierzemy je kolejno ze strony producenta (po kodzie kreskowym albo po całej nazwie z marką), po kodzie kreskowym od innej sieci albo sklepu, który ma tę samą rzecz, i z Open Food Facts, a potem z kopii Open Food Facts dla tego samego produktu (po wszystkich słowach nazwy albo po całym składzie). Kilka rodzajów na jednej karcie („różne rodzaje”, „Borówka, żurawina”) nie dostaje składu jednego z nich. Dla prostych produktów, takich jak marchew czy masło, są typowe wartości z tabel USDA. Dopiero potem szacujemy je ze składu i z podobnych produktów, a karta mówi wtedy „ok.”. Z szacunku nie robimy cech z etykiety. Promocja, przy której nikt nie wskazał produktu, dostaje wartości i ocenę z samej nazwy, według tych samych reguł. Kilka rzeczy pod jedną nazwą („Cola lub Cola Zero”, „wszystkie wędliny”) nie dostaje żadnych, bo nie wiadomo, o którą chodzi, a wartości, których rzecz mieć nie może (0 kcal w pizzy), pomijamy, nawet gdy podaje je sklep.

  **Ocena dla zdrowia** od 1 do 100 pochodzi z metody Food Compass 2.0 (Barrett i in., Nature Food 2024), a nie z Nutri-Score. Liczy nie tylko wartości w 100 g, ale też skład: ile w produkcie warzyw, owoców, pełnego ziarna, orzechów albo ryb, jakie ma dodatki i jak bardzo jest przetworzony (według NOVA). Autorzy metody dzielą jedzenie na trzy grupy, a karta podaje je neutralnymi słowami, bez czerwieni: „na co dzień” (od 70), „z umiarem” (31–69) i „od czasu do czasu” (do 30). Strona produktu mówi, co ocenę podnosi, a co obniża. Nie oceniamy wody, kawy, herbaty, przypraw, jedzenia dla małych dzieci ani suplementów. Dowody są słabe, bo to związek z badania obserwacyjnego, a nie wynik eksperymentu, i ekran to mówi. Dokładność jest opisana w tabeli źródeł danych. Biały ryż, jasne kasze i makaron nie tracą punktów za oczyszczone ziarno, inaczej niż u autorów: duże badania nie powiązały białego ryżu z chorobami serca ani z wcześniejszą śmiercią. Biały ryż wychodzi pośrodku skali, a brązowy i kasze wyżej. Ekran mówi, że to nasza zmiana, i podaje badania.

  **Witaminy i składniki mineralne** stoją przy każdym produkcie, o którym wiadomo dość, i przy każdym daniu: ile ich jest w 100 g albo w porcji i jaka to część ilości, która wystarcza zdrowym dorosłym na dzień (EFSA). Etykiety ich nie podają, więc serwer liczy je ze składu i z tabel USDA, a ekran mówi, że to szacunek. Gdy składu nie znamy, bierzemy to, w czym podobne produkty są zgodne. Witaminy dodane przez producenta są wymienione bez ilości, a te, o których za mało wiadomo, z nazwy. Strat przy gotowaniu nie odejmujemy, ale piszemy, jak duże bywają. Przepis ma też tabelę wartości odżywczych w porcji i w 100 g, z „co najmniej” tam, gdzie któryś składnik czegoś nie podaje. Taka sama tabela i witaminy dla wybranej ilości są w oknie dodawania produktu do posiłku, a sama tabela także przy „Innych produktach z Open Food Facts”. Przepisy i okno dodawania pokazują to samo w przeglądarce i na telefonie.

  **Ocena dania** to ta sama miara, liczona z tego, co składniki wnoszą razem, a nie średnia ich ocen. Strona przepisu mówi, co ocenę podnosi i obniża, i wymienia z nazwy składniki, które robią to najmocniej. Składnik, o którym aplikacja za mało wie, jest pominięty i wymieniony, a ocena ma wtedy „ok.”. Gdy znane składniki dają mniej niż 80% energii dania, oceny nie ma. Dziennika, dnia ani osoby aplikacja nie ocenia.

  Promocje odczytuje z gazetki model AI: osoba wybiera plik i strony, sprawdza wynik i dopiero wtedy zapisuje. Można je też wpisać ręcznie. Pokazują się przy liście zakupów (także bez zasięgu), przy składnikach przepisów i w filtrze „Z promocji”. Widzi je tylko osoba, która je dodała. Z gazetek bierze tylko jedzenie. Przy promocji widać, jaki to produkt, z wartościami w 100 g i cechami, które mógłby mieć na etykiecie w UE („dużo białka”, „mało cukru”, według rozporządzenia 1924/2006). Produkt wskazuje sieć kodem kreskowym (Dino) albo model AI spośród kilku podobnych z Open Food Facts i katalogu aplikacji. Ekran mówi, kto go wskazał, a osoba może to zmienić. Produkt z Open Food Facts można zapisać jako własny po porównaniu z etykietą.

  Gazetki mogą się też **wczytywać same**: osoba włącza to w „Produkty → Wczytuj same”, wybiera sieci (Biedronka, Dino, Netto, Stokrotka, Aldi, POLOmarket, Lidl) i jak często (domyślnie co 2 dni). Serwer pobiera wtedy strony nowych gazetek i odczytuje je modelem, a promocje zapisuje z dopiskiem „niesprawdzona” i linkiem do gazetki. Przy promocji zostaje mały wycinek strony, żeby było widać, jak produkt wygląda. Model wskazuje miejsce produktu niedokładnie, zwykle za ciasno, więc wycinek ma wokół zapas i jest prawie kwadratowy, nawet jeśli złapie trochę sąsiedniej promocji. Gdy promocja się skończy, zostaje tylko najnowszy wycinek tej samej rzeczy, przez 90 dni, a wycinek promocji usuniętej znika od razu. Gdy bieżąca promocja wycinka nie ma, karta pokazuje wycinek poprzedniej. Żadnej strony nie czyta dwa razy, a promocję wydrukowaną na dwóch stronach zapisuje raz. Z Lidla i Dino bierze też gotowe promocje na jedzenie ze stron sieci (cena, dni i zdjęcie), a promocjom bez zdjęcia pożycza je od produktu tej samej sieci o tej samej nazwie i wielkości. Promocja odczytana wcześniej z gazetki, którą strona sieci ma pod jednym produktem, dostaje adres strony tego produktu i stoi przy nim na jednej karcie. To nie wymaga modelu, więc nic nie kosztuje i działa także po wyczerpaniu limitu. Dlatego stron gazetki Dino, na których sieć sama wymienia produkty, model już nie czyta. Promocje z gazetki wybranej ręcznie wycinka na razie nie mają.

  Sprawdzone na atrapie modelu i stron, a 20 i 21 grudnia 2026 także na prawdziwych stronach sieci i prawdziwym modelu (liczby niżej, w części „Asystent”).

- **Kreator posiłków (tylko w przeglądarce):** druga zakładka strony „Produkty”. Osoba wybiera produkty przyciskiem „Do posiłku”, a aplikacja od razu, za darmo i także bez zasięgu pokazuje przepisy gotowe i własne, które ich używają, i czego jeszcze do nich trzeba. Tu wystarczy podobny produkt: penne zamiast spaghetti albo mrożony szpinak zamiast świeżego. Przycisk „Ułóż nowe” prosi model AI o najwyżej trzy nowe przepisy, a ekran mówi przedtem, co trafi do Anthropic i ile to szacunkowo kosztuje. Model wybiera składniki tylko z katalogu aplikacji, wartości porcji liczy aplikacja, a przepis zapisuje się dopiero, gdy osoba tego chce. Sprawdzone na atrapie modelu.

- **Produkty sklepów w dzienniku i przepisach (tylko w przeglądarce):** wyszukiwarka przy dodawaniu posiłku i składnika przepisu znajduje też produkty wszystkich tych sieci oraz rzeczy z gazetek, ze zdjęciem, siecią i ceną. Produkt, o którym wiadomo, co ma w 100 g, dodaje się od razu. Pozostałe trzeba raz porównać z etykietą albo z niej przepisać, a potem są wśród własnych. Promocja przy składniku prowadzi do strony produktu, a niezapisany przepis czeka na powrót, dopóki aplikacja jest otwarta. Wyszukiwarka na telefonie zna te z nich, których wartości są znane.

- **Własne zdjęcia:** przeglądarka zmniejsza zdjęcie przed wysłaniem, a serwer rysuje je od nowa, bez miejsca i czasu zapisanych przez aparat. Widzi je tylko osoba, która je dodała. Są w eksporcie danych i znikają z kontem.

- **Koszt zakupów (tylko w przeglądarce):** lista zakupów liczy, ile kosztuje w każdej sieci, do której osoba chodzi, i podpowiada najtańszy podział między nie. Listę można ułożyć według działów albo sklepów, a sieci wyłączyć z porównania. Cena pozycji to najtańsza ważna promocja tej sieci, a bez niej najnowsza cena z cennika: wpisana przez osobę („Ile kosztowało?” przy pozycji w koszyku albo „Wpisz cenę” przy produkcie), cena ze strony albo sklepu internetowego sieci, cena sprzed promocji z gazetki albo cena z kopii Open Prices. Ceny od tych, którzy dowożą, liczą się tylko w Biedronce, Carrefourze, Kauflandzie i Żabce, bo tam są takie jak w sklepie. Przy każdej widać, skąd jest i z którego dnia, a sumy mówią „ok.” i ile pozycji ma cenę. Opakowanie liczy się w całości, towar na wagę (rozpoznany po „luz” albo „na wagę”) proporcjonalnie. Przepis pokazuje koszt składników i porcji, a formularz przepisu promocje przy składnikach. Filtr „Z promocji” działa też dla własnych przepisów.

- **Aplikacja na Androida:** te same moduły co w przeglądarce, z tymi samymi tekstami, regułami i kolorami, działająca bez zasięgu jak PWA. Przypomnienia i minutniki planuje sam telefon, bez usługi push, i mają przyciski: nawyk, nastrój dnia albo minutnik da się załatwić bez otwierania aplikacji. Trening ma jedno własne powiadomienie: odlicza przerwę, mówi, jaka seria jest następna, i pozwala ją zaliczyć. Ciche powiadomienie „Teraz” przez cały dzień mówi, co jest teraz, co potem i co zostało do odhaczenia. Szczegóły niżej, w „Aplikacja na Androida”.

- **Kody kreskowe (aplikacja na Androida):** skaner przy dodawaniu posiłku i składnika przepisu. Kod czyta sam telefon, bez usług Google. Produkt zapisany wcześniej pojawia się od razu, nowy serwer sprawdza w Open Food Facts, a wartości zapisuje się po porównaniu z etykietą. Wyszukiwanie wymaga `OPENFOODFACTS_CONTACT` w `.env` (adres kontaktowy, o który prosi Open Food Facts); bez niego skaner rozpoznaje tylko produkty zapisane wcześniej.

- **Noce z opaski:** telefon z Androidem sam łączy się z opaską WHOOP 5.0 przez Bluetooth, bez aplikacji WHOOP i bez chmury. Pobiera z niej tętno i ruch, liczy sen i jego fazy, tętno spoczynkowe i HRV, a na serwer wysyła samą noc. Robi to po otwarciu aplikacji i mniej więcej co godzinę w tle. Noce z innych opasek i zegarków czyta z Health Connect, a każde inne urządzenie może wysyłać je przez API, z własnym kluczem. Noce z całego czasu wczytasz z kopii danych, którą daje WHOOP, a wszystkie, które tu są, zapiszesz jako arkusz (CSV). Jedna noc ma przebieg faz z tętnem i HRV, godziny zaśnięcia i pobudki, czuwanie i wybudzenia, a wiele nocy to fazy i godziny snu noc po nocy. Wszystko stoi obok tego, co jest zwykłe u tej samej osoby, bez punktów i ocen, z opisem, na ile ufać takim pomiarom. Godziny snu podpowiadają się w check-inie i zaliczają nawyk snu. Jak to włączyć: niżej, w „Noce z opaski”.
- **Tętno i kroki:** tętno na żywo podczas treningu z opaską WHOOP 5.0 i jego wykres po treningu, tętno i kroki z całego dnia z opaski, zegarka albo samego telefonu. Z tętna powstaje obciążenie dnia i treningu na skali 0–21, z minutami w strefach wysiłku. Gdy mierzy kilka urządzeń, główne wybiera się osobno dla snu, kroków i tętna, a pozostałe wypełniają luki. Niczego nie sumujemy. Stres z ciała ma poziom 0–3 na tle tego, co u tej osoby zwykłe, a obok stoi stres z check-inu. Więcej: niżej, w „Tętno i kroki”.
- **Oceny i własne cele:** ocena snu i regeneracja (0–100), obciążenie (0–21) i stres z ciała (0–3), liczone własnymi, jawnymi wzorami i pokazane kółkami bez czerwieni. Do tego cele dnia i tygodnia, które osoba ustawia sama (sen, pora snu, kroki, treningi, białko, energia, dni z posiłkami), z XP za spełnione. Więcej: niżej, w „Oceny i cele”.
- **Czas:** strona „Czas” pokazuje, na co poszedł dzień, na jednym zegarze: sen, treningi, plan, kodowanie, skupienie, telefon i kroki. Czas przed ekranem telefonu czyta aplikacja na Androida, a czas kodowania serwer bierze z WakaTime. Do tego miesiąc albo dwanaście tygodni dni, najczęstsze aplikacje i projekty, średnie w każdej godzinie i dniu tygodnia oraz dni z treningiem obok dni bez niego. To fakty obok Twojego zwykłego zakresu: bez oceny, celu i limitu. Więcej: niżej, w „Czas: telefon i kodowanie”.
- **Nawyki zaliczane regułą:** nawyk może zaliczać się sam z tego, co aplikacja już wie: z treningów, snu, dziennika, kroków, czasu przed ekranem, odblokowań telefonu, kodowania, skupienia, białka, energii w granicach celu i zapisanych posiłków. Reguła ma od jednego do trzech warunków, „co najmniej” albo „najwyżej”, a do tego godziny dnia, wybrane aplikacje albo projekty, czas tuż przed snem i sumę z całego tygodnia. Więcej: niżej, w „Nawyki zaliczane regułą”.

Na później:

- **Jedzenie:** skaner kodów w przeglądarce, zapisane zestawy posiłków, ocena jakości diety.
- **Postępy:** zdjęcia sylwetki.
- **Plan:** podzadania, widok tygodnia z przeciąganiem bloków, nawyki w kalendarzu.
- **Asystent:** podsumowanie dnia o stałej porze, wpis posiłku ze zdjęcia, szczegóły nocy z opaski (fazy, tętno) w rozmowie.

## Budowa

| Katalog | Co to jest |
|---|---|
| `apps/api` | API: Hono + zod-openapi, PostgreSQL przez Drizzle, Better Auth. Uruchamiane przez `tsx`, bez kroku budowania. |
| `apps/web` | Nuxt 4 renderowany w przeglądarce (`ssr: false`), Nuxt UI, i18n, PWA. |
| `packages/shared` | Schematy Zod, logika domenowa i treści statyczne wspólne dla API i klientów. |
| `packages/api-client` | Typy wygenerowane z `apps/api/openapi/openapi.json` i klient `openapi-fetch`. Ten sam dokument daje typy w Darcie dla aplikacji mobilnej. |
| `apps/mobile` | Aplikacja na Androida we Flutterze. Bez `package.json`: `pnpm check` nie wymaga Fluttera. |
| `research/sleep-stages` | Skrypty w Pythonie, którymi wytrenowano sieć liczącą fazy snu na telefonie, razem z opisem, na ile się myli. Aplikacja ich nie potrzebuje. |
| `e2e` | Testy Playwright na zbudowanej aplikacji. |

Przeglądarka rozmawia z jednym adresem. W pracy lokalnej serwer Nuxt przekazuje `/api` do API; na produkcji API samo serwuje zbudowaną aplikację.

## Uruchomienie lokalne

Potrzebny jest Nix z flakes (i najlepiej direnv). Wszystko inne dostarcza dev-shell.

```sh
direnv allow            # albo: nix develop
pnpm install
pnpm db:up              # PostgreSQL w .data/postgres, tylko na 127.0.0.1
pnpm user:create        # pierwsze konto; kolejne osoby zapraszasz z ustawień aplikacji
pnpm dev                # API na :8787, aplikacja na http://localhost:3000
```

Dokumentacja API: <http://localhost:8787/api/docs>.

`pnpm dev` słucha na wszystkich interfejsach, więc aplikację otworzysz też z telefonu albo innego komputera w tej samej sieci, pod adresem tego komputera (np. `http://192.168.1.20:3000`; Nuxt wypisuje je przy starcie jako „Network”). Poza produkcją API uznaje adresy tego komputera za adres aplikacji, więc logowanie działa także z nich. Na NixOS zapora domyślnie blokuje porty: otwórz `3000` (przeglądarka) i `8787` (aplikacja na Androida) w `networking.firewall.allowedTCPPorts`.

Na telefonie funkcje PWA (instalacja, aparat, blokada wygaszania ekranu) wymagają HTTPS, więc do testów na urządzeniu potrzebny jest tunel albo wdrożenie.

## Uruchomienie w Dockerze

Te same obrazy i ten sam `compose.yaml` co na serwerze, na własnym komputerze:

```sh
pnpm docker:up          # buduje obrazy, uruchamia aplikację, bazę i kopie; http://localhost:8080
pnpm docker:user        # pierwsze konto
pnpm docker:down        # zatrzymuje kontenery, dane zostają na wolumenach
scripts/docker.sh ps    # każde inne polecenie trafia do docker compose (logs -f app, exec …)
```

Jeśli na komputerze nie działa żaden Docker, skrypt uruchamia go w trybie rootless jako usługę użytkownika: bez `sudo` i bez zmian w systemie, z danymi w `~/.local/share/docker`. Działa do wylogowania, a po nim wystarczy znowu `pnpm docker:up`. Na stałe włącza go w konfiguracji NixOS:

```nix
virtualisation.docker.rootless = { enable = true; setSocketVariable = true; };
```

Hasło bazy i sekret sesji powstają przy pierwszym uruchomieniu w `.env.docker` (poza gitem). Nie usuwaj tego pliku, dopóki potrzebujesz danych: baza zna tylko to hasło. Klucze asystenta i powiadomień są brane z `.env`, jeśli istnieje. To osobna baza niż ta z `pnpm db:up`. Inny port: `BASELINE_PORT=9000 pnpm docker:up`.

## Polecenia

| Polecenie | Co robi |
|---|---|
| `pnpm dev` | API i aplikacja web jednocześnie |
| `pnpm check` | typy, lint, testy i zgodność kontraktu we wszystkich pakietach |
| `pnpm e2e` | buduje aplikację i przechodzi ją w przeglądarce |
| `pnpm contract` | eksportuje `openapi.json` i odświeża typy klienta |
| `pnpm db:up` / `db:down` / `db:reset` / `db:psql` | lokalna baza |
| `pnpm db:backup` | kopia lokalnej bazy do `.data/backups` |
| `pnpm db:restore <plik>` | odtworzenie kopii do pustej bazy |
| `pnpm db:generate` | nowa migracja SQL ze zmian w schemacie |
| `pnpm user:create` | konto bez zaproszenia (dla pierwszej osoby) |
| `pnpm --filter @baseline/api catalog:exercises [plik]` | przebudowuje katalog ćwiczeń z polskich nazw (`exercise-names-pl.json`) i ćwiczeń dopisanych w Baseline (`exercise-own.json`). Z plikiem bierze od nowa także pobraną bazę free-exercise-db |
| `pnpm --filter @baseline/api catalog:products <plik> [polskie składy]` | przebudowuje katalog produktów, ich składów i rzeczy marek własnych sieci z dziennego eksportu Open Food Facts. Drugi plik to polskie składy z ich eksportu z podziałem na języki, bo dzienny ma tylko jeden język (adresy i zapytanie są w skrypcie) |
| `pnpm --filter @baseline/api catalog:ingredients <plik>` | przebudowuje tabelę tego, co mają w sobie składniki (także witaminy i składniki mineralne), z pobranego pliku SR Legacy z USDA FoodData Central (JSON). Potrzebny po dodaniu składnika do `src/nutrition/ingredient-table.ts` |
| `pnpm --filter @baseline/api catalog:shops <pliki>` | przebudowuje katalog sklepów z pobranych odpowiedzi Overpass (zapytania są w skrypcie) |
| `pnpm --filter @baseline/api catalog:prices` | pobiera ceny w złotych z Open Prices (publiczne API, strona na sekundę) i przebudowuje ich kopię |
| `pnpm --filter @baseline/api catalog:shop-products [sieci] [--photographs]` | czyta do bazy produkty wszystkich sieci z ich stron i od tych, którzy z nich dowożą, albo tylko podanych, na przykład `Frisco Aldi` (Biedronka razem ze swoim sklepem w Glovo). Każdą witrynę pyta najwyżej raz na sekundę, więc wszystkie sieci naraz to wiele godzin, a przerwany idzie dalej od tego miejsca. Potem serwer sam raz na 7 dni sprawdza, co nowe. Zdjęcie serwer bierze, gdy ktoś pierwszy raz na nie patrzy; z `--photographs` skrypt pobiera od razu wszystkie. W kontenerze `app`: `node_modules/.bin/tsx scripts/build-shop-products.ts`, a zdjęcia zostają na wolumenie `data` |
| `pnpm --filter @baseline/api catalog:take-lists --day <RRRR-MM-DD> <pliki>` | wczytuje do bazy spisy sieci zebrane wcześniej do plików (JSON, rzecz w wierszu, może być `.gz`), bez pytania kogokolwiek. Wszystkie pliki jednej sieci podaje się naraz. Spisy zebrane 25 grudnia 2026 (188 415 produktów) wczytały się w 11 minut i zajęły przy tym najwyżej 490 MB pamięci. Można go puścić drugi raz: nic się nie podwoi. Pliki leżą w `.data/shop-lists` i nie ma ich w repozytorium. W kontenerze `app`: `node_modules/.bin/tsx scripts/take-shop-lists.ts` |
| `pnpm --filter @baseline/api catalog:product-supplement <plik>` | dokłada do katalogu produktów to, co Open Food Facts wie o rzeczach sprzedawanych w naszych sieciach, a nieoznaczonych tam jako polskie. Plik to ten sam dzienny eksport, co przy `catalog:products`, a kody kreskowe są z bazy, więc uruchamia się go po wczytaniu sieci. Wynik, `product-supplement.json`, leży w `.data` |
| `pnpm --filter @baseline/api catalog:maker-products` | czyta ze stron 49 producentów, co jest w ich produktach, a potem pyta o same kody kreskowe sklep Lisek i Open Food Facts (to drugie tylko z `OPENFOODFACTS_CONTACT`). Uruchamia się go po `catalog:shop-products`. Każdą stronę pyta najwyżej raz na sekundę (sześć stron naraz), a Open Food Facts raz na 10 sekund, więc za pierwszym razem trwa to około dwóch godzin, a przerwany idzie dalej od tego miejsca. Potem serwer sam raz na 7 dni sprawdza, co nowe, a raz przeczytaną stronę i kod pyta znowu dopiero po 90 dniach. Bez tego skryptu serwer nie pyta producentów o nic. W kontenerze `app`: `node_modules/.bin/tsx scripts/build-maker-products.ts` |
| `node apps/web/scripts/build-exercise-pictures.mjs <everkinetic> <workout-guide>` | rysuje od nowa obrazki ćwiczeń z dwóch pobranych repozytoriów (wymaga ImageMagick 7); potem `pnpm mobile:sync` |
| `node apps/web/scripts/build-muscle-map.mjs <musclemap>` | rysuje od nowa sylwetkę i mięśnie z pobranego repozytorium MuscleMap (wymaga ImageMagick 7); potem `pnpm mobile:sync` |

Testy API uruchamiają własny, tymczasowy klaster PostgreSQL i kasują go po zakończeniu.

Polecenia aplikacji na Androida są w „Aplikacja na Androida”.

## Aplikacja na Androida

Aplikacja w `apps/mobile` łączy się z tym samym serwerem co przeglądarka. Adres serwera wpisuje się przy logowaniu, a konto zakłada z linku z zaproszeniem. Wydanie łączy się tylko przez HTTPS.

Flutter, Android SDK i emulator są w osobnym dev-shellu. Jego pierwsze uruchomienie pobiera kilka GB i akceptuje licencję Android SDK Google.

| Polecenie | Co robi |
|---|---|
| `nix develop .#mobile -c pnpm mobile:check` | format, analiza i testy (w tym zgodność reguł z TypeScriptem) |
| `nix develop .#mobile -c pnpm mobile:emulator` | uruchamia emulator Androida i czeka, aż wstanie |
| `nix develop .#mobile -c pnpm mobile:dev` | aplikacja na emulatorze z przeładowaniem na żywo, połączona z `pnpm dev` |
| `nix develop .#mobile -c pnpm mobile:pair <adres:port> <kod>` | paruje telefon do debugowania przez Wi-Fi, raz na telefon |
| `nix develop .#mobile -c pnpm mobile:phone [adres:port]` | to samo na telefonie, przez Wi-Fi (z adresem) albo USB; łączy się z `pnpm dev` przez sieć, pod adresem tego komputera |
| `nix develop .#mobile -c pnpm mobile:e2e` | scenariusze na emulatorze z prawdziwym API i tymczasową bazą |
| `nix develop .#mobile -c pnpm mobile:build` | APK do zainstalowania na telefonie |
| `nix develop .#mobile -c pnpm mobile:release` | buduje APK i publikuje go jako wydanie na GitHubie |
| `pnpm mobile:sync` | po zmianie kontraktu, tekstów albo treści: typy w Darcie, `pl.json`, treści i przypadki testowe reguł |

`pnpm check` wykrywa nieaktualne pliki z `mobile:sync`, więc aplikacja nie rozjedzie się z serwerem po cichu. Reguły domenowe są napisane w Darcie drugi raz; testy porównują je z wynikami kodu TypeScript.

Telefon przez Wi-Fi (Android 11+): w opcjach programisty włącz „Debugowanie bezprzewodowe”, wybierz „Sparuj urządzenie za pomocą kodu parowania” i wpisz pokazany adres i kod: `pnpm mobile:pair 192.168.1.42:37123 123456`. Parowanie wystarczy raz. Potem `pnpm mobile:phone 192.168.1.42:41234`, z adresem z głównego ekranu „Debugowania bezprzewodowego”. Port zmienia się po każdym włączeniu. Telefon i komputer muszą być w tej samej sieci, a zapora musi przepuszczać port `8787`.

APK z `mobile:build` ma adres serwera do wpisania. `BASELINE_URL=https://baseline.example.com pnpm mobile:build` wpisuje go z góry. Na telefonie trzeba zezwolić na instalację z pliku.

### Wydania

Gotowe APK są w [wydaniach na GitHubie](https://github.com/nei7/baseline/releases). Adres serwera wpisuje się przy logowaniu.

Nowe wydanie:

1. Podnieś `version` w `apps/mobile/pubspec.yaml`, także liczbę po plusie: `0.1.0+1` → `0.2.0+2`. Android nie zainstaluje wersji z niższą liczbą.
2. Zrób commit, połącz go z `master` i wypchnij.
3. `nix develop .#mobile -c pnpm mobile:release`. Potrzebne jest logowanie w `gh auth login`.

APK powstaje na tym komputerze, więc klucz podpisu go nie opuszcza. Polecenie nie opublikuje niczego, co nie jest na `master`, ani APK podpisanego innym kluczem niż poprzednie wydania.

### Klucz podpisu

Bez własnego klucza APK jest podpisany kluczem deweloperskim tego komputera, `.data/android/debug.keystore`. Tak podpisane są wydania od 0.2.0, więc zrób kopię tego pliku. Wersja 0.1.0 ma inny klucz: przed instalacją nowszej trzeba ją odinstalować. Telefon przyjmuje aktualizację tylko z tym samym kluczem, a zmiana klucza oznacza odinstalowanie aplikacji razem z niewysłanymi zmianami. Dlatego zrób własny klucz, zanim zaczniesz jej używać na co dzień:

```sh
keytool -genkey -v -keystore ~/baseline-release.jks -keyalg RSA -keysize 4096 -validity 10000 -alias baseline
```

Potem utwórz `apps/mobile/android/key.properties` (git go pomija):

```properties
storeFile=/home/ty/baseline-release.jks
storePassword=…
keyAlias=baseline
keyPassword=…
```

Klucz i hasło przechowuj poza repozytorium i zrób ich kopię. Bez nich nie wydasz już aktualizacji tej samej aplikacji. Po zmianie klucza wpisz odcisk nowego certyfikatu w `release_cert` w `scripts/mobile.sh`.

### Zdjęcia

Zdjęcia ćwiczeń, dań i kroków przepisów wybiera się z telefonu i wysyła na własny serwer. Bez zasięgu widać te, które choć raz otworzyły się na tym telefonie (200 ostatnich). Dodanie zdjęcia i zmiana ćwiczenia albo przepisu wymagają połączenia.

Najpierw wdróż serwer, potem zaktualizuj aplikację: ta wersja nie odczyta listy ćwiczeń ze starszego serwera.

### Przypomnienia i minutniki

Godziny przypomnień są wspólne z przeglądarką, ale włącza się je osobno na każdym urządzeniu. Telefon sam planuje tydzień przypomnień i przelicza go po każdej zmianie i otwarciu aplikacji. Wynikają z tego trzy ograniczenia:

- Android może dostarczyć przypomnienie do godziny później, żeby oszczędzać baterię.
- Zmiany zrobione w przeglądarce telefon uwzględni dopiero po otwarciu aplikacji.
- Po tygodniu bez otwierania aplikacji przypomnienia milkną.

Przypomnienie wysuwa się u góry ekranu razem z przyciskami, a każdy działa bez otwierania aplikacji i bez zasięgu: zmiana czeka wtedy w kolejce, jak każda inna. Na liście powiadomień Android pokazuje przyciski dopiero po rozwinięciu. „Wyślij próbne” w Ustawieniach pokazuje przypomnienie z przyciskami, które niczego nie zmieniają.

- Plan, trening i check-in: „Za godzinę” i „Nie dziś”. Odłożone przypomnienie wraca raz, po godzinie, jeśli dalej jest o czym przypominać i dzień jeszcze trwa. Oba zostają na telefonie.
- Check-in ma skalę nastroju od 1 do 5, przy wysunięciu i po rozwinięciu. Dotknięcie zapisuje check-in z samym nastrojem i tylko wtedy, gdy tego dnia jeszcze go nie ma.
- Nawyk o swojej godzinie (przełącznik wspólny z przeglądarką, domyślnie wyłączony): „Zrobione”, „Wersja mini”, gdy nawyk ją ma, „Za godzinę” albo „Pomiń dziś”. Nazwę nawyku widać dopiero po włączeniu „Pokazuj nazwy nawyków”. Na zablokowanym ekranie Android pokazuje wtedy wersję bez nazwy, jeśli w telefonie włączono ukrywanie poufnych treści.

Powiadomienie może mieć kilka godzin, więc jego przycisk zapisuje nawyk tylko, dopóki ten czeka: nie nadpisze ilości wpisanej później w aplikacji ani dnia już zaliczonego czy pominiętego.

Minutnik przerwy i minutniki kuchenne dzwonią o czasie, także przy zgaszonym ekranie. Korzystają z dokładnych alarmów, które Google Play dopuszcza tylko w niektórych aplikacjach. Przy instalacji z pliku to nie przeszkadza. Gdy aplikacja schodzi z ekranu, minutnik kuchenny pokazuje ciche odliczanie z przyciskami „+1 min” i „Wyłącz”, także gdy już dzwoni.

### Trening w powiadomieniu

Trwający trening ma jedno powiadomienie. Pojawia się, gdy aplikacja schodzi z ekranu, a znika po powrocie, po zakończeniu treningu i 3 godziny po ostatniej zmianie.

| Kiedy | Co mówi | Przyciski |
|---|---|---|
| przerwa | odliczanie, następne ćwiczenie, seria i cel | „+30 s”, „Pomiń” |
| po przerwie (dzwoni raz) | ćwiczenie, seria i cel | „Zrobione” |
| seria na czas | to samo, a po starcie 5 sekund na przygotowanie i odliczanie | „Start”, potem „Stop” |
| nic nie zostało | „Wszystkie serie zrobione” | brak, dotknięcie otwiera trening |

„Zrobione” zapisuje serię z liczbami, które widać. Gdy brakuje ciężaru albo powtórzeń, przycisku nie ma. Seria na czas zapisuje się sama z chwilą, w której się skończyła, także przy zamkniętej aplikacji.

Trening ma w ustawieniach telefonu własną pozycję „Trening”, z własnym dźwiękiem i wyłącznikiem, i nie skleja się z przypomnieniami o nawykach, które leżą razem pod jednym nagłówkiem. Aplikacja prosi też Androida o trzymanie go na górze listy, z odliczaniem na pasku stanu. Potrafi to dopiero Android 16 po aktualizacji QPR1 i decyduje o tym telefon. Na zablokowanym ekranie, który ukrywa poufne treści, widać tylko „Trening” i odliczanie.

Przy otwartej aplikacji minutnik serii daje krótki sygnał w ostatnich 3 sekundach i dłuższy na końcu, z głośnością multimediów. Seria bez celu, na przykład bieg, liczy czas w górę aż do „Stop”.

Powiadomienia pokazuje sam Android o zaplanowanej chwili, kodem aplikacji, bez wtyczki. Po aktualizacji z wersji 0.3.0 aplikacja kasuje przypomnienia zaplanowane przez dawną wtyczkę i planuje je od nowa. Przypomnienia mają drugi kanał powiadomień, bo pierwszy (do wersji 0.4.0) nie mógł wysuwać się na ekran, a Android nie pozwala tego zmienić w istniejącym. Pierwszy znika po aktualizacji, przy najbliższym przypomnieniu, razem z dźwiękiem, który ktoś dla niego wybrał, a przypomnienia wyłączone w ustawieniach telefonu zostają wyłączone. Dźwięk i wysuwanie ustawia się w telefonie, w powiadomieniach aplikacji. Na emulatorze (Android 16) sprawdziliśmy odhaczenie nawyku, odłożenie planu, nastrój ze skali i wyłączenie minutnika, a na zrzutach ekranu to, że przypomnienie wysuwa się z przyciskami i ze skalą, że słowo po dotknięciu się nie wysuwa i że aktualizacja z 0.4.0 usuwa dawny kanał. Na prawdziwym telefonie jeszcze nie: dźwięku i wibracji, wysuwania się na telefonie innej marki, wersji na zablokowany ekran, aktualizacji z 0.3.0 ani dotknięcia przy zamkniętej aplikacji.

### Powiadomienie „Teraz”

Włącza się je w Ustawieniach, domyślnie jest wyłączone. Pokazuje zadanie, wydarzenie albo nawyk, którego godzina już przyszła, następną rzecz z godziną i listę tego, co zostało na dziś. Godzinę nawyku ustawia się w jego formularzu („Przypomnij o”). Trening stoi o godzinie przypomnienia o treningu. Przyciski działają bez otwierania aplikacji i bez zasięgu, a zmiana czeka wtedy w kolejce, jak każda inna: przy zadaniu „Zrobione”, przy nawyku „Zrobione”, „Wersja mini”, gdy nawyk ją ma, i „Pomiń dziś”. Zadanie albo nawyk bez godziny nigdy nie jest „teraz”, więc gdy nic nie trwa, przycisk z nazwą dostają trzy pierwsze rzeczy z listy. Android pokazuje przyciski dopiero w rozwiniętym powiadomieniu.

Powiadomienie nie wydaje dźwięku. W odróżnieniu od przypomnień zawiera nazwy zadań i nawyków. Na zablokowanym ekranie Android je ukrywa, jeśli w telefonie włączono ukrywanie poufnych treści.

Ograniczenia:

- Zmiany z przeglądarki uwzględni po otwarciu aplikacji albo po odhaczeniu czegoś w powiadomieniu.
- Po tygodniu bez jednego i drugiego znika.
- Od Androida 14 da się je odsunąć palcem. Wraca przy następnej zmianie.
- Po „Wymuś zatrzymanie” milczy do otwarcia aplikacji, a oszczędzanie baterii u niektórych producentów może je opóźniać.
- Wersja aplikacji sprzed pola „Przypomnij o” skasuje godzinę nawyku przy jego edycji, więc po wdrożeniu serwera trzeba zaktualizować telefon.

### Noce z opaski

Noce trafiają na Twój serwer czterema drogami:

- **WHOOP 5.0 i MG: przez Bluetooth.** Telefon z Androidem 12 lub nowszym rozmawia z opaską sam. Nie potrzebuje do tego aplikacji WHOOP, żadnej innej aplikacji ani chmury.
- **Inna opaska albo zegarek: przez Health Connect**, czyli magazyn danych o zdrowiu wbudowany w Androida od wersji 14. Aplikacja opaski zapisuje tam noce, a Baseline je czyta.
- **Dawne noce z WHOOP: z pliku.** Przeglądarka odczytuje je z kopii danych, którą daje WHOOP.
- **Cokolwiek innego: przez API.** Program z własnym kluczem wysyła noce sam. Format opisuje „API nocy” niżej.

#### WHOOP 5.0 i MG

1. Zamknij aplikację WHOOP i odbierz jej w ustawieniach telefonu uprawnienie „Urządzenia w pobliżu”, albo ją odinstaluj. To samo zrób z każdą inną aplikacją, która łączy się z opaską.
2. W Baseline otwórz Ustawienia → „Opaska WHOOP 5.0” → „Połącz opaskę”.
3. Stukaj palcem w opaskę, aż dioda zacznie migać na niebiesko. Jeśli opaska jest już sparowana z tym telefonem, pomiń ten krok.
4. Wybierz „Szukaj opaski” i zgódź się na Bluetooth. Przy znalezionej opasce stuknij „Połącz”, a jeśli Android zapyta o parowanie, też się zgódź.

Dalej nic nie trzeba robić. Baseline odwiedza opaskę po otwarciu aplikacji, nie częściej niż co 10 minut, i mniej więcej co godzinę w tle, także gdy jest zamknięty. Pierwsza noc pojawi się, gdy opaska zapisze ją całą, od zaśnięcia do przebudzenia.

Co z tego wynika:

- **Dane dostaje albo Baseline, albo aplikacja WHOOP.** Opaska oddaje każdy zapis raz i potem go zapomina. Tego, co pobierze Baseline, nie będzie w aplikacji WHOOP, a nocy, które ona pobrała wcześniej, nie będzie tutaj. Nieodebrane dane opaska trzyma około 14 dni ([według NOOP](https://github.com/ryanbr/noop#what-to-expect-when-you-start)).
- **Noc to sen z fazami i ich przebiegiem co pół minuty, tętno spoczynkowe i HRV.** Oddechów nie ma, tak samo regeneracji i drzemek. Obciążenie dnia serwer liczy z tętna: niżej, w „Tętno i kroki”.
- **Sen i fazy są oszacowaniem.** Początek i koniec nocy Baseline poznaje po tym, że nadgarstek długo się nie obraca: tak szukają jej van Hees i inni ([2018](https://doi.org/10.1038/s41598-018-31266-z)). Co działo się w środku, szacuje z tętna i ruchu mała sieć neuronowa, wytrenowana dla tej aplikacji na nocach z otwartych badań. Działa na samym telefonie. U 69 zdrowych osób, których nie znała, zgadzała się z pomiarem snu przez 76–83% czasu, zależnie od badania. Ludzie, którzy zawodowo opisują takie pomiary, zgadzają się ze sobą w około 88%. Najmniej pewny jest sen głęboki. Przebieg nocy pokazuje najbardziej prawdopodobną fazę każdej półminuty, a minuty faz to sumy prawdopodobieństw, więc jedno od drugiego różni się o kilka minut. Jak powstała i na ile się myli: [research/sleep-stages](research/sleep-stages/README.md). Na tej opasce nikt tego nie sprawdził.
- **Baseline nie zgaduje, kiedy sen się zaczął lub skończył.** Zdarza się, że opaska przez kilka godzin nic nie zapisuje, na przykład zdjęta albo ładowana. Jeśli taka przerwa wypada w śnie albo tuż obok, tej nocy nie ma. Na telefonie widać wtedy, których godzin brakuje, a gdy opaska to zanotowała, także dlaczego. Godziny snu można wpisać w check-inie. Przerwa krótsza niż godzina w środku snu nie przeszkadza.
- **Bez tętna nie ma faz.** Gdy było znane przez mniej niż 60% nocy, zostaje sama długość snu: czas, w którym nadgarstek długo się nie obraca ([van Hees i inni 2015](https://doi.org/10.1371/journal.pone.0142533)). Leżenie bez ruchu liczy się wtedy jak sen, a przebieg nocy pokazuje tylko sen i czuwanie.
- **Zapis sekunda po sekundzie nie opuszcza telefonu.** Leży w bazie tej osoby około dwóch dni, czyli tyle, ile może jeszcze zmienić noc. Na serwer idą noce, kroki z każdej godziny, tętno co 5 minut, a z treningów co 5 sekund.
- **Opaska dostaje tylko siedem poleceń:** powitanie, odczyt i ustawienie zegara, pytanie, ile danych czeka, prośbę o nie, potwierdzenie odbioru oraz włączenie i wyłączenie tętna na żywo, używane tylko podczas treningu. Poza zegarem Baseline nie zmienia w niej żadnych ustawień ani oprogramowania.

**Oprogramowanie 50.43.** Nowe wersje mogą nie oddawać historii innym aplikacjom, a bez niej nie ma nocy. Tak opisują to użytkownicy wersji 50.43.1.0 i 50.43.2.0 (stan z 18 grudnia 2026). Na 50.43.1.0 dane wróciły, gdy oficjalna aplikacja wgrała do opaski żeton podpisany przez WHOOP, ważny około 45 dni. Co dzieje się potem i bez abonamentu, nie jest potwierdzone. Takiego żetonu nie zrobi nikt poza WHOOP, więc NOOP i Edge mają to samo ograniczenie. Oficjalna aplikacja sama aktualizuje opaskę, dlatego na starszej wersji lepiej jej nie uruchamiać. Gdy opaska nie oddaje danych, Baseline mówi to wprost i podaje jej wersję. Szczegóły: [opis w Edge](https://github.com/OpenStrap/edge#whoop-firmware-compatibility), [zgłoszenie w NOOP](https://github.com/ryanbr/noop/issues/2890).

WHOOP nie opisuje, jak rozmawiać z opaską. Ustaliły to osoby, które czytają własne: projekty [NOOP](https://github.com/ryanbr/noop), [goose](https://github.com/b-nnett/goose), [my-whoop](https://github.com/johnmiddleton12/my-whoop), [OpenStrap](https://github.com/OpenStrap/protocol), [mx-whoop](https://github.com/lagodinm/mx-whoop) i [whoop5-protocol](https://github.com/Rudra5417/whoop5-protocol). Baseline korzysta z ich ustaleń i ma własny kod. Nie jest związany z firmą WHOOP.

Połączenie sprawdzono na emulatorze z Androidem 16 i z wirtualną opaską, która mówi protokołem spisanym z tych projektów: parowanie, pobranie 20 godzin zapisu, pobieranie przy zamkniętej aplikacji, wyjście z niej w trakcie, gubione dane, opaska poza zasięgiem i opaska, która nie oddaje historii. Prawdziwa WHOOP 5.0 z oprogramowaniem 50.40.1.0 łączy się i oddaje zapis razem z licznikiem kroków. Dokładności nocy i kroków na niej nie sprawdzono, tak samo notatek o zdjęciu i ładowaniu.

#### Inne opaski i zegarki

1. W aplikacji opaski włącz zapisywanie snu w Health Connect.
2. W Baseline otwórz Ustawienia → „Inne opaski, zegarki i telefon” i włącz „Czytaj sen”. Android zapyta najpierw o sen, tętno spoczynkowe, HRV i oddechy, a potem osobno o czytanie ich w tle. Na obie rzeczy trzeba się zgodzić, żeby noce pobierały się same.

Według swoich opisów (stan z 18 grudnia 2026) potrafią to:

- [Oura](https://support.ouraring.com/hc/en-us/articles/10786105824531-Health-Connect-by-Android-Integration),
- [Google Health](https://support.google.com/fitbit/answer/14506680?hl=en), dawniej Fitbit,
- [Samsung Health](https://developer.samsung.com/health/blog/en/managing-sleep-data-with-samsung-health-and-health-connect) od wersji 6.22.5,
- [Polar Flow](https://support.polar.com/en/flow-app-health-connect),
- [Gadgetbridge](https://gadgetbridge.org/basics/integrations/health-connect/), aplikacja o otwartym kodzie dla urządzeń wielu firm: Settings → External Integrations → Health Connect. Włącz tam też „Sync after device sync”, domyślnie wyłączone,
- [Edge](https://github.com/OpenStrap/edge), aplikacja o otwartym kodzie, także dla WHOOP 4.0, której Baseline sam nie czyta: Settings → Data → Health Connect.

Odczyt i pobieranie w tle sprawdzono na emulatorze z Androidem 16 i prawdziwym Health Connect, z nocami zapisanymi przez aplikację testową: przy zamkniętej aplikacji, po ponownym uruchomieniu telefonu i bez zasięgu. Z prawdziwym urządzeniem jeszcze nie.

#### Kopia danych z WHOOP

Tak wczytasz noce z całego czasu z WHOOP, razem z fazami snu i oddechami, które on policzył.

1. W aplikacji WHOOP wybierz „Data Export” i „Create Export” ([gdzie to jest](https://www.community.whoop.com/t/can-i-download-all-of-my-data/9225)). Link do pliku przyjdzie mailem.
2. Otwórz Baseline w przeglądarce, na komputerze albo telefonie: Ustawienia → „Opaski i zegarki” → „Noce z kopii danych WHOOP”. Wczytaj plik zip, bez rozpakowywania.

Co z tego wynika:

- **Plik odczytuje przeglądarka.** Na serwer idą z niego tylko noce: godziny, sen, fazy, tętno spoczynkowe, HRV i oddechy. Regeneracja, obciążenie, treningi i dziennik zostają w pliku.
- **Te noce to osobne urządzenie, „WHOOP (z pliku)”.** Można je usunąć w Ustawieniach, nie ruszając pozostałych. Nowszy plik zastępuje noce z tych samych dni, a ten sam wczytany drugi raz niczego nie zmienia.
- **Nie porównuj ich z nocami, które Baseline policzył sam z opaski.** Każde z nich liczy po swojemu, dlatego na wykresie mają osobne linie. Jeśli mimo to wolisz je razem, [połącz urządzenia](#łączenie-urządzeń).

#### Łączenie urządzeń

Noce z jednej opaski mogą przyjść dwiema drogami, na przykład z pliku WHOOP i prosto z opaski. W Ustawieniach → „Opaski i zegarki” wybierz przy jednym z nich „Połącz z: …”, w przeglądarce albo na telefonie.

- Połączone urządzenia mają wspólną linię na wykresie i wspólne „zwykle”.
- Każda noc zostaje przy urządzeniu, które ją zmierzyło. Dlatego „Rozłącz” przywraca wszystko, a ponowne wczytanie pliku połączenia nie rusza.
- Gdy ten sam dzień zmierzyło kilka połączonych, liczy się noc z tego, do którego pozostałe są dołączone.
- Każde liczy trochę inaczej, więc skok w miejscu zmiany urządzenia nie musi oznaczać zmiany u Ciebie.

#### Noce w arkuszu

Na stronie „Sen” wybierz „Pobierz wszystkie noce (CSV)”, w przeglądarce albo na telefonie. W pliku jest jeden wiersz na noc, z nocami wszystkich urządzeń, także tymi, które się nie liczą, bo ten sam dzień mierzyło kilka. Kolumny dzieli średnik, a liczby mają przecinek, więc arkusz ustawiony na polski otwiera go od razu. Godziny są w strefie czasowej z profilu.

#### Co warto wiedzieć

- Dokładną porę pobierania w tle wybiera Android. Przy oszczędzaniu baterii albo gdy rzadko otwierasz Baseline, przerwy bywają dłuższe niż godzina. „Wymuś zatrzymanie” w ustawieniach Androida wyłącza pobieranie w tle do następnego otwarcia.
- Gdy sen mierzy kilka urządzeń, każde ma swoje noce, a liczy się noc z głównego. Pozostałe uzupełniają te dni, których ono nie ma. Główne dla snu wybiera się w Ustawieniach, na telefonie i w przeglądarce. Bez wyboru jest nim pierwsze, które wysłało noce.
- Z Health Connect telefon czyta ostatnie 30 dni. Starsze noce zostają na serwerze.
- Sen krótszy niż 3 godziny to drzemka. Pomija ją i telefon, i wczytywanie pliku.
- Strona „Sen” pokazuje ostatnie 2 miesiące, rok albo wszystkie noce. Otwiera się na 2 miesiącach, a gdy jest w nich mniej niż 10 nocy, na dłuższym okresie. Gdy ostatnio żadnej nie było, pokazuje najnowsze, jakie są. Przy dłuższym czasie punkt na wykresie to średnia z tygodnia, jeśli zmierzono w nim co najmniej 3 noce.
- Noc należy do dnia, w którym się obudzisz.
- Jedna noc pokazuje przebieg faz co pół minuty z tętnem i HRV co 5 minut, gdy urządzenie go przysłało. Robi to opaska, którą czyta telefon, i aplikacje, które zapisują fazy w Health Connect. Noce z pliku WHOOP i noce sprzed tej wersji mają same sumy.
- Liczby nocy to godzina zaśnięcia i pobudki, sen, czuwanie w nocy, sen jako część czasu od zaśnięcia do pobudki, wybudzenia od 5 minut, tętno, HRV, oddechy i fazy. Noc ma też ocenę snu (niżej, w „Oceny i cele”). Nie ma długu snu, potrzeby snu liczonej z obciążenia ani celu dla faz.
- „Fazy noc po nocy” i „Godziny snu” pokazują 30 dni do wybranej nocy, tylko z jej urządzenia. „Tydzień do tej nocy” stoi obok czterech tygodni wcześniej, gdy w tygodniu jest co najmniej 5 nocy, a wcześniej 10.
- Przeglądarka i telefon pokazują to samo. Przebieg i tętno nocy telefon bierze z serwera, gdy noc jest na ekranie, i nie trzyma ich w swojej bazie. Ze starszym serwerem strona wygląda jak przed tą wersją.
- Gdy aplikacja opaski poprawi albo usunie noc w Health Connect, to samo stanie się na serwerze. Wyłączenie odczytu, odłączenie opaski albo cofnięcie zgody w Androidzie niczego tam nie kasuje. Robi to dopiero usunięcie urządzenia w Ustawieniach, razem ze wszystkimi jego danymi.
- „Zwykle” porównuje tylko noce z tego samego urządzenia i z połączonych z nim, bo każde mierzy po swojemu. Pojawia się po 10 nocach z 4 tygodni.
- Godziny wpisane w check-inie są ważniejsze niż te z opaski.
- Serwer i aplikację na telefonie trzeba zaktualizować razem. Wersja sprzed pobierania w tle wysyła noce pod adres, którego już nie ma.

### Tętno i kroki

Strona „Tętno i kroki” pokazuje dzień z tętnem i krokami, a zakończony trening ma swój wykres tętna. Dane wysyła aplikacja na Androida:

| Skąd | Co | Jak włączyć |
|---|---|---|
| WHOOP 5.0 i MG | kroki, tętno całego dnia, HRV w bezruchu, tętno na żywo w treningu | razem z nocami, po połączeniu opaski |
| Inne opaski i zegarki, przez Health Connect | kroki i tętno | Ustawienia → „Inne opaski, zegarki i telefon” → „Czytaj kroki” i „Czytaj tętno” |
| Sam telefon z Androidem 14 lub nowszym | kroki | „Czytaj kroki”. Android liczy je sam, a Baseline tylko czyta |

Gdy mierzy kilka urządzeń:

- Główne wybiera się osobno dla snu, kroków i tętna: Ustawienia → „Opaski i zegarki” → „Które urządzenie się liczy”. Bez wyboru jest nim pierwsze, które coś wysłało.
- Każda godzina kroków i każde 5 minut tętna pochodzi z jednego urządzenia. Gdy główne nic wtedy nie zmierzyło, liczy się następne. Niczego nie sumujemy, nie uśredniamy i nie przeliczamy.
- Godzina kroków z opaski liczy się, gdy była na ręce co najmniej pół godziny. Poza tym liczy się telefon albo zegarek. Gdy o żadnym nie wiadomo, że było noszone, liczy się to, które naliczyło najwięcej.

Co warto wiedzieć:

- **Kroki z WHOOP są szacunkiem.** Czytamy licznik z pamięci opaski, a co znaczy to pole, ustalili autorzy projektów wymienionych wyżej. Badania jego dokładności nie znaleźliśmy i na prawdziwej opasce nikt go jeszcze nie porównał z policzonymi krokami.
- **Tętno na żywo** widać na ekranie trwającego treningu, gdy jest otwarty. Opaska 5.0 nie podaje go zwykłą usługą Bluetooth dla pulsometrów, tylko po osobnym poleceniu, we własnym zapisie. Aplikacja czyta ten zapis od wersji 0.3.0. Na prawdziwej opasce jeszcze tego nie sprawdzono: `nix develop .#mobile -c pnpm mobile:strap-check` buduje aplikację, która pokazuje, co opaska odpowiada. Wykres po treningu powstaje z pamięci opaski, więc wyjście z aplikacji niczego nie gubi. Gdy opaski nie ma w pobliżu, wykres pojawi się po następnym połączeniu.
- **Stres z ciała** to poziom od 0 do 3 dla każdych 5 minut bez ruchu: jak daleko tętno było powyżej, a HRV poniżej tego, co zwykłe u tej samej osoby. 1 znaczy „jak zwykle”, a 2 to krawędź zwykłego zakresu, gdy liczyć tętno i HRV razem. Dzień ma średnią i czas na każdym poziomie, od godziny pomiaru w bezruchu. To ciało, nie myśli: to samo robi radość, kawa, upał i infekcja. Obok jest stres wpisany w check-inie i żadna z tych liczb nie zmienia drugiej. Ruch, sen i trening nie mają poziomu, i nie znaczy to, że były spokojne. Skala i granice są nasze. Pokazuje się po 10 dniach danych z 4 tygodni i tylko z opaski WHOOP, bo Health Connect nie mówi, kiedy ciało było w bezruchu.
- **Obciążenie** to jedna liczba dnia albo treningu od 0 do 21, liczona z samego tętna. Rośnie z czasem i z tym, jak blisko najwyższego było tętno, a każdy kolejny punkt wymaga więcej wysiłku. Obok są minuty w czterech strefach wysiłku i słowo: do 10 lekkie, od 10 umiarkowane, od 14 wysokie, od 18 bardzo wysokie. Nie ma celu i nie daje XP: stoi obok tego, co zwykłe u tej samej osoby.
  - Skala jest nasza: 21 × (1 − e^(−suma/190)), tak żeby godzina przy 70% drogi od tętna spoczynkowego do najwyższego dawała około 12. Suma sprzed skali zostaje na ekranie drobnym drukiem. Granice słów są takie jak w Strain z WHOOP ([opis skali](https://developer.whoop.com/docs/whoop-101/)), ale wzór WHOOP nie jest jawny, więc liczby nie będą takie same.
  - Wysiłek to część drogi od tętna spoczynkowego do najwyższego. Spoczynkowe to mediana z nocy z ostatnich 4 tygodni (potrzebne są 3 noce z tętnem). Najwyższe wpisuje się w profilu, a bez niego wychodzi z wieku: 211 − 0,64 × wiek ([Nes i inni 2013](https://doi.org/10.1111/j.1600-0838.2012.01445.x), błąd standardowy około 11 uderzeń).
  - Strefy są takie jak w stanowisku ACSM ([Garber i inni 2011](https://doi.org/10.1249/MSS.0b013e318213fefb)): lekka od 30% tej drogi, umiarkowana od 40%, intensywna od 60%, bliska maksimum od 90%.
  - Minuta waży tyle, ile u Banistera, Mortona i Fitz-Clarke'a ([1992](https://doi.org/10.2114/ahs1983.11.345)): wysiłek × e^(1,92 × wysiłek) u mężczyzn i e^(1,67 × wysiłek) u kobiet. Bez płci w profilu liczymy jak dla mężczyzn. Ten wzór powstał dla jednego treningu. Liczenie nim całego dnia i dopiero od 40% to nasz wybór, którego nikt nie badał.
  - W treningu liczy się jego tętno co 5 sekund, poza nim średnia z 5 minut, w której krótki zryw ginie.
  - Dzień jest pełny, gdy poza nocą zmierzono co najmniej 10 godzin, jak zaleca sieć INTERLIVE ([Schumann i inni 2025](https://doi.org/10.1007/s40279-024-02159-1)). Krótszy dostaje swoją liczbę bez przeliczania w górę i nie wchodzi do zwykłego zakresu, który pojawia się po 10 pełnych dniach z 4 tygodni.
  - Średnia z ostatnich 7 dni stoi obok średniej z trzech tygodni przed nimi. Obie są tylko z pełnych dni: w tygodniu musi ich być co najmniej 5, a wcześniej 10.
  - Liczy tylko serwer, przy odczycie. Niczego z tego nie zapisuje. Telefon pokazuje jego odpowiedź, więc bez połączenia obciążenia nie ma, a ze starszym serwerem nie ma też karty.
- Kroki z Health Connect telefon czyta z 30 dni, a tętno za pierwszym razem z 30, potem z ostatnich 3.
- Opaska zaczyna dawać kroki i tętno dnia od wersji aplikacji, która je czyta. Wcześniejszych nie da się odzyskać.
- Najpierw zaktualizuj serwer, potem aplikację. Starszy serwer nie zna tych danych.

### Oceny i cele

Od 23 grudnia 2026 aplikacja liczy cztery oceny z danych opaski albo zegarka. Wzory są własne i jawne (`packages/shared/src/domain/scores.ts` i `load.ts`). Żaden producent nie podaje swoich ([Doherty i inni 2025](https://doi.org/10.1515/teb-2025-0001)), więc liczby nie będą takie same jak w WHOOP. Nikt nie sprawdził, czy idą w parze z tym, jak się czujesz. Wagi i progi wybrali autorzy i nikt ich jeszcze nie obejrzał na prawdziwych nocach.

- **Ocena snu (0–100)** dla każdej nocy z każdego urządzenia. Słowa: od 70 średnia, od 85 wysoka.
  - Godziny snu (70%) wobec własnego celu snu, a bez niego wobec 8 godzin. Dorosłym zaleca się co najmniej 7 godzin ([Watson i inni 2015](https://doi.org/10.5665/sleep.4716)), najczęściej 7–9, a od 65 lat 7–8 ([Hirshkowitz i inni 2015](https://doi.org/10.1016/j.sleh.2014.12.010)).
  - Regularność (15%): na ile pora nocy pokrywa się z porami nocy z poprzednich 7 dni, w skali wskaźnika regularności snu ([Phillips i inni 2017](https://doi.org/10.1038/s41598-017-03171-4)). Liczy się od 3 nocy. W badaniu obserwacyjnym regularniejszy sen szedł w parze z dłuższym życiem ([Windred i inni 2024](https://doi.org/10.1093/sleep/zsad253)), ale nie wiadomo, czy jest przyczyną.
  - Ciągłość (15%): sen jako część czasu od zaśnięcia do pobudki, zero przy 75%, pełna od 90%. Te granice są nasze.
  - Fazy snu nie wchodzą do oceny: z nadgarstka wychodzą zbyt niepewnie.
- **Regeneracja (0–100)** mówi, jak noc wypada na tle nocy tej samej osoby z ostatnich 4 tygodni, z tego samego urządzenia albo z połączonych. 50 znaczy „jak zwykle”. Słowa: do 33 niska, od 67 wysoka.
  - HRV to połowa liczby, tętno spoczynkowe ćwierć, ocena snu ćwierć. Potrzeba 10 nocy z HRV i tętnem.
  - HRV czyta się na tle własnej normy i ze średnich z kilku dni, a nie z jednej nocy ([Buchheit 2014](https://doi.org/10.3389/fphys.2014.00073)). Planowanie treningu według HRV dawało niewiele ([Manresa-Rocamora i inni 2021](https://doi.org/10.3390/ijerph181910299)). Ekran to mówi i nie radzi, czy trenować.
- **Obciążenie (0–21)** i **stres z ciała (0–3)** są opisane wyżej, w „Tętno i kroki”.
- Liczy tylko serwer, przy odczycie (`GET /api/v1/scores`), i niczego nie zapisuje. Przeglądarka i telefon pokazują jego odpowiedź: kółka w jednym odcieniu w trzech stopniach, bez czerwieni, zawsze ze słowem. Ze starszym serwerem telefon ich nie pokazuje.
- Na „Dziś” są trzy kółka (sen, regeneracja, obciążenie) i pasek stresu z ciała. Ocena snu z częściami jest na stronie snu, regeneracja ma własną stronę w „Głowie”, a obciążenie i stres są przy tętnie i krokach.
- Nie ma długu snu, potrzeby snu liczonej z obciążenia ani ocen wziętych z pliku WHOOP. Asystent i połączenia MCP ocen nie dostają.

**Cele dnia i tygodnia** ustawia się w „Postępach”: godziny snu, pora snu, kroki, treningi w tygodniu, białko, energia i dni z posiłkami w tygodniu.

- Spełniony cel dnia daje 15 XP, a tygodnia 40 XP. Niespełniony nic nie kosztuje i aplikacja nic o nim nie mówi.
- XP jest tylko za to, co robisz. Nie ma go za wagę, za regenerację ani za stres z ciała.
- Białko i energia idą według celu żywieniowego. Energia liczy się w granicach 10% od celu i dopiero po zakończeniu dnia, więc za zjedzenie mniej nie ma punktów.
- Pora snu jest spełniona, gdy noc zaczęła się najpóźniej pół godziny po ustawionej godzinie.
- Zmiana celu działa od dnia zmiany, a wcześniejsze dni zostają takie, jakie były. Gdy dane się zmienią (noc przyjdzie później, wpis z dziennika zniknie), punkty idą za nimi.

### Czas: telefon i kodowanie

Strona „Czas” (w „Głowie”) pokazuje dzień na jednym zegarze: sen, treningi, plan, kodowanie, skupienie, telefon i kroki. Pod spodem są liczby dnia obok tego, co u Ciebie zwykłe, a niżej miesiąc albo dwanaście tygodni dni, najczęstsze aplikacje i projekty, średnie w każdej godzinie i dniu tygodnia oraz dni z treningiem obok dni bez niego. Karta na „Dziś” mówi, ile czasu poszło dziś na telefon i kodowanie. Aplikacja na Androida ma tę samą stronę, tę samą kartę i połączenie z WakaTime w Ustawieniach.

| Skąd | Co | Jak włączyć |
|---|---|---|
| Telefon z Androidem 9 lub nowszym | kiedy był odblokowany, ile razy i ile czasu zajęła wtedy każda aplikacja | w aplikacji: Ustawienia → „Inne opaski, zegarki i telefon” → „Czytaj czas przed ekranem”, a potem zgoda na stronie ustawień Androida |
| WakaTime | czas kodowania każdego dnia i jego godziny, projekty, języki, edytory i rodzaje pracy | Ustawienia → „WakaTime” → wklej token ze strony wakatime.com/oauth |

Co warto wiedzieć:

- **Czas przed ekranem** to czas, w którym telefon był odblokowany, razem z ekranem głównym. Jest go więc trochę więcej niż w sumie aplikacji i może być inaczej niż w „Cyfrowej równowadze”. Android zapisuje to sam, a Baseline tylko czyta: po otwarciu aplikacji i mniej więcej co godzinę w tle. W telefonie nic z tego nie zostaje. Dzień, od którego zaczyna się pamięć Androida, nie jest wysyłany, bo mógł zostać ucięty.
- **Android 15 i nowszy** nie pozwala od razu włączyć tego dostępu aplikacji zainstalowanej z pliku. Gdy przełącznik w ustawieniach jest szary: Ustawienia telefonu → „Aplikacje” → „Baseline” → trzy kropki → „Zezwól na ustawienia z ograniczonym dostępem”. Aplikacja podpowiada to po powrocie z ustawień bez dostępu.
- **Kilka telefonów** jednej osoby się sumuje, bo to różne ekrany. Wyłączenie czytania nie usuwa tego, co jest na serwerze: robi to „Usuń czas z telefonu” na stronie „Czas”.
- **Token WakaTime** musi mieć prawo `read_summaries`, a do godzin dnia także `read_heartbeats`. Bez drugiego jest sama suma dnia: bez zegara i bez skupienia. Klucz API z ustawień WakaTime się nie nada, bo służy tylko do wysyłania. Serwer trzyma token zaszyfrowany kluczem wyprowadzonym z `BETTER_AUTH_SECRET` i nigdy go nie pokazuje, więc po zmianie tego sekretu trzeba wkleić token jeszcze raz. Tokenu nie ma w eksporcie danych.
- **Odczyt z WakaTime** idzie co godzinę: dziś i wczoraj. Po połączeniu serwer czyta ostatni tydzień, a potem starsze dni, tydzień na minutę, tak daleko, jak WakaTime je oddaje, najwyżej rok. Osiem tygodni z rzędu bez kodowania kończy tę drogę. Pyta najwyżej raz na sekundę i nie podaje nazwy aplikacji ani kontaktu. Gdy WakaTime odmówi, karta w Ustawieniach mówi, dlaczego, a w logu serwera jest wiersz `[coding] WakaTime answered <status> about <summaries|durations>`.
- **Skupienie** to nasza definicja: kodowanie przez co najmniej 25 minut, którego nie przerwało odblokowanie telefonu dłuższe niż 30 sekund. Potrzebuje godzin z WakaTime i czasu z telefonu.
- **Telefon wokół snu** też jest nasz: ile telefonu było w godzinie przed zaśnięciem, między zaśnięciem a pobudką i w pół godziny po niej, kiedy został odłożony i kiedy pierwszy raz odblokowany. Potrzebuje nocy z opaski albo zegarka.
- **Co jest zwykłe**, strona mówi po 10 dniach z ostatnich 4 tygodni. Liczą się tylko dni odczytane do końca: dzień, z którego telefon albo WakaTime ma na razie część, pokazuje, do której godziny sięga, i nie udaje spokojnego.
- **Dni z treningiem i bez** pokazują tylko, co szło w parze, od 5 dni w każdej grupie. Nie mówią, że jedno wynika z drugiego.
- Telefon i kodowanie nie mają oceny, celu, limitu ani XP. Liczy tylko serwer, przy odczycie, więc bez połączenia strony nie ma, a ze starszym serwerem nie ma też kart.
- Najpierw zaktualizuj serwer, potem aplikację. Starszy serwer nie zna tych danych.

Sprawdzone na atrapie WakaTime mówiącej jego formatem, na zdarzeniach Androida podanych w testach i scenariuszem na emulatorze, w którym Android sam podaje użycie telefonu, a nawyk zalicza się regułą. Z prawdziwym kontem WakaTime i na prawdziwym telefonie nikt tego jeszcze nie uruchomił.

### Nawyki zaliczane regułą

W formularzu nawyku, w części „Jak się zalicza”, wybierasz „Automatycznie, według reguły”. Reguła ma od jednego do trzech warunków i zalicza nawyk, gdy spełnione są wszystkie. Wpis ręczny zawsze wygrywa. Ten sam formularz, z podglądem, jest w aplikacji na Androida.

| Co liczyć | Jednostka | Co jeszcze można ustawić |
|---|---|---|
| Skończone treningi, czas treningu | treningi, minuty | godziny dnia |
| Godziny snu | godziny | tylko na dzień |
| Wpisy w dzienniku | wpisy | rodzaje wpisów |
| Kroki | kroki | godziny dnia |
| Czas przed ekranem telefonu | minuty | godziny dnia, wybrane aplikacje, czas przed snem albo po przebudzeniu, „najwyżej” |
| Odblokowania telefonu | razy | godziny dnia, „najwyżej” |
| Czas kodowania | minuty | godziny dnia, wybrane projekty, „najwyżej” |
| Kodowanie w skupieniu | minuty | godziny dnia |
| Białko | gramy | tylko na dzień |
| Energia w granicach celu, zapisane posiłki | tak albo nie | w tygodniu: liczba takich dni |

- Nawyk „tak albo nie” ma w każdym warunku próg „co najmniej” albo „najwyżej”. Nawyk z ilością ma jeden warunek bez progu: policzona liczba staje się ilością nawyku, a progiem jest jego cel.
- **„Najwyżej”** rozstrzyga się dopiero, gdy odczyt obejmuje cały dzień. Wcześniej widać samą liczbę. Dzień ponad progiem to zwykły dzień bez zaliczenia, bez czerwieni i bez komentarza. Brak danych to nie zero: taki dzień się nie zalicza. Nawyk z „najwyżej” nie ma przypomnienia o godzinie.
- **Godziny przez północ** (na przykład 22:00–6:00) i warunki „przed snem” należą do dnia przebudzenia, tak jak noc.
- **Cały tydzień razem** liczy sumę od poniedziałku do niedzieli. Nawyk ma wtedy harmonogram raz w tygodniu, a zalicza go dzień, w którym suma doszła do progu.
- Formularz pokazuje, jak reguła wypadłaby w ostatnich 28 dniach, zanim cokolwiek zapiszesz. Są też gotowe początki reguł.
- Zmiana reguły działa od dnia zmiany, a wcześniejsze dni ocenia reguła z tamtego czasu. Gdy dane się zmienią (noc przyjdzie później, telefon doczyta dzień), zaliczenie i punkty idą za nimi.
- Energia jest źródłem tylko jako „w granicach celu”: aplikacja nie nagradza jedzenia mniej. Źródłem nie jest waga ani żadna ocena ciała.
- Starsza aplikacja na telefonie pokazuje takie nawyki i ich zaliczenia, ale reguły nie zmienia i jej nie kasuje. Tak samo nowsza reguła, której zainstalowana wersja jeszcze nie umie odczytać, zostaje nietknięta.

### API nocy

Dla opaski, której telefon nie czyta, i dla własnych skryptów. Klucz robi się w przeglądarce: Ustawienia → „Opaski i zegarki” → „Podłącz”. Klucz należy do jednego urządzenia jednej osoby. Pozwala wysyłać jego noce i niczego nie odczyta. W bazie jest tylko jego skrót, więc zgubionego nie da się odzyskać, można za to zrobić nowy w tym samym miejscu.

```sh
curl --fail-with-body -X PUT https://baseline.example.com/api/v1/nights \
  -H "Authorization: Bearer $BASELINE_KEY" \
  -H 'Content-Type: application/json' \
  -d '{
    "nights": [
      {
        "date": "2026-12-18",
        "startedAt": "2026-12-17T22:41:00+01:00",
        "endedAt": "2026-12-18T06:52:00+01:00",
        "asleepMin": 443,
        "deepMin": 82,
        "remMin": 101,
        "lightMin": 260,
        "restingHr": 52,
        "hrvMs": 61.5,
        "breathsPerMin": 14.2
      }
    ]
  }'
```

Odpowiedź mówi, ile nocy się zmieniło: `{"saved":1,"removed":0}`.

| Pole | Wymagane | Co to jest |
|---|---|---|
| `date` | tak | dzień przebudzenia według zegara tej osoby, `RRRR-MM-DD` |
| `startedAt`, `endedAt` | tak | zaśnięcie i przebudzenie, ISO 8601 z przesunięciem strefy albo `Z` |
| `asleepMin` | tak | minuty snu bez przerw na czuwanie |
| `deepMin`, `remMin`, `lightMin` | nie | minuty snu głębokiego, REM i lekkiego |
| `restingHr` | nie | tętno spoczynkowe, od 20 do 200 uderzeń na minutę |
| `hrvMs` | nie | zmienność tętna w czasie snu jako RMSSD (nie SDNN), od 1 do 400 ms |
| `breathsPerMin` | nie | oddechy na minutę, od 4 do 60 |
| `stages` | nie | przebieg nocy: napis z jedną literą na każde 30 sekund od `startedAt`. `a` czuwanie, `l` sen lekki, `d` głęboki, `r` REM, `s` sen bez rozróżnienia faz, `-` brak zapisu. Najwyżej 2880 liter i nie dłużej niż noc |

- Urządzenie ma najwyżej jedną noc na dzień. Nowa wersja zastępuje poprzednią, a ta sama wysłana ponownie niczego nie zmienia. Najprościej więc wysyłać za każdym razem ostatnie tygodnie, do 366 nocy naraz.
- Drzemek nie wysyłaj: drzemka z tą samą datą zastąpiłaby noc.
- Pominięte tętno, HRV i oddechy nie kasują wysłanych wcześniej. Godziny, sen, fazy i przebieg zawsze pochodzą z ostatniej wersji: noc wysłana bez `stages` nie ma przebiegu, także gdy wcześniej go miała. Przykład: `"stages": "aalllldddd"` opisuje pierwsze 5 minut nocy.
- Noc, której urządzenie już nie ma, znika po wysłaniu pełnej listy: `"complete": {"from": "2026-12-01", "to": "2026-12-18"}` obok `nights` znaczy, że w tych dniach są tylko noce z listy.
- Noc trwa najwyżej dobę i nie może być z przyszłości.
- `401` znaczy, że klucz nie działa. `422` znaczy, że dane są niepoprawne, a `issues` wskazuje pole. W obu wypadkach nic się nie zapisuje.

Pełny kontrakt serwer wystawia pod `/api/openapi.json`, a w wersji do czytania pod `/api/docs`.

### Co zostaje na telefonie

Każda osoba ma na telefonie własną bazę z niewysłanymi zmianami i tym, co ma działać bez zasięgu. Wylogowanie ją kasuje. Dziennik i rozmowy z asystentem nie zostają w aplikacji, poza niewysłanymi zmianami. Z opaski WHOOP zostaje zapis z około dwóch dni, noce z ostatnich 30 oraz kroki i tętno z ostatnich 14, bo opaska drugi raz ich nie odda. To, co pochodzi z Health Connect, nie zostaje w aplikacji nigdy: telefon od razu to wysyła, a bez zasięgu czyta ponownie następnym razem. Token logowania leży w magazynie kluczy Androida, a kopia aplikacji w chmurze Google jest wyłączona.

Czasu przed ekranem aplikacja nie zapisuje u siebie: Android pamięta ostatnie dni sam, więc za każdym razem czyta je od nowa i wysyła. Strony „Czas” i połączenia z WakaTime też nie trzyma na telefonie.

Aplikację sprawdzono na emulatorze z Androidem 16, z lokalnym serwerem i atrapą modelu. Na prawdziwym telefonie, z wdrożonym serwerem po HTTPS i z prawdziwym modelem jeszcze jej nie uruchamiano.

## Asystent

Bez klucza asystent jest ukryty, a reszta działa jak zwykle. Żeby go włączyć:

1. Utwórz klucz na <https://platform.claude.com> i wpisz go do `.env` jako `ANTHROPIC_API_KEY` (wzór w `.env.example`).
2. Uruchom API ponownie. W górnym pasku pojawi się ikona asystenta, a pierwsze wejście pyta o zgodę.

Wszystkie wywołania używają domyślnie Claude Sonnet 5.6 (`claude-sonnet-5-6`). Modele (`AI_MODEL_CHAT`, `AI_MODEL_SUMMARY`) i limit kosztu na osobę w miesiącu (`AI_MONTHLY_BUDGET_USD`, domyślnie 10) też ustawia się w `.env`. Zmiana modelu rozmowy zamyka rozpoczęte rozmowy: zostają do czytania. Cennik, z którego liczony jest koszt, jest w `apps/api/src/assistant/prices.ts`; po zmianie cen u dostawcy trzeba go poprawić.

Z tego samego klucza i limitu korzystają czytanie gazetek i kreator posiłków, także u osób, które nie włączyły asystenta.

Przegląd tygodnia (`/assistant/week`) pokazuje nawyki dzień po dniu, plan, trening, jedzenie, sen, kroki i nastrój, każdy obszar obok tygodnia wcześniej. Liczby liczy aplikacja, a model pisze do nich słowa: jedno wywołanie, z danych, na które jest zgoda. Sen i kroki z urządzeń mają osobny przełącznik zgody, wyłączony także przy istniejących zgodach. Sen stoi obok zwykłego zakresu tej osoby z tego samego urządzenia, bez oceny. Gdy dziennik albo notatka tygodnia mówi o śmierci lub samookaleczeniu, strona pokazuje numery pomocy, bez udziału modelu.

Przegląd pisze się na przycisk albo sam. Po włączeniu w ustawieniach asystenta (domyślnie wyłączone) serwer pisze go w poniedziałek od wybranej godziny na zegarze osoby, a we wtorek nadrabia poniedziałek, w którym nie działał. Mieści się w tej samej zgodzie i limicie co pytania, a potem wysyła powiadomienie bez danych. Bez zgody, po wyczerpaniu limitu albo gdy nie ma o czym pisać, nic się nie dzieje. Po błędzie modelu próbuje jeszcze dwa razy, co godzinę. Tygodnia, o który osoba poprosiła sama po jego końcu, nie pisze drugi raz. Kosztu prawdziwego przeglądu jeszcze nie zmierzyliśmy: z rozmiaru danych wynika kilka centów na Sonnet 5.6.

Aplikacja na Androida ma tę samą stronę i te same przełączniki. Przeglądu nie trzyma na telefonie, więc strona potrzebuje połączenia. Telefon nie ma usługi push i o gotowym przeglądzie dowiaduje się sam: w poniedziałek 5, 65 i 125 minut po wybranej godzinie Android budzi aplikację bez ekranu, a ta pyta serwer, czy przegląd jest. Jeśli jest, pokazuje powiadomienie bez danych, raz, i tylko gdy na telefonie włączone są przypomnienia. Android może taki alarm opóźnić. Gdy serwer napisze przegląd później, telefon powie o nim przy otwarciu aplikacji w poniedziałek albo wtorek. Budzenia przy zamkniętej aplikacji nie sprawdziliśmy jeszcze na prawdziwym telefonie.

Czas dnia asystent czyta jednym narzędziem (`get_time`): kiedy osoba spała, trenowała, kodowała i miała odblokowany telefon, do 7 dni na zegarze i do 35 jako sumy dni. Każda część idzie tylko za swoją zgodą: telefon za „Czas przed ekranem telefonu”, kodowanie za „Kodowanie” (oba przełączniki są wyłączone także przy istniejących zgodach), noc za „Sen i kroki z urządzeń”, treningi za „Trening”. Skupienie wymaga obu pierwszych, a telefon wokół snu telefonu i snu. Model dostaje te liczby jako pomiary obok zwykłego zakresu osoby, bez oceny. Wie też, o której zaczął się i skończył trening, i słowami, jaka reguła zalicza nawyk. Przegląd tygodnia ma część o telefonie i kodowaniu, gdy tydzień ma takie liczby. Dodanie tego narzędzia zamknęło rozmowy rozpoczęte wcześniej: zostały do czytania.

Przy czytaniu gazetki do Anthropic idą tylko wybrane strony i dzisiejsza data. 20 grudnia 2026 na Opus 5.5 strona kosztowała średnio 3,2 centa (121 stron za 3,83 USD), więc 20 stron to około 0,65 USD. Na stronach Dino 296 z 325 cen zgadzało się co do grosza z danymi sieci, a większość błędów dotyczyła ceny przy zakupie kilku sztuk, co instrukcja dla modelu teraz opisuje. Od 23 grudnia 2026 domyślnym modelem jest Sonnet 5.6, w cenniku o połowę tańszy od Opus 5.5. Jak dokładnie czyta ceny, nie zmierzyliśmy: liczby wyżej są z Opus 5.5. Model do gazetek można zmienić osobno (`AI_MODEL_LEAFLET`, domyślnie ten sam co do rozmowy), więc Opus 5.5 wraca po wpisaniu `AI_MODEL_LEAFLET=claude-opus-5-5`.

Gazetki wczytywane w tle to dużo więcej stron: 20 grudnia 2026 jedna gazetka Biedronki miała ich 92, Dino 108, a Lidla 99. Strony bez jedzenia pomijamy, zanim trafią do modelu: w Lidlu po opisach, które podaje sieć (narzędzia, piwo, pranie, pieluchy, zwierzęta, ręczniki papierowe i same zapowiedzi cen; 21 grudnia 2026 zostało 80 ze 100 stron gazetki na tydzień), a w Biedronce po nazwach plików (kosmetyki, rzeczy do domu, godziny otwarcia, bony). Z Lidla czytamy każdą gazetkę poza katalogami ubrań, narzędzi, zabawek i alkoholu, także „Rewolucję cenową” z cenami na co dzień (37 stron, z czego 30 z jedzeniem). Gazetka Biedronki ma tytuł ze swojej strony, np. „Festiwal wędlin”. Na Opus 5.5 to około 3 USD za gazetkę (Sonnet 5.6 ma cennik o połowę niższy), dlatego:

- na wczytywanie w tle idzie najwyżej połowa limitu osoby (`AI_MONTHLY_BUDGET_LEAFLETS_USD`), a strony czytane są na zmianę z każdej gazetki, od pierwszych;
- strony Dino, na których sieć sama wymienia produkty, nie idą do modelu, bo promocje z nich są na stronie sieci (21 grudnia 2026 model czytał tylko 10 ze 113 stron gazetek Dino);
- można dać mu tańszy model (`AI_MODEL_LEAFLETS_AUTO`). `claude-haiku-5-5` ma cennik 20 razy niższy niż Sonnet 5.6, ale nie sprawdziliśmy, jak dokładnie czyta ceny.

Promocje z gazetek w tle serwer łączy z produktami. Najpierw po kodzie kreskowym, który przy produkcie podaje sieć. Potem model dostaje nazwy promocji i przy każdej najwyżej osiem produktów znalezionych po nazwie przez własny serwer (z kopii Open Food Facts i katalogu aplikacji). Może wybrać jeden z nich albo żaden, ale nie wymyśli kodu. Promocja, przy której nie było kogo wybrać, nie idzie do modelu. Dopasowanie liczy się do tego samego limitu, a model można ustawić osobno (`AI_MODEL_LEAFLETS_MATCH`, domyślnie ten do gazetek w tle). To zadanie z tekstu, bez obrazów, więc kosztuje dużo mniej niż czytanie stron.

Kreator posiłków pyta model tylko po naciśnięciu „Ułóż nowe”. Do Anthropic idą nazwy wybranych produktów, liczba porcji, nazwy przepisów ułożonych wcześniej i lista 478 składników z polską nazwą, nic o osobie. Model odpowiada numerami z tej listy, więc nie wskaże składnika, którego aplikacja nie zna. Na Opus 5.5 to szacunkowo do 10 centów za jedno ułożenie (około 5 tysięcy tokenów listy i trzy przepisy), a Sonnet 5.6 ma cennik o połowę niższy. Model można ustawić osobno (`AI_MODEL_RECIPES`, domyślnie ten do rozmowy).

Za zgodą „Promocje i lista zakupów” asystent czyta promocje ze sklepów osoby (z cenami, produktem i jego cechami z etykiety), jej listę zakupów i przepisy. Może zaproponować zakupy na listę i przepis do zapisania jako własny, a gotowanie dopisać do planu. Wartości porcji liczy aplikacja, a ceny na kartach pochodzą z promocji, nie z tekstu modelu. Przy istniejących zgodach ten przełącznik jest wyłączony, dopóki osoba go nie włączy.

## Inne asystenty (MCP)

Baseline ma wbudowany serwer MCP pod adresem `/api/mcp`. Podłączysz do niego Claude'a albo innego asystenta AI, który zna ten protokół, i poprosisz go na przykład o ułożenie dnia, dopisanie posiłku albo poprawienie planu treningowego. Serwer sam nie woła żadnego modelu, więc nie potrzebuje `ANTHROPIC_API_KEY` i nie rusza limitu asystenta z aplikacji.

1. W Ustawieniach, w karcie „Inne asystenty”, wybierz „Podłącz asystenta”. Nazwij połączenie i zdecyduj, co asystent może czytać i czy może dodawać i zmieniać.
2. Skopiuj klucz (`baseline_mcp_…`). Widać go tylko raz, a w bazie zostaje wyłącznie jego skrót.
3. Podaj asystentowi adres serwera i klucz.

Claude Code:

```sh
claude mcp add --transport http baseline https://twoj-serwer.example/api/mcp \
  --header "Authorization: Bearer $BASELINE_MCP_KEY"
```

W claude.ai dodaj w ustawieniach własny konektor: wpisz adres serwera, a klucz w polu na klucz API. Serwer musi być wtedy dostępny z internetu po HTTPS. Klucza w konektorze nie da się tam potem zmienić, więc po wymianie klucza trzeba dodać konektor od nowa. Każdy inny asystent wysyła klucz w nagłówku `Authorization: Bearer <klucz>`.

Każde połączenie ma własne przełączniki, niezależne od zgody na asystenta w aplikacji, bo dane idą do innego odbiorcy:

- **Czytanie**, osobno dla każdej części: plan, nawyki, trening, jedzenie, promocje i lista zakupów, samopoczucie, dziennik, sen i kroki z urządzeń (na dzień), czas przed ekranem telefonu, kodowanie, sen z urządzeń (noc ze szczegółami), kroki i tętno, pomiary ciała. Osiem ostatnich jest domyślnie wyłączonych. Czas dnia (`get_time`) oddaje tylko części, które są włączone, a o której osoba zasnęła i wstała, mówi tylko przy „Sen z urządzeń”.
- **„Może dodawać i odhaczać”**, domyślnie wyłączone: zadania i wydarzenia, nawyk, posiłek, przepis, rzeczy na listę zakupów, własne ćwiczenie, plan treningowy i wpis w dzienniku. Odhacza nawyki i zadania. Check-in i pomiar zapisuje tylko, gdy danego dnia jeszcze ich nie ma. To samo wysłane drugi raz tego samego dnia nie dodaje się drugi raz.
- **„Może zmieniać”**, domyślnie wyłączone: zadania i wydarzenia, plany treningowe, własne przepisy i własne ćwiczenia. Przed każdą zmianą serwer zapisuje poprzednią wersję.

Asystent dodaje i zmienia tylko w częściach, które może czytać, i od razu, bez pytania w aplikacji. Niczego nie usuwa i nie wybiera, który plan treningowy jest aktywny. Lista „Co zrobił asystent” w Ustawieniach pokazuje, co połączenie dodało i zmieniło. „Przywróć” oddaje poprzednią wersję, ale tylko dla ostatniej zmiany danej rzeczy i tylko, dopóki nikt jej potem nie ruszył. Usunięcie połączenia usuwa tę listę, a to, co asystent dodał i zmienił, zostaje.

Klucz połączenia otwiera wyłącznie `/api/mcp`: żadnej trasy pod `/api/v1`. Jedno połączenie może zadać 120 pytań na minutę. Tego, co asystent już przeczytał, aplikacja nie cofnie: jego dostawca przetwarza te dane według własnych zasad.

Sprawdzone prawdziwym klientem MCP (`@modelcontextprotocol/client`) w testach i na lokalnym serwerze w Dockerze. Z Claude Code, z claude.ai i z aplikacją Claude na telefonie jeszcze tego nie uruchamiano.

## Zapomniane hasło

Aplikacja nie wysyła maili z linkiem do zmiany hasła, więc nowe hasło ustawia osoba, która prowadzi serwer: `pnpm user:password` (w kontenerze `app`: `node_modules/.bin/tsx scripts/set-password.ts`). Wszystkie urządzenia zostaną wylogowane.

## Powiadomienia

Bez kluczy przypomnienia są wyłączone. `pnpm push:keys` drukuje parę kluczy do wklejenia w `.env` (`PUSH_PUBLIC_KEY`, `PUSH_PRIVATE_KEY`). Zmiana kluczy oznacza, że każde urządzenie musi zgodzić się ponownie. Powiadomienia wymagają HTTPS (poza localhost), a na iPhonie aplikacji dodanej do ekranu głównego.

Pod powiadomieniem są przyciski. Przypomnienie o planie, treningu i check-inie ma „Za godzinę” i „Nie dziś”: odłożone wraca raz, po godzinie, jeśli dalej jest o czym przypominać i dzień osoby jeszcze trwa. Przypomnienie o nawyku ma „Zrobione” i drugi przycisk: „Wersja mini”, gdy nawyk ją ma, albo „Za godzinę”. Chrome i Edge pokazują dwa przyciski. W Firefoksie i na iPhonie przycisków nie ma, a dotknięcie otwiera właściwe miejsce w aplikacji: formularz check-inu albo ten nawyk na „Dziś”. Tak samo kończy się przycisk naciśnięty bez zasięgu albo po wylogowaniu.

Powiadomienie może mieć kilka godzin, więc jego przycisk zapisuje nawyk tylko, dopóki ten czeka: nie nadpisze ilości wpisanej później w aplikacji ani dnia już zaliczonego czy pominiętego.

Przypomnienia o nawykach o ich godzinie włącza się osobno w Ustawieniach (domyślnie wyłączone). Przychodzą tylko jako powiadomienia, nigdy mailem. Nazwa nawyku jest w powiadomieniu dopiero po włączeniu „Pokazuj nazwy nawyków”: widać ją wtedy także na zablokowanym ekranie, o czym ekran ostrzega. Bez tego powiadomienie mówi tylko, że pora na nawyk.

Te same przypomnienia mogą przychodzić na maila, na adres konta. Serwer wysyła je ze skrzynki wpisanej w `.env` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, wzór w `.env.example`), a każda osoba włącza je sobie w Ustawieniach. Dla Gmaila `SMTP_PASSWORD` to [hasło do aplikacji](https://myaccount.google.com/apppasswords). Bez skrzynki tej opcji nie widać. Część serwerowni, na przykład Hetzner, blokuje port 465, więc domyślny jest 587.

## Wdrożenie

### Zwykły serwer

Bez Coolify wystarczy serwer z Dockerem (z wtyczką compose), otwartymi portami 80 i 443 oraz domena, która na niego wskazuje:

```sh
scripts/deploy.sh root@203.0.113.10 baseline.example.com
```

Skrypt wysyła ostatni commit bieżącej gałęzi, buduje obrazy na serwerze i uruchamia `compose.yaml` razem z `compose.server.yaml`, czyli z Caddy, które samo załatwia i odnawia certyfikat HTTPS. To samo polecenie wdraża następne wersje. Przed zmianą robi wtedy kopię bazy, a gdy budowanie się nie uda, dalej działa stara wersja. Zmian bez commita ani pliku `.env` nie wysyła.

Na serwerze wszystko jest w `/opt/baseline`. Sekrety powstają przy pierwszym wdrożeniu w `/opt/baseline/.env`. Nie usuwaj tego pliku, dopóki potrzebujesz danych: baza zna tylko to hasło. Klucze asystenta i powiadomień dopisz tam ręcznie, a potem w `/opt/baseline/app` uruchom `docker compose up -d`. W tym samym katalogu działają polecenia z „Kopii zapasowych”, a pierwsze konto tworzy:

```sh
docker compose exec app node_modules/.bin/tsx scripts/create-user.ts
```

### Coolify

`compose.yaml` jest przygotowany jako zasób „Docker Compose" w Coolify: usługa `app` (API i aplikacja na porcie 8787), `postgres` oraz `backup`. Wymagane zmienne: `PUBLIC_URL`, `BETTER_AUTH_SECRET`, `POSTGRES_PASSWORD`. Hasło bazy zrób poleceniem `openssl rand -hex 24`: staje się częścią adresu, a znaki `/` i `+` by go zepsuły. Serwer sam stosuje migracje przy starcie. Pierwsze konto tworzy się w kontenerze `app`:

```sh
node_modules/.bin/tsx scripts/create-user.ts
```

Obrazy zbudowano i sprawdzono lokalnie 2026-12-17: scenariusze end-to-end (bez asystenta i powiadomień, które wymagają kluczy), ponowne uruchomienie z zachowaniem danych oraz kopia i odtworzenie według instrukcji niżej. Samego wdrożenia w Coolify jeszcze nie było. Na co dzień tę samą topologię, czyli API serwujące zbudowaną aplikację, sprawdza `pnpm e2e`.

## Kopie zapasowe

Usługa `backup` raz na dobę zapisuje całą bazę do jednego pliku na wolumenie `backups`. Każdy plik jest od razu odczytywany w całości, bo kopia, której nie da się odczytać, nie jest kopią. Pliki starsze niż 30 dni są usuwane, ale siedem najnowszych zostaje zawsze. Ze spisami wszystkich sieci jedna kopia ma około 65 MB, więc miesiąc kopii to około 2 GB. Spisy można przeczytać od nowa, ale dziennika cen już nie, dlatego kopia ma go w sobie. Gdy przez dwie doby nie powstanie żadna kopia, kontener przechodzi w stan `unhealthy`.

Na razie wszystko, co wpisujesz, jest w bazie. Gdy dojdą pliki (zdjęcia), kopia obejmie także wolumen `data`.

**Kopie leżą na tym samym serwerze co baza.** Chronią przed błędem w danych i nieudaną migracją, nie przed utratą serwera. Pobieraj je także poza serwer:

```sh
docker compose exec backup backup-db.sh            # kopia teraz, np. przed wdrożeniem wersji z migracją
docker compose exec backup ls -l /backups          # lista kopii
docker compose cp backup:/backups ./kopie-baseline # pobranie kopii z kontenera
```

Odtwarzanie nigdy niczego nie nadpisuje: kopia trafia do nowej, pustej bazy, a potem bazy zamieniają się nazwami. Dotychczasowa zostaje jako `baseline_stara`, dopóki jej nie usuniesz.

```sh
docker compose stop app
docker compose exec postgres createdb -U baseline baseline_odtworzona
docker compose exec -e PGDATABASE=baseline_odtworzona backup restore-db.sh /backups/baseline-RRRRMMDDTGGMMSSZ.dump
docker compose exec postgres psql -U baseline -d postgres \
  -c 'alter database baseline rename to baseline_stara' \
  -c 'alter database baseline_odtworzona rename to baseline'
docker compose start app
```

Lokalnie to samo robią `pnpm db:backup` i `pnpm db:restore <plik>` (do pustej bazy, np. po `pnpm db:reset`).

## Dane z zewnątrz

| Dane | Źródło | Licencja | Jak używamy |
|---|---|---|---|
| Produkty spożywcze | [USDA FoodData Central](https://fdc.nal.usda.gov/): Foundation Foods (2026-10-29) i SR Legacy (2018-04) | domena publiczna, CC0 1.0 | Wartości w 100 g w `apps/api/data/food-catalog.json`, zbudowane skryptem `catalog:foods` z plików pobranych ze strony USDA. Bez dań restauracyjnych, żywności dla niemowląt i pozycji z nazwami marek. Polskie nazwy są własne (`food-names-pl.json`). Czego nowszy zbiór nie zmierzył, na przykład witaminy A w marchwi, uzupełnia starszy: z tego samego numeru albo z najbliższej rzeczy (`scripts/from-older-set.ts`, przejrzane 24 grudnia 2026). Witamin i żelaza dodawanych w USA do mąki, ryżu i makaronu nie liczymy. Aplikacja podaje źródło na ekranie jedzenia. |
| Produkty z kodem kreskowym | [Open Food Facts](https://world.openfoodfacts.org/), API v3.4 | baza: ODbL 1.0, treść: DbCL 1.0 | Serwer pyta o jeden kod naraz i wysyła tylko kod oraz `OPENFOODFACTS_CONTACT`, najwyżej 14 razy na minutę. Odpowiedź trafia do formularza, a do bazy dopiero jako własny produkt osoby, która ją sprawdziła. Formularz podaje źródło i licencję. Raz w tygodniu serwer pyta tak samo o zdjęcia produktów Biedronki, Lidla i Dino, których sklep nie pokazuje, i o skład oraz wartości tych, o których nie mówi nic sklep, producent ani Lisek (wiersz „Skład i wartości od producentów”). |
| Podobne produkty, ich wartości i skład | [eksport Open Food Facts](https://world.openfoodfacts.org/data) (2026-12-21) | baza: ODbL 1.0, treść: DbCL 1.0, zdjęcia: CC BY-SA 3.0 | 36 747 produktów oznaczonych jako sprzedawane w Polsce albo z polskim prefiksem kodu (590), z nazwą i wartościami w 100 g (część bez zdjęcia), w `apps/api/data/products-pl.json`, i składy 9947 z nich w `product-ingredients-pl.json` (najpierw polskie, z [eksportu z podziałem na języki](https://huggingface.co/datasets/openfoodfacts/product-database), odczytanego 22 grudnia 2026; tylko te, których co najmniej połowę zna tabela składników aplikacji, i bez tekstów przepisanych z całego opakowania; ekran nie pokazuje tych, w których nawiasy się nie domykają, bo czegoś w nich brakuje). Trzeci plik, `own-brand-products.json`, to 2293 rzeczy marek własnych 19 sieci z polską nazwą, wartościami i zdjęciem z 2024 roku albo nowszym: na stronie „Produkty” stoją te z nich, których sieć sama nie wymienia (1128). Wszystkie trzy buduje skrypt `catalog:products` i wszystkie są na ODbL 1.0. Czwarty, `product-supplement.json`, nie jest w repozytorium, bo zależy od spisów sieci: ma to, co Open Food Facts wie o 5193 rzeczach z naszych sieci, których nikt tam nie oznaczył jako sprzedawanych w Polsce. Wyszukiwanie po nazwie liczy własny serwer i o nic nie pyta, także w sekcji „Inne produkty z Open Food Facts” pod spisem produktów. Z tych plików produkty sklepów i promocje biorą wartości i skład tego samego produktu (po kodzie kreskowym, po wszystkich słowach nazwy albo po całym składzie), a szacunki porównują je z podobnymi. Ten sam produkt po nazwie i wielkości miał 21 grudnia 2026 te same wartości co na stronie Biedronki w 85 na 100 przypadków, a ten sam skład dawał energię różną najwyżej o 5 % w 93 na 100. Szacunek ze składu i podobnych produktów, sprawdzony 22 grudnia 2026 na 395 produktach sklepów z wartościami i składem (bez produktów o tych samych wartościach), mylił się w energii w połowie przypadków o mniej niż 6 %, a w 80 na 100 o mniej niż 20 %. Z samej nazwy (431 produktów) było to 6,4 % i 78 na 100. Z 225 produktów spożywczych z gazetki Dino, przy których sieć podaje kod, kopia miała 80, a dla 40 z nich właściwy produkt był wśród ośmiu znalezionych po nazwie. Zdjęcia podobnych i wskazanych produktów pobiera z Open Food Facts, gdy ktoś je ogląda, podaje przeglądarce i nie zapisuje. Strona produktu podaje źródło, licencje i datę. |
| Co mają w sobie składniki | [USDA FoodData Central](https://fdc.nal.usda.gov/): SR Legacy (2018-04) | domena publiczna, CC0 1.0 | 347 składników z tabeli aplikacji (`apps/api/src/nutrition/ingredient-table.ts`, polskie nazwy są własne) z tym, co ma ich 100 g, także z witaminami, składnikami mineralnymi, choliną, kwasami omega-3 z ryb i karotenoidami, w `apps/api/data/ingredient-catalog.json`, zbudowane skryptem `catalog:ingredients`. Służą do oceny dla zdrowia, bo etykieta tego nie podaje, do szacunku wartości ze składu i do typowych wartości prostych produktów, takich jak marchew czy masło. Ekran mówi wtedy „Typowe wartości z tabel USDA”. Sprawdzone na 520 takich produktach z Open Food Facts: w połowie przypadków energia z samej nazwy różniła się od etykiety o mniej niż 5 %, a ocena najwyżej o 2 punkty. |
| Cechy produktu („dużo białka”, „mało cukru”) | [Rozporządzenie (WE) nr 1924/2006](https://www.legislation.gov.uk/eur/2006/1924/annex/adopted), załącznik, tekst przyjęty (sprawdzone 2026-12-20) | akt prawny UE | Progi w `packages/shared/src/domain/claims.ts`: definicje słów na etykiecie, nie zalecenia. Białko liczymy po 4 kcal/g, a sól jako sód razy 2,5 (rozporządzenie 1169/2011). Brak wartości na etykiecie znaczy, że cechy nie ma, a wartości oszacowane cech nie dają. |
| Numery i nazwy dodatków do żywności, formy witamin i składników mineralnych | [Rozporządzenie (WE) nr 1333/2008](https://eur-lex.europa.eu/eli/reg/2008/1333/oj), załącznik II, część B, w brzmieniu od 8 listopada 2026, z synonimami z rozporządzenia (UE) nr 231/2012; formy witamin i składników mineralnych z rozporządzeń (WE) nr 1925/2006 i (UE) nr 609/2013 (sprawdzone 2026-12-22) | akty prawne UE | 340 dodatków w `packages/shared/src/content/additives.ts` i formy w `nutrient-forms.ts`. Dzięki nim strona produktu podaje numer przy nazwie dodatku albo nazwę przy numerze. Po co dodatek jest w produkcie, mówi etykieta. Aplikacja nie mówi, czy jest dobry, czy zły. |
| Ocena dla zdrowia | Food Compass 2.0: Barrett i in., Nature Food 5(11):911–915, 2024, [doi:10.1038/s43016-024-01053-3](https://doi.org/10.1038/s43016-024-01053-3), PMID 39379671; stopień przetworzenia według NOVA: Monteiro i in., Public Health Nutrition 22(5):936–941, 2019, [doi:10.1017/S1368980018003762](https://doi.org/10.1017/S1368980018003762), PMID 30744710 (sprawdzone 2026-12-21); ryż, kasze i makaron: Aune i in., BMJ 353:i2716, 2016, Swaminathan i in., BMJ 372:m4948, 2021, Huang i in., [doi:10.1136/bmjnph-2020-000198](https://doi.org/10.1136/bmjnph-2020-000198), 2021, Hu i in., BMJ 344:e1454, 2012 (sprawdzone 2026-12-24) | praca o Food Compass 2.0: CC BY 4.0 | Wzór jest w `apps/api/src/nutrition/food-score.ts`, a źródła z datą sprawdzenia w `packages/shared/src/content/food-score-sources.ts`. Zmiany wobec pracy: ryż, kasze i makaron bez odejmowania za oczyszczone ziarno, bez flawonoidów, bo skład ich nie podaje, a wagi wewnątrz części oceny dobrane tak, żeby oddawały wyniki opublikowane przez autorów. Na 6133 produktach z ich tabeli różnica to średnio 1,4 punktu, a 97 na 100 trafia do tej samej grupy. Ile jest którego składnika, szacujemy z kolejności na liście i z wartości w 100 g. Sprawdzone 21 grudnia 2026 na produktach Biedronki, które mają i wartości, i skład: z wartościami oszacowanymi zamiast etykiety ocena zmienia się w połowie przypadków najwyżej o 2 punkty, a grupa zostaje ta sama w 90 na 100. Bez składu ocena pochodzi z podobnych produktów (sprawdzone na 679): przy znanych wartościach różni się w połowie przypadków najwyżej o 4 punkty i trafia do tej samej grupy w 80 na 100. Z samej nazwy (22 grudnia, 307 produktów sklepów) też o 4 punkty i w 81 na 100. Danie liczymy ze składników (`apps/api/src/nutrition/dish-score.ts`), a jego przetworzenie, fermentację, azotyny i dodatki tak jak autorzy (tabela 10 w suplemencie, przeczytana 23 grudnia 2026). Ocenę ma każdy z 47 gotowych przepisów: od 31 do 100, w środku 75, w tym 31 „na co dzień” i 16 „z umiarem”. Porównane 24 grudnia 2026 z wynikami autorów na daniach z tymi samymi składnikami (FNDDS 2017–2018 z USDA, [FoodData Central](https://fdc.nal.usda.gov/download-datasets/)). Z 4390 dań o co najmniej dwóch składnikach dało się policzyć 1004, bo w pozostałych za mało składników ma u nas polską nazwę. Różnica to w połowie przypadków najwyżej 5 punktów, średnio 7,1, a do tej samej grupy trafia 83 na 100. Nasze oceny są średnio o 3,5 punktu wyższe. Najbardziej przy daniach ze zbóż, pieczywie, przekąskach i słodyczach (188 dań, o 8,7), a przy pozostałych 816 o 2,3. Powody są prawdopodobnie dwa: za ryż i makaron nie odejmujemy punktów, a przy pieczywie i słodyczach liczymy same składniki, choć autorzy mogą uznawać takie rzeczy za mocno przetworzone. Dowody: wśród 47 099 dorosłych w USA dieta z oceną wyższą o 10,8 punktu wiązała się z niższym ryzykiem śmierci z każdej przyczyny (HR 0,92, 95% CI 0,88–0,95). To badanie obserwacyjne, więc w aplikacji dowody są słabe (C), a ocena mówi o jednym produkcie, nie o całym jedzeniu. Nie oceniamy wody, kawy, herbaty, przypraw, jedzenia dla małych dzieci ani suplementów. |
| Gotowe przepisy | własne teksty, pisane do tej aplikacji | jak reszta kodu | 47 dań w `apps/api/data/recipe-catalog.json`. Wartości liczy serwer ze składników z katalogu USDA; waga gotowego dania jest szacunkiem i aplikacja to mówi. |
| Witaminy i składniki mineralne w produktach i daniach | te same tabele USDA i skład z etykiety; straty przy gotowaniu: Lešková i in. 2006, [doi:10.1016/j.jfca.2005.04.014](https://doi.org/10.1016/j.jfca.2005.04.014), McKillop i in. 2002, [doi:10.1079/bjn2002733](https://doi.org/10.1079/bjn2002733); selen: Broadley i in. 2006, [doi:10.1079/PNS2006490](https://doi.org/10.1079/PNS2006490), Murphy i Cashman 2001, [doi:10.1016/S0308-8146(01)00169-8](https://doi.org/10.1016/S0308-8146(01)00169-8) (sprawdzone 2026-12-24) | jak wyżej | Liczy je `apps/api/src/nutrition/inside.ts`. Sprawdzone 24 grudnia 2026 na 3150 daniach z FNDDS o znanym przepisie: z samej kolejności składników i etykiety połowa ilości różniła się od przepisu najwyżej o 5%, a 92 na 100 najwyżej o jedną czwartą. Z podobnych produktów (485 sprawdzonych) w połowie przypadków różnica to najwyżej 10%, a w 77 na 100 najwyżej jedna czwarta. Tego dnia miały je 3962 z 4775 produktów sklepów: 1819 ze składu, 620 z tabel, 1523 z podobnych produktów. Selenu nie pokazujemy, bo w zbożu jest go tyle, ile w glebie, a tabele opisują zboże z Ameryki Północnej. |
| Wartości referencyjne witamin i minerałów | [EFSA, Dietary Reference Values, raport zbiorczy z 2017 r.](https://doi.org/10.2903/sp.efsa.2017.e15121) | powielanie dozwolone z podaniem źródła | Wartości dla dorosłych w `packages/shared/src/domain/nutrients.ts`. Ekran witamin podaje źródło i nie nazywa niższej średniej niedoborem. |
| Sklepy | [OpenStreetMap](https://www.openstreetmap.org/copyright) przez [Overpass API](https://overpass-api.de/) (2026-12-20) | ODbL 1.0, © autorzy OpenStreetMap | Nazwy, adresy, położenie i godziny supermarketów oraz sklepów osiedlowych w Polsce w `apps/api/data/shops-pl.json`, zbudowane skryptem `catalog:shops`. Ten plik też jest na ODbL 1.0. Aplikacja nie pyta OpenStreetMap o nic w czasie działania, a ekran sklepów podaje źródło i datę. |
| Ceny poza promocjami | [Open Prices](https://prices.openfoodfacts.org) (Open Food Facts), kopia z 2026-12-20 | ODbL 1.0, © autorzy Open Food Facts | 1256 cen w złotych z ostatnich 12 miesięcy z 75 sklepów (najwięcej Żabka, Carrefour, Kaufland, Lidl i Dino) w `apps/api/data/prices-pl.json`, zbudowane skryptem `catalog:prices`. Ten plik też jest na ODbL 1.0. Zostaje najnowsza cena produktu albo kategorii w sklepie, a cena promocyjna tylko jako cena sprzed promocji. Nie zapisujemy, kto cenę wpisał, ani zdjęć paragonów. Osoba widzi tylko ceny sieci swoich sklepów, a aplikacja nie pyta Open Prices w czasie działania. Ceny wpisują ochotnicy, więc jest ich mało i bywają stare: przy każdej widać datę. Ceny większości produktów bierzemy ze stron i sklepów internetowych sieci albo od tych, którzy z nich dowożą (dwa następne wiersze). Inne źródła sprawdziliśmy 2026-12-20 i odrzuciliśmy: Biedronka, Netto i Aldi nie publikują cennika poza gazetkami, a seria cen w GUS BDL kończy się na 2019 r. i podaje średnie krajowe. 2026-12-23 doszły do tego spisy ofert: tanszykoszyk.pl ma same gazetki i część cen regularnych, a Biek, fatsecret, blix i produktywsieci.pl wymagają konta, nie odpowiadają programom albo nie mają listy produktów z cenami. |
| Produkty Biedronki, Lidla i Dino | zakupy.biedronka.pl, lidl.pl, marketdino.pl, sklep Biedronki w Glovo (glovoapp.com) i marki własne z Open Food Facts. 25 grudnia 2026 było to 5817 produktów spożywczych: 1299 ze strony Biedronki i 2080 tylko z Glovo, 413 ze strony Lidla, 1176 ze strony Dino i 849 rzeczy marek własnych (398 Biedronki, 437 Lidla, 14 Dino) | prawa mają sieci i Glovo, a marki własne są z bazy na ODbL 1.0 ze zdjęciami na CC BY-SA 3.0; czytane na własny użytek z decyzji właściciela aplikacji | Nazwa, marka, dział, wielkość opakowania i małe zdjęcie. Gdy sklep zdjęcia nie ma, serwer bierze zdjęcie tego samego produktu z Open Food Facts (CC BY-SA 3.0): po kodzie kreskowym albo po nazwie, marce i wielkości, a strona produktu to mówi. 23 grudnia 2026 bez żadnego zdjęcia zostało 27 z 4775 produktów. Biedronka daje też skład (1136 produktów) i wartości w 100 g (425), ale żadnych cen. Ceny są z jej sklepu w Glovo: 25 grudnia 2026 miało je 826 z 1299 produktów ze strony i 2017 z 2080 tych, które są tylko tam. Strona działu pokazuje w Glovo tylko pierwszą grupę rzeczy, więc resztę serwer znajduje wyszukiwarką tego sklepu, pytając o zwykłe słowa („chleb”, „ser”) co cztery sekundy. Cena trafia do produktu tylko wtedy, gdy pasuje dokładnie jeden do jednego, a ceny z przekreśleniem (promocji bez znanego końca) nie bierzemy. Ceny z Glovo porównaliśmy z cenami regularnymi z gazetek Biedronki: zgadzało się 36 z 37 co do grosza. Pod jednym adresem Glovo pokazuje raz jeden, raz drugi sklep w Warszawie, z cenami takimi samymi w 356 z 357 przypadków, więc w innym mieście mogą się różnić. Nie wszystkie produkty ze strony Biedronki są w działach jej sklepu: te, które są tylko w mapie strony, czytamy z ich własnych stron (22 grudnia 2026 przybyło ich 239). Jedzenie dla małych dzieci (78 produktów) nie dostaje oceny ani szacunku wartości i nie trafia do wyszukiwarki żywności. Lidl daje ceny (88 produktów) i kody kreskowe (126), po których wartości szukamy w kopii Open Food Facts, a w opisach pieczywa i przekąsek często skład (41) albo wartości (29). Lidl nie publikuje całej oferty: z około 9600 stron w jego mapie prawie wszystko to rzeczy do domu. Dlatego czytamy też jego działy z jedzeniem i strony jego marek (Pilos, Pikok, Alesto i inne: 260 produktów bez własnej strony i bez ceny), a każdy rodzaj ze strony produktu, np. smak, to osobny produkt (36). Zdjęcie ze strony dostaje tylko ten rodzaj, o którym mówi podpis zdjęcia. Dino wymienia produkty w gazetkach i w mapie strony, bez wartości i składu: cenę ma 696 z 1176, a kod kreskowy 582. Strony bez ceny pokazują jego marki własne i świeże rzeczy i nigdy jej nie mają. Czego Dino nie wymienia od 90 dni, znika. Rzeczy marek własnych, których sieć nie wymienia, nie mają ceny i nikt nie wie, czy są jeszcze w sprzedaży: karta to mówi i podaje miesiąc zdjęcia, a filtr „Potwierdzone w sklepie” je chowa. Mniej więcej jedna na 25 to pewnie rzecz, którą sieć wymienia pod innymi słowami. Tabelę z niemożliwymi liczbami pomijamy. Czego sieć nie podaje, szukamy u producentów, w sklepie Lisek (wiersz „Skład i wartości od producentów”) i w Open Food Facts albo szacujemy (wiersz „Podobne produkty, ich wartości i skład”), a ekran mówi, skąd to jest. 25 grudnia 2026 wartości miało 5167 z 5817 produktów: ze strony sieci 435, od producenta 89, od innej sieci albo ze sklepu Lisek 705, po kodzie kreskowym 1273, dla tego samego produktu 455, z tabel USDA 626 i z szacunku 1584. Skład miało 2541: ze strony sieci 1177, od producenta 130, od innej sieci albo ze sklepu Lisek 648, po kodzie kreskowym 448 i dla tego samego produktu 138. Ocenę dla zdrowia miało 4916, w tym 2030 z szacunku. Produktów i zdjęć nie ma w repozytorium: czyta je do bazy skryptem `catalog:shop-products` osoba, która prowadzi serwer, a potem serwer sam sprawdza raz na 7 dni, co nowe. |
| Produkty pozostałych sieci | strony i sklepy internetowe sieci (E.Leclerc, Społem, Spar, Stokrotka, Intermarché, Frisco, Delio, Lisek, Bee.pl, Polski Koszyk, Organic Market, Rossmann, Kuchnie Świata, Aldi, Netto, POLOmarket) i aplikacje, które dowożą z ich sklepów: Pyszne.pl (Carrefour, Auchan, Żabka), Glovo (Kaufland, Circle K), Wolt (Lewiatan, Groszek, Chata Polska) i Bolt (Bolt Market) | prawa mają sieci i ci, którzy z nich dowożą, a marki własne są z bazy na ODbL 1.0 ze zdjęciami na CC BY-SA 3.0; czytane na własny użytek z decyzji właściciela aplikacji z 25 grudnia 2026 | Spisy czyta programem o nazwie `grocery-list/1.0` najwyżej raz na sekundę każda witryna, bez logowania, kluczy i obchodzenia odmów. Kto odmówił, wymienia `apps/api/src/products/chains/index.ts`. Bierzemy nazwę, markę, dział, wielkość, cenę, adres strony i małe zdjęcie, a gdzie sklep je podaje, także kod kreskowy, skład i wartości w 100 g. Kody kreskowe łączą to, co sprzedaje kilka sieci: skład i wartości, które podaje jedna, służą wszystkim, a strona produktu mówi, od kogo są. O rzeczy tych sieci nie pytamy Open Food Facts, wystarcza kopia. Promocja bez podanego ostatniego dnia nie jest ceną. Ile czego jest i skąd, mówi tabela niżej. |
| Skład i wartości od producentów | strony 49 producentów (lista w `apps/api/src/products/makers.ts`) i sklep lisek.app, pytany tylko o pojedyncze kody kreskowe | prawa mają producenci i sklep; czytane na własny użytek z decyzji właściciela aplikacji | 23 grudnia 2026: 6473 strony producentów, na nich 5174 składy i 3551 tabel wartości w 100 g. Lisek znał 246 z 1437 kodów (192 składy). Strona produktu podaje, od kogo to jest, z adresem. Skład musi być cały i tylko jednego produktu: urwany, reklamowy albo kilku smaków na jednej stronie pomijamy, podobnie wartości dania po przygotowaniu. Bez kodu kreskowego strona producenta należy do produktu tylko wtedy, gdy jego marka jest w nazwie i zgadzają się wszystkie pozostałe słowa (smak, rodzaj, procent tłuszczu, „light”, „bez laktozy”). Sprawdzone na 548 produktach, których kody znamy, przy zakrytych kodach: 103 trafiły na właściwą stronę, 4 na niewłaściwą (ich nazwy w Open Food Facts przemilczały „Zero Cukru”, „bez laktozy” albo wielkość), a reszta na żadną; wśród produktów ze sklepów nie było ani jednej pomyłki. Pominięte: hochland.pl, przysnacki.pl i merci.pl, bo ich strony nie mówią jasno, o którym produkcie są, oraz oyakata.com.pl, bo nie podaje składów, a wartości ma tylko dla dania po przygotowaniu. Pliku `maker-products.json` nie ma w repozytorium: robi go skryptem `catalog:maker-products` osoba, która prowadzi serwer. |
| Promocje | gazetki, które osoba ma i sama wybiera, oraz, gdy to włączy, gazetki ze stron siedmiu sieci (adresy w `apps/api/src/leaflets/sources.ts`) | prawa do gazetki ma sieć | Zapisujemy nazwę, cenę, daty i adres gazetki, tylko dla osoby, która je dodała albo włączyła wczytywanie. Przy promocji wczytanej w tle zostaje mały wycinek strony (do 480 pikseli), widoczny tylko dla tej osoby. Po końcu promocji zostaje tylko najnowszy wycinek tej samej rzeczy, przez 90 dni, a wycinek promocji usuniętej przez osobę znika od razu. Całych stron nie zapisujemy. Ze stron działów z jedzeniem na lidl.pl bierzemy nazwę, cenę, dni i zdjęcie, także z dalszych części list. Z marketdino.pl bierzemy listę gazetek z produktami, które sieć na ich stronach wymienia, i strony tych produktów (nazwa, cena, dni, zdjęcie i kod kreskowy). Klucza, którym strona Dino pyta własny serwer, nie używamy. Promocja bez zdjęcia pożycza je od produktu tej samej sieci (wiersz „Produkty Biedronki, Lidla i Dino”), ale tylko przy tych samych słowach w nazwie i tej samej wielkości, więc rzadko: 21 grudnia pasowało 6 z 53 promocji Biedronki. To nie są oficjalne API, więc po zmianie strony sieć może przestać działać i ekran to powie. Pominięte: gazetki Kauflandu (odrzuca programy) i Carrefoura (nikt o nie nie prosił). Co te sieci sprzedają, wiemy skądinąd (wiersz „Produkty pozostałych sieci”). Od 23 grudnia 2026 o tym, co czytamy, nie rozstrzygają `robots.txt` ani regulaminy: dane są na własny użytek właściciela aplikacji i to jego decyzja. Regulamin sklepu internetowego Lidla (XIII.8) zabrania kopiowania serwisu bez zgody, regulamin Biedronki pozwala zapisywać treści na własny użytek osobisty, a regulaminów Dino, Netto, Stokrotki, Aldi, POLOmarketu i Glovo nie sprawdziliśmy do końca. Odmów, logowania i kluczy nie obchodzimy. |
| Czas kodowania | [WakaTime](https://wakatime.com/developers), API v1 (opis z 2026-12-24) | dane osoby z jej własnego konta | Serwer pyta tokenem, który osoba wkleja w Ustawieniach: o sumy dni (`summaries`) i o godziny dnia (`durations`), najwyżej raz na sekundę, bez nazwy aplikacji i kontaktu. Widzi je tylko ta osoba. Adres jest wyłącznie w `apps/api/src/coding/wakatime.ts`. |
| Ćwiczenia | [free-exercise-db](https://github.com/yuhonas/free-exercise-db) 1.1.0 | Unlicense | Nazwy, sprzęt i partie mięśni 887 ćwiczeń w `apps/api/data/exercise-catalog.json`. Bez zdjęć (niepewne pochodzenie) i bez angielskich instrukcji. Siedem wierszy z oczywistym błędem w sprzęcie albo mięśniach poprawia skrypt (`CORRECTIONS`). Polskie nazwy (`exercise-names-pl.json`) i opisy wykonania (`packages/shared/src/content/exercise-guides.ts`, `exercise-guides-more.ts`) są własne. |
| Ćwiczenia dopisane w Baseline | własne | jak reszta kodu | 171 ćwiczeń, których otwarta baza nie ma, w `apps/api/data/exercise-own.json`, z własnymi opisami wykonania. Czego brakuje, sprawdziliśmy 23 grudnia 2026 w spisach nazw trzech atlasów: [Fabryka Siły](https://www.fabrykasily.pl/atlas-cwiczen), [SmartWorkout](https://smartworkout.app/pl/atlas-cwiczen) i [MuscleWiki](https://musclewiki.com). Wzięliśmy z nich tylko to, jakie ćwiczenia istnieją i jak się je nazywa: żadnych opisów, zdjęć ani filmów. Z [ExerciseDB](https://exercisedb.io) nie wzięliśmy nic, bo swoją bazę sprzedaje. |
| Rysunki ćwiczeń | [Everkinetic](https://github.com/everkinetic/data) i [Workout Guide](https://github.com/bryllim/workout-guide) (Bryl Lim, na podstawie Everkinetic) | CC BY-SA 4.0 | 123 rysunki w `apps/web/public/exercises`, przycięte, pomniejszone i przebarwione, na tej samej licencji. Autorów i licencję podaje ekran ćwiczenia. Ćwiczenie bez rysunku dokładnie tego ruchu ma sam opis. Film otwiera się w YouTube dopiero po kliknięciu, jako wyszukiwanie albo, przy własnym ćwiczeniu, pod podanym linkiem: aplikacja niczego stamtąd nie wczytuje. |
| Sylwetka i mięśnie | [MuscleMap](https://github.com/melihcolpan/MuscleMap), w większości za [react-native-body-highlighter](https://github.com/HichamELBSI/react-native-body-highlighter) | MIT | Obrysy w `apps/web/public/muscles`, obie licencje w `LICENSE.txt` obok nich. Części klatki, barków, kapturów i brzucha to te same obrysy przycięte w skrypcie. Które mięśnie pracują, a które pomagają, mówi katalog ćwiczeń, a na którą część ćwiczenie kładzie nacisk, własne reguły z `apps/api/scripts/muscle-parts.ts` (z tego, jak się je robi, nie z pomiarów). Procentów nie podajemy, bo nikt ich dla tych ćwiczeń nie zmierzył; ekran ćwiczenia podaje badania. |

### Sieci i sklepy internetowe

Stan z 25 grudnia 2026. „Wartości” to produkty, o których wiadomo, co mają w 100 g (od sieci, producenta, z Open Food Facts albo z tabel, bez szacunków), a „skład” te, których listę składników znamy. Razem wartości bez szacunku ma 72 na 100 produktów, a znany skład 73 na 100.

| Sieć | Skąd | Produkty | Z ceną | Wartości | Skład | Co warto wiedzieć |
|---|---|---:|---:|---:|---:|---|
| E.Leclerc | własne sklepy internetowe: leclerc.com.pl (Warszawa, Bielany) i leclerc.warszawa.pl (Warszawa, Ursynów) | 24 493 | 24 491 | 19 694 | 19 839 | Każdy sklep tej sieci ma własny zakres i ceny. Dziesięć innych sklepów internetowych E.Leclerc nie wpuszcza programów. |
| Auchan | Pyszne.pl (3 sklepy) i mapa strony zakupy.auchan.pl | 17 763 | 8663 | 8138 | 6368 | Własny sklep internetowy nie daje programom swoich działów, tylko mapę strony i zdjęcia. Rzeczy znane tylko z mapy nie mają ceny. Cen z dostaw nie było z czym porównać, więc nie liczą się do kosztu zakupów. |
| Społem | własne sklepy internetowe w Warszawie (Hala Banacha), Kielcach i Białymstoku | 15 580 | 15 104 | 12 053 | 12 450 | Każda spółdzielnia ma własny zakres i ceny. |
| Polski Koszyk | polskikoszyk.pl | 15 222 | 15 221 | 12 286 | 14 194 | Sklep internetowy. |
| Carrefour | Pyszne.pl (40 sklepów) | 12 120 | 12 086 | 9160 | 8461 | Ceny są te same w całej Polsce i takie jak w Open Prices, więc liczą się do kosztu zakupów. Własna strona odmawia programom. |
| Intermarché | zakupy.intermarche.pl (Luboń i Swarzędz) | 11 360 | 11 358 | 8902 | 9384 | Każdy sklep ma własny zakres i ceny. |
| Frisco | frisco.pl (plik z całą ofertą) | 10 688 | 10 674 | 7491 | 6934 | Supermarket internetowy. |
| Spar | własny sklep internetowy w Warszawie | 10 270 | 9382 | 8404 | 9191 | W każdym mieście jest własny zakres i ceny. |
| Kaufland | Glovo (Wrocław, Rzeszów, Katowice i Kraków) i promocje z kaufland.pl | 8564 | 8476 | 3878 | 4423 | Ceny w Glovo zgadzały się z gazetką w 37 z 43 porównanych przypadków, więc liczą się do kosztu zakupów. |
| Groszek | Wolt (3 sklepy w Warszawie) | 7907 | 7906 | 5874 | 5471 | Przy dostawie drożej niż w sklepie. |
| Delio | delio.com.pl | 7067 | 7067 | 6025 | 6455 | Supermarket internetowy. |
| Stokrotka | sklep.stokrotka.pl (8 sklepów, po kilka w tygodniu) | 6557 | 6549 | 4563 | 5159 | Najszerszy zakres ma sklep w Lublinie. |
| Żabka | Pyszne.pl (Warszawa) i zabka.pl | 5887 | 5680 | 4639 | 4502 | Ceny jak w sklepie, ale w każdym mieście trochę inne. Z własnej strony są jej marki, wypieki i menu. |
| Lewiatan | Wolt (8 sklepów w Warszawie) i lewiatan.pl | 5559 | 5214 | 4300 | 3959 | Przy dostawie drożej niż w sklepie, średnio o jedną piątą. Z własnej strony są tylko jej marki, bez cen. |
| Lisek | lisek.app | 4951 | 4951 | 3619 | 3581 | Sklep z dostawą w Warszawie. |
| Bee.pl | bee.pl | 4775 | 4775 | 3755 | 4377 | Zdrowa żywność wysyłana w paczkach. |
| Biedronka | zakupy.biedronka.pl i Glovo | 3777 | 2843 | 2353 | 1995 | Szczegóły w wierszu „Produkty Biedronki, Lidla i Dino” wyżej. |
| Organic Market | organic24.pl | 3135 | 3135 | 2484 | 2818 | Żywność ekologiczna. |
| Rossmann | rossmann.pl | 2978 | 2978 | 2511 | 2806 | Tylko jedzenie i napoje. |
| Bolt Market | Bolt (Warszawa) | 1973 | 1973 | 960 | 808 | Sklep z samą dostawą. |
| Kuchnie Świata | sklep.kuchnieswiata.com.pl | 1910 | 1908 | 1484 | 1746 | Składniki kuchni z całego świata. |
| Aldi | aldi.pl | 1416 | 110 | 422 | 45 | Strona pokazuje, co jest w sklepach, a cenę podaje przy nielicznych. |
| Dino | marketdino.pl | 1190 | 696 | 630 | 293 | Szczegóły w wierszu „Produkty Biedronki, Lidla i Dino” wyżej. |
| Chata Polska | Wolt (1 sklep we Wrocławiu) | 1165 | 1165 | 946 | 977 | Przy dostawie drożej niż w sklepie. |
| Lidl | lidl.pl | 850 | 88 | 600 | 253 | Szczegóły w wierszu „Produkty Biedronki, Lidla i Dino” wyżej. |
| Circle K | Glovo (Warszawa) | 444 | 444 | 243 | 232 | Sklepy na stacjach paliw. |
| POLOmarket | polomarket.pl | 419 | 247 | 124 | 62 | Tylko to, co jest w promocji. Cała oferta jest za logowaniem. |
| Netto | netto.pl | 365 | 1 | 148 | 16 | Marki własne i wypieki, prawie bez cen. Reszta oferty jest tylko w gazetkach. |
| Delikatesy Centrum | Open Food Facts | 24 | 0 | 24 | 10 | Tylko marki własne. Sklep internetowy nie działał. |
| Makro | Open Food Facts | 5 | 0 | 5 | 1 | Tylko marki własne. Strona odmawia programom. |
| Selgros | Open Food Facts | 1 | 0 | 1 | 1 | Tylko marki własne. Sklepu internetowego nie ma. |

Ceny z dostaw porównaliśmy w grudniu 2026 z tym, co wiadomo o cenach w sklepach. Kaufland w Glovo zgadzał się ze swoją gazetką w 37 z 43 przypadków, a Carrefour i Żabka w Pyszne.pl różniły się od Open Prices zwykle o 1–2%. Lewiatan w Wolcie był droższy o jedną piątą, a E.Leclerc z dowozem o 15% droższy niż we własnym sklepie internetowym. Cen Auchan nie było z czym porównać. Dlatego z cen od tych, którzy dowożą, do kosztu listy zakupów wchodzą tylko ceny Biedronki, Carrefoura, Kauflandu i Żabki. Pozostałe stoją przy produkcie z dopiskiem, skąd są.

## Konwencje

Zasady pracy nad kodem (kontrakt, dane, teksty, commity) są w [CLAUDE.md](CLAUDE.md).
