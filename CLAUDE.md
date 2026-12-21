# Baseline

Aplikacja do nawyków, treningu siłowego, żywienia, dziennika, planu dnia i z asystentem AI.

Jest głównie dla osób bez depresji, które chcą budować nawyki i rozwijać się na podstawie wiedzy naukowej i analizy AI. Nie dodawaj narzędzi klinicznych: kwestionariuszy objawów, planu bezpieczeństwa ani strony pomocy (były i zostały usunięte). Numery pomocy zostają tylko w asystencie, po słowach o śmierci lub samookaleczeniu.

Monorepo pnpm:

- `apps/api` — API (Hono + zod-openapi, PostgreSQL przez Drizzle, Better Auth), uruchamiane przez `tsx`.
- `apps/web` — Nuxt 4 jako aplikacja kliencka (`ssr: false`) i PWA; rozmawia z API na własnym originie.
- `packages/shared` — czysty TypeScript: schematy Zod, logika domenowa, treści statyczne. Bez Hono, Vue i Node.
- `packages/api-client` — typy generowane z `apps/api/openapi/openapi.json` i klient `openapi-fetch`.
- `e2e` — testy Playwright na zbudowanej aplikacji serwowanej przez API.
- `apps/mobile` — aplikacja na Androida we Flutterze (Riverpod, go_router, sqflite), bez `package.json`. Zasady niżej, w „Aplikacja mobilna”.
- `research/sleep-stages` — skrypty w Pythonie, którymi powstała sieć licząca fazy snu na telefonie. Nie są częścią aplikacji ani `pnpm check`. Zasady niżej, w „Aplikacja mobilna”.

## Środowisko

- NixOS: `node`, `pnpm`, `postgres` i przeglądarki Playwright pochodzą z dev-shella. Polecenia uruchamiaj przez `nix develop -c pnpm …` (albo w powłoce z direnv).
- Baza do pracy: `pnpm db:up` (klaster w `.data/postgres`, bez Dockera), pierwsze konto: `pnpm user:create`, start: `pnpm dev`.
- Całość w Dockerze, jak na serwerze: `pnpm docker:up` (http://localhost:8080, własna baza na wolumenie, sekrety w `.env.docker`). Kontenery działają z `NODE_ENV=production`, więc zmiany w logowaniu i limitach sprawdzaj także tam.
- Przed zakończeniem pracy: `pnpm check` (typy, lint, testy, zgodność kontraktu). Po zmianach w interfejsie także `pnpm e2e`.
- Nie otwieraj plików `.env`. Sekrety istnieją tylko tam.

## Commits

- Commity mają być w języku angielskim
- NIE dodawaj linii `Co-Authored-By` (ani żadnej innej atrybucji Claude) do wiadomości commitów.
- Dotyczy to też opisów pull requestów: bez stopki "Generated with Claude Code".
- Po zakończeniu pracy nad zadaniem zrób commit ze zmianami, bez czekania na osobną prośbę.
- Commituj tylko pliki zmienione w tej rozmowie, w osobnych, logicznych commitach, z krótkim opisem po polsku w stylu istniejących commitów (`feat(web): ...`, `fix(api): ...`, `docs: ...`).
- Nie commituj plików z sekretami i nie rób `git push`, chyba że użytkownik o to poprosi.

## Kontrakt API

- Każda trasa to `createRoute` w `apps/api/src/<moduł>/contract.ts`, handler w `handlers.ts`, logika i dostęp do bazy w `service.ts`. Trasę dopisuje się do tabeli w `src/endpoints.ts`.
- Schematy żądań i odpowiedzi żyją w `packages/shared/src/schemas` jako zwykły Zod. Schemat, który ma być nazwanym typem w kliencie, dostaje `.meta({ id: 'Nazwa' })`.
- Nazwany schemat, który może być `null`, zapisuj jako `orNull(Schemat)`, nie `.nullable()` — generator OpenAPI psuje to drugie.
- Odpowiedzi wysyłaj przez `ok(c, Schemat, dane)`: treść niezgodna z kontraktem nie wychodzi z serwera.
- Błędy to `throw new ApiError(status, code, opis)`; klient tłumaczy `code`, nie zdanie z serwera.
- Po każdej zmianie trasy lub schematu: `pnpm contract` (eksport `openapi.json` i typów klienta). Test kontraktu wykrywa rozjazd.
- Trasa bez sesji pod `/api/v1` to decyzja: trzeba ją dopisać do listy w `apps/api/test/contract.test.ts`.

## Dane

- Każda tabela aplikacji ma `user_id uuid not null references users(id) on delete cascade`. Serwisy przyjmują `userId` jako pierwszy argument i zawsze po nim filtrują. Każdy moduł dopisuje przypadki do `apps/api/test/isolation.test.ts`.
- Identyfikatory wierszy nadaje klient (`newId()` z `@baseline/shared`, UUIDv7). Zapisy muszą być idempotentne: powtórzone żądanie nie tworzy drugiego wiersza.
- Wpisy dzienne mają lokalną datę `YYYY-MM-DD`, którą wysyła klient. Serwer nie zgaduje dnia ze znacznika czasu. Chwile to `timestamptz`.
- Tabela z kolumną `updated_at` dostaje w swojej migracji trigger `<tabela>_set_updated_at` (wzór: `drizzle/0001_updated_at_triggers.sql`).
- Migracje: zmień schemat w `src/db/schema`, potem `pnpm db:generate` z nazwą; SQL przeczytaj przed commitem. Własny SQL: `drizzle-kit generate --custom`.
- XP i poziomy liczone są z księgi `activity_events` (`recordActivity`), w której fakt zapisuje się raz. Poziomu nie przechowujemy.
- Osiągnięcia i mapa roku nie mają tabel: liczy je z księgi `domain/milestones.ts`. Nagradzamy pojawianie się, nigdy wynik, wagę ani nieprzerwaną serię. Nieudane wyzwanie nic nie kosztuje i nic o nim nie mówimy.
- Treść powiadomień (`content/reminders.ts`) widać na zablokowanym ekranie: żadnych danych użytkownika i żadnego „opuszczono”. Wyjątkiem jest powiadomienie „Teraz” na Androidzie: ma nazwy, bo po to jest, więc domyślnie jest wyłączone, a na blokadę ma osobny tekst bez danych. Adres urządzenia musi należeć do znanej usługi push (`isPushService`), inaczej serwer dałoby się skłonić do wywołania dowolnego adresu.
- Wyjątek od `user_id not null`: wspólne katalogi (`exercises`, `foods`, `recipes`). Wiersz bez `user_id` jest katalogowy, czyta go każdy, a zapisuje wyłącznie ładowanie pliku z `apps/api/data` przy starcie serwera (`src/training/catalog.ts`, `src/nutrition/catalog.ts`, `src/nutrition/recipe-catalog.ts`). Id katalogowe wynika z klucza źródła, więc ponowne ładowanie go nie zmienia.
- Kod kreskowy zapisujemy w postaci z `barcodeOf` (8 albo 13 cyfr, z poprawną cyfrą kontrolną). Open Food Facts pyta wyłącznie serwer (`src/nutrition/open-food-facts.ts`) i wysyła tylko kod, także po zdjęcia. Odpowiedzi nie zapisujemy sami: produkt powstaje, gdy osoba sprawdzi wartości i je zapisze. W testach zawsze atrapa (`test/setup/open-food-facts.ts`).
- Katalog sklepów (`apps/api/data/shops-pl.json`, OpenStreetMap, ODbL) nie ma tabeli: `src/shops/catalog.ts` czyta go do pamięci przy pierwszym pytaniu. Sklep wybrany przez osobę to kopia w `followed_shops`, więc nowy plik niczego nie psuje. Publicznego Overpass aplikacja nigdy nie pyta. W testach mały katalog (`test/setup/shops.ts`).
- Położenie osoby idzie tylko na własny serwer, w treści `POST` (adresy trafiają do logów), zaokrąglone w przeglądarce do około 100 m. Nie zapisujemy go ani nie logujemy.
- Katalog produktów (`apps/api/data/products-pl.json`, Open Food Facts, ODbL) działa tak samo: `src/nutrition/product-catalog.ts`, bez tabeli, w testach mały (`test/setup/products.ts`). Służy do łączenia promocji z produktem (`src/offers/link.ts`): najpierw kod kreskowy podany przez sieć, potem model wybiera jeden z najwyżej ośmiu znalezionych po nazwie albo żaden. Kodu spoza listy nie przyjmujemy. Przy promocji zostaje, kto wskazał produkt (`productBy`), ekran to mówi, a wyboru osoby (`person`) nic już nie zmienia. Sam katalog niczego nie zapisuje. Ich wyszukiwarki nie pytamy.
- Promocje pochodzą z gazetki, którą osoba sama wybrała, z ręcznego wpisu albo z gazetek, które serwer wczytuje w tle (`src/leaflets`), gdy osoba to włączyła. Widzi je tylko ona. Adresy i czytanie stron sieci są wyłącznie w `sources.ts`, a każda sieć ma tam listę dozwolonych hostów. Kolejna sieć to decyzja: Kaufland i Carrefour są pominięte celowo (powody w pliku), a Lidl jest z decyzji właściciela. Zabezpieczeń przed programami nie obchodzimy.
- Cennik (`src/prices`) ma trzy źródła i żadnego innego: ceny wpisane przez osobę (tabela `prices`), ceny sprzed promocji liczone w locie z jej promocji (`offers.regular_price_gr`, bez kopiowania) i kopię Open Prices (`apps/api/data/prices-pl.json`, ODbL), budowaną ręcznie skryptem `catalog:prices`. Kopia działa jak katalog sklepów: bez tabeli, w pamięci, w testach mały plik (`test/setup/open-prices.ts`), a osoba dostaje z niej tylko ceny sieci swoich sklepów. W czasie działania aplikacja Open Prices nie pyta. Kolejne źródło cen to decyzja: sprawdzone i odrzucone są w README.
- Gazetki w tle: domyślnie wyłączone. Jedna runda na osobę naraz (`leaseUntil`), a strona raz odczytana trafia do `pages_done` w tej samej transakcji co promocje, więc nie płacimy za nią drugi raz. Id promocji wynika ze strony, dlatego poprawiona albo usunięta przez osobę zostaje taka, jaką zostawiła. Promocja z `leaflet_url` jest niesprawdzona i ekran to mówi, a zapis przez osobę czyści to pole. Bez znanego ostatniego dnia promocji nie zapisujemy. Z obrazu strony zostaje tylko mały wycinek przy promocji (`offer_pictures`), usuwany po jej końcu i pomijany w eksporcie, bo należy do sieci. W testach zawsze atrapa stron (`test/setup/leaflets.ts`).
- Ze stron dwóch sieci, z decyzji właściciela, bierzemy też produkty, bez modelu i bez kosztu (`loadSites`), przed czytaniem gazetek. Lidl daje gotowe promocje na jedzenie (cena, dni, zdjęcie). Jego `robots.txt` zabrania dalszych części list (`offset`, `id`, `sort`), więc czytamy tylko zwykłe strony działów. Sklep Biedronki nie pokazuje cen, więc pożycza tylko zdjęcia promocjom, które ich nie mają. Ta sama promocja ze strony i z gazetki to jedna (`sameOffer`), a zdjęcie bierzemy tylko przy tych samych słowach w nazwie (`sameNamed`): złe zdjęcie jest gorsze niż żadne.
- Produkty Biedronki z wartościami w 100 g (`src/nutrition/shop-foods.ts`) są w `foods` ze źródłem `biedronka`, bez `namePl`. Plik robi ręcznie skrypt `catalog:biedronka` do `.data`. Nie commituj go: regulamin pozwala na własny użytek, nie na rozpowszechnianie. Testy go nie widzą (`DATA_DIR`).
- Trening zapisuje się jako cały dokument (`PUT /workouts/{id}`) z numerem rewizji `rev`, który podnosi urządzenie. Serwer ignoruje rewizję nie wyższą od zapisanej. Nowe dokumenty edytowane offline rób tak samo.
- Reguły liczone po obu stronach (progresja, rekordy, trend wagi, powtarzanie w planie) żyją w `packages/shared/src/domain` jako czyste funkcje. Aplikacja liczy nimi bez połączenia, serwer tymi samymi przy zapisie.
- Godzina w planie to `HH:MM` dnia użytkownika, nigdy chwila: 7:30 zostaje 7:30 po zmianie czasu.
- Noc (`nights`) jest jedna na dzień przebudzenia i urządzenie (`trackers`: opaska, z którą telefon łączy się sam, aplikacja, którą czyta, plik z WHOOP albo program z kluczem), a nowy zapis ją zastępuje. Gdy ten sam dzień zmierzyło kilka urządzeń, o tym, która noc się liczy, rozstrzyga wyłącznie `src/nights/counted.ts`. Sama nie daje XP i nie dostaje oceny. Porównujemy ją tylko z nocami tej samej osoby z tego samego urządzenia (`usualRange`), a na wykresie każde urządzenie ma własną linię (`nightLines`). Wyjątkiem są urządzenia, które osoba sama połączyła (`trackers.joined_to`): mają wspólną linię i zakres, ale noc zostaje przy tym, które ją zmierzyło. Nie łączymy ich sami. Do nawyku snu liczą się najpierw godziny z check-inu, dopiero potem z opaski.
- Przebieg nocy (`nights.stages`) to jedna litera na każde pół minuty od `startedAt`. Wysyła go tylko urządzenie, które go zna, lista nocy go nie oddaje, a noc wysłana bez niego go traci, bo jest liczony od jej początku. Jedną noc z przebiegiem, tętnem i HRV co 5 minut oddaje `GET /api/v1/nights/{date}` (`src/nights/detail.ts`), tylko z sesją. Jak czytać przebieg, mówi `domain/night-detail.ts`. Sen pokazujemy jako fakty obok zwykłego zakresu tej osoby: bez oceny snu, potrzeby i długu snu, procentu regularności i celu dla faz. To decyzja właściciela.
- Kroki (`step_days`, godzinami), tętno dnia (`heart_days`, co 5 minut) i treningu (`workout_hearts`, co 5 sekund) mają osobny wiersz na urządzenie. Które z nich liczy się w danej godzinie albo odcinku, rozstrzyga przy odczycie wyłącznie `packages/shared/src/domain/signals.ts`: pierwsze w kolejności osoby, które wtedy mierzyło. Nigdy nie sumujemy, nie uśredniamy ani nie przeliczamy między urządzeniami. Główne urządzenie wybiera się osobno dla snu, kroków i tętna (`SIGNALS`, `chosen_at`, `steps_chosen_at`, `heart_chosen_at`). Nie dają XP i nie mają celu.
- Wyniku stresu nie ma i nie dodawaj go. „Pobudzenie ciała” (`arousedStretches`) to odcinki w bezruchu z tętnem powyżej i HRV poniżej zwykłego zakresu tej samej osoby z tego samego urządzenia, bez nocy i treningów, od 10 dni danych. Źródła są w `content/signal-sources.ts`. Urządzenie, które nie mówi o bezruchu, go nie daje.
- Obciążenie (`domain/load.ts`, `src/signals/load.ts`) liczy wyłącznie serwer, przy odczycie: z tętna dnia rozstrzygniętego przez `countedHeart`, a tam, gdzie jest tętno treningu, z niego. Nie ma tabeli ani wersji w Darcie: `lib/domain/load.dart` tylko pokazuje odpowiedź serwera, jak `apps/web/app/utils/load.ts`, i nie dopisuj tam liczenia. Wzór, strefy, tętno maksymalne z wieku i warunek pełnego dnia mają źródła w nagłówku pliku. Próg 40% rezerwy tętna i użycie wzoru dla całego dnia są nasze i ekran to mówi. Mnożników 0,64 i 0,86 nie dodawaj: w pracy Banistera ich nie ma. Dnia zmierzonego krócej niż 10 godzin poza nocą nie przeliczamy w górę i nie wchodzi do zwykłego zakresu. Obciążenie nie ma celu, skali 0–21, XP, „regeneracji” ani stosunku obciążenia ostrego do przewlekłego: to decyzja właściciela.
- Własne tętno maksymalne (`user_profiles.max_heart_rate`) pominięte przy zapisie profilu zostaje, jakie było, bo starsza aplikacja go nie zna. Czyści je dopiero `null`. Telefon wysyła to pole zawsze, także puste (`Session.saveProfile`), bo wygenerowane `Profile.toJson()` pomija `null`.
- Kopię danych z WHOOP czyta przeglądarka (`domain/whoop-export.ts`, `apps/web/app/utils/zip.ts`). Na serwer idą z niej tylko noce, zwykłą trasą `PUT /api/v1/nights` pod `whoop.export`. Regeneracja, treningi i dziennik nie opuszczają przeglądarki: wzięcie z pliku czegoś więcej to decyzja. Co jest nocą, rozstrzyga ta sama reguła co w `lib/domain/nights.dart` (od 3 godzin, najdłuższy sen dnia). Prawdziwych plików nie commituj ani nie używaj w testach.
- Klucz urządzenia otwiera tylko `PUT /api/v1/nights` (`requireSender`), a w bazie jest wyłącznie jego skrót. Kolejna trasa dla kluczy to decyzja: pilnuje tego lista w `apps/api/test/contract.test.ts`. Opisy pól w `schemas/nights.ts` są dokumentacją dla autorów programów, a przykład w README ma działać po wklejeniu.
- Tabele `questionnaire_responses` i `safety_plans` są nieużywane, ale celowo zostają w schemacie: mogą mieć dane, które obejmuje eksport konta. Usunięcie ich ze schematu skasuje te dane przy następnej migracji.
- Wiersz, który serwer tworzy sam (kolejna runda zadania powtarzalnego), dostaje id wynikające z danych (`derivedId` w `src/db/catalog-id.ts`), żeby powtórzone żądanie nie zrobiło drugiego. Klient takich wierszy nie tworzy: pojawiają się po synchronizacji.

## Teksty w interfejsie

- Żadnych tekstów wpisanych w komponenty: wszystko przez `t()` i `apps/web/i18n/locales/pl.json`. Test pilnuje, by nie było kluczy brakujących ani nieużywanych.
- Piszemy ludzkim, prostym językiem po polsku, w formie „Ty", krótkimi zdaniami. Formy neutralne płciowo („Zapisano", nie „Zapisałeś").
- Bez zawstydzania: aplikacja nie ocenia, nie straszy i nie używa czerwieni dla „przekroczono cel".
- Liczby wpisywane przez ludzi czytaj przez `parseDecimal` (przecinek i kropka), pokazuj przez `formatDecimal`.

## Opisy i rysunki ćwiczeń

- Jak wykonać ćwiczenie, mówi `packages/shared/src/content/exercise-guides.ts`. Każde ćwiczenie z polską nazwą ma tam opis (pilnuje tego test). Opis mówi, co zrobić, nie co to daje.
- Rysunek musi pokazywać dokładnie to ćwiczenie: ten sam sprzęt, chwyt i pozycję. Gdy takiego nie ma, zostaje sam opis. Każdy nowy obejrzyj przed dodaniem.
- Pliki w `apps/web/public/exercises` powstają ze skryptu `build-exercise-pictures.mjs` i są na CC BY-SA 4.0: autorzy i licencja muszą zostać pod rysunkami. Nowe źródło obrazków wymaga jasnej licencji; zdjęć z free-exercise-db nie bierzemy. Kopię dla telefonu robi `pnpm mobile:sync`.
- Praca mięśni ma dwa stopnie: główny i pomocniczy (`musclesAtWork`), te same, którymi liczymy serie w tygodniu. Procentów nie dodawaj: nie ma badań, z których dałoby się je uczciwie wziąć.
- Sylwetka w `apps/web/public/muscles` powstaje ze skryptu `build-muscle-map.mjs` (MIT, `LICENSE.txt` zostaje obok plików). Nowa partia mięśni wymaga obrysu i wpisu w `muscle-map.ts`.

## Dowody i bezpieczeństwo

- Każde twierdzenie „naukowe" w treści aplikacji ma źródło sprawdzone u źródła (DOI lub PMID) i uczciwą ocenę siły dowodów. Słabe dowody opisujemy jako słabe.
- Uzasadnienia opieraj na badaniach zdrowych dorosłych. Wynik terapii albo badania pacjentów nie mówi, co nawyk daje osobie zdrowej.
- Aplikacja wspiera, nie leczy: bez diagnoz, bez obietnic, bez skrajnych zaleceń dietetycznych.
- Numery pomocowe są w `packages/shared/src/content/crisis-resources.ts` z datą weryfikacji. Zanim je zmienisz, sprawdź u operatora.
- Cechy produktu („dużo białka”, „mało cukru”) to wyłącznie definicje z rozporządzenia 1924/2006 (`domain/claims.ts`). Nowa cecha wymaga progu z aktu prawnego. Cech w rodzaju „dużo cukru” nie dodajemy, bo to ocena.
- Dane o zdrowiu i dziennik nie trafiają do pamięci podręcznej przeglądarki (`/api` jest w service workerze `NetworkOnly`). To, co ma działać offline, zapisujemy świadomie.

- pdf.js (`utils/leaflet-pages.ts`) ładuje się dopiero przy pierwszym PDF-ie i nie jest w pamięci PWA. Działa bez WebAssembly, bo polityka stron go nie dopuszcza: zapasowe dekodery są pod `/pdfjs`.
- Strony mają ścisłą politykę bezpieczeństwa (`src/http/web-headers.ts`): skrypty tylko z builda, żadnych obcych adresów. Nowe źródło (np. mapa, obcy obrazek) to decyzja, a nie poprawka. Fixture E2E wykrywa naruszenia na każdym ekranie.
- Tabela z `user_id` sama trafia do eksportu danych i znika z kontem. Tabelę z sekretami dopisz do `LEFT_OUT` w `src/account/data.ts`, a pojedynczą kolumnę ze skrótem klucza pomija się w `exportAccount`.

## Asystent AI

- Moduł `apps/api/src/assistant`. Model dostaje dane wyłącznie przez narzędzia z `tools.ts`, a każde sprawdza zgodę (`needs` i `allow`). Nowa część danych to nowy przełącznik, domyślnie wyłączony dla istniejących zgód.
- Promocje, listę zakupów i to, które składniki przepisów są w promocji, asystent czyta tylko za zgodą `shopping`.
- Model niczego nie zapisuje. Narzędzia `propose_*` zwracają propozycję, a zapis robi `decideAction` po zatwierdzeniu, tymi samymi serwisami co zwykłe trasy. Propozycja tylko dodaje: przyjęty plan treningowy staje się aktywny wyłącznie wtedy, gdy osoba nie ma innego aktywnego.
- `strict: true` mają tylko narzędzia do czytania. API składa wszystkie takie schematy w jedną gramatykę o ograniczonym rozmiarze, a pola `null` i zagnieżdżone listy z `propose_*` się w niej nie mieszczą (błąd 400 przy każdym pytaniu). Dane od modelu i tak sprawdza `runTool`. Nowe narzędzie do czytania nie może mieć pól `null`, a wszystkich z `strict` może być najwyżej 20: pilnuje tego test „stays within the limits of strict tool use”.
- Historia rozmowy jest tylko dopisywana i wraca do modelu co do znaku (bloki myślenia są ważne tylko w niezmienionej rozmowie). Data, godzina i decyzje idą w notatce `<app>` przy pytaniu, nigdy w instrukcjach.
- Zmiana instrukcji, narzędzi, ich opisów lub modelu zamyka rozpoczęte rozmowy (zostają do czytania). Nie zmieniaj ich bez powodu.
- Liczby na ekranie pochodzą z aplikacji (`facts.ts`), nie z tekstu modelu. Numery pomocy tylko z `crisis-resources.ts`, a `mentionsSelfHarm` pokazuje je bez udziału modelu.
- Czytanie gazetki (`src/offers/leaflet.ts`) to osobne wywołanie, nie rozmowa: dostaje jedną stronę i dzisiejszą datę, nic o osobie, więc nie wymaga zgody na asystenta. Ekran mówi, dokąd idzie strona, zanim osoba ją wyśle. Trasa nic nie zapisuje: promocje zapisuje osoba po sprawdzeniu. Wczytywanie w tle woła tę samą funkcję (`readPage`), z własnym modelem i częścią budżetu. Tylko wtedy model podaje też miejsce promocji na stronie: w pikselach, nie w ułamkach, a za dużą stronę zmniejszamy sami (`src/leaflets/picture.ts`), żeby obie strony liczyły te same piksele. Budżet, koszt i błędy modelu są wspólne (`src/assistant/usage.ts`). Łączenie z produktami to trzecie takie wywołanie: sam tekst promocji i kandydaci, bez obrazu i bez danych osoby.
- Testy nigdy nie wołają prawdziwego API: `test/setup/claude.ts` udaje je w jego formacie. Przed zmianą wywołań przeczytaj aktualną dokumentację Claude API.

## Aplikacja mobilna

- Flutter, Android SDK i emulator są tylko w `nix develop .#mobile`. Przed zakończeniem pracy nad `apps/mobile`: `pnpm mobile:check`, a po zmianach w interfejsie także `pnpm mobile:e2e` (emulator, prawdziwe API, tymczasowa baza).
- Nic, co ma źródło w TypeScripcie, nie jest przepisywane ręcznie. `lib/api/schema.g.dart` powstaje z `openapi.json`, a `assets/i18n/pl.json`, `assets/content/content.json`, `assets/exercises` i `test/fixtures/domain.json` z `apps/web/scripts/export-mobile.ts`. Po zmianie kontraktu, `pl.json` albo treści w `packages/shared`: `pnpm mobile:sync`. `pnpm check` wykrywa nieaktualną kopię.
- Teksty tylko mobilne i zamienniki (np. zamiast „Odśwież stronę”) są w `assets/i18n/pl.mobile.json`. Kopii `pl.json` nie poprawiaj, tylko źródło w `apps/web`. Te same zasady języka co wyżej.
- Sklepy i promocje są na razie tylko w webie: `domain/offers.ts`, `domain/opening-hours.ts`, `domain/claims.ts` i `domain/shopping-cost.ts` nie mają wersji w Darcie. Zanim powstaną ekrany mobilne, dopisz je razem z przypadkami w eksporcie.
- Reguły z `packages/shared/src/domain` mają drugą wersję w `lib/domain`. Zmiana reguły to zmiana po obu stronach i nowe przypadki w eksporcie: test porównuje wyniki Dartu z wynikami TypeScriptu.
- Zapisy idą przez kolejkę (`PersonalStore.queue`, port `outbox-core.ts`) z tymi samymi kluczami zmian co w `apps/web/app/stores`. Dane trzymane na telefonie to decyzja (`keep`), jak w service workerze. Dziennik i rozmowy z asystentem tam nie trafiają.
- Powiadomienie „Teraz”: co i kiedy pokazać, liczy wyłącznie Dart (`lib/domain/now.dart`) i oddaje Androidowi gotowy rozkład na tydzień. Kotlin (`NowNotice.kt`, `NowReceiver.kt`) tylko go rysuje i zmienia o czasie, bez własnych reguł i tekstów.
- Dart bez ekranu uruchamia wyłącznie `QuietDart.kt`, a gdy aplikacja jest otwarta, pyta ją. Działa tylko jeden naraz: otwarcie aplikacji kończy ten bez ekranu, bo ona i tak robi to samo przy starcie. Funkcje startowe są w `lib/main.dart`: `tickedOff` i `nightsWhileClosed`.
- „Zrobione” przy zamkniętej aplikacji uruchamia `tickedOff`, najwyżej na 9 sekund. Odhaczenie jest najpierw zapisane, a znika dopiero, gdy zmiana jest w kolejce (`takeTicks`). Nie zmieniaj tej kolejności. Istniejącemu kanałowi powiadomień Android nie pozwala zmienić ważności ani dźwięku.
- Aplikacja rozmawia wyłącznie z serwerem, który wpisała osoba: bez Firebase, analityki i obcych adresów. Scenariusz `mobile:e2e` to sprawdza.
- Aparat czyta kody przez ZXing w `ScannerView.kt`, a w Darcie przez `BarcodeCamera` (`lib/app/camera.dart`). Nie zamieniaj go na ML Kit ani wtyczkę, która z niego korzysta: to usługi Google. Aparat na emulatorze pokazuje wirtualny pokój, więc testy używają `FakeCamera` albo wpisanych cyfr.
- Opaskę WHOOP 5.0 telefon czyta sam przez Bluetooth. `StrapLink.kt` to tylko radio: znajduje, łączy, paruje i przenosi bajty. Język opaski (`lib/domain/strap_frames.dart`), rozmowa (`lib/features/nights/strap_talk.dart`) i liczenie nocy (`lib/domain/strap_sleep.dart`) są w Darcie.
- Opaska zapomina to, co jej potwierdzimy. Potwierdzenie idzie dopiero, gdy sekundy są na dysku (`LocalDb.keepSeconds`), a rekordu w nieznanym układzie nie potwierdzamy wcale. Nie zmieniaj tej kolejności.
- Poleceń dla opaski jest siedem (`StrapOrder`) i pilnuje ich test. Siódme, tętno na żywo (3), doszło za zgodą właściciela projektu. Inne potrafią skasować jej pamięć albo zmienić oprogramowanie: nie dodawaj ich.
- Tętno na żywo opaska 5.0 mówi po poleceniu 3 własnymi ramkami rodzaju 40, na tej samej charakterystyce co historia (`LivePulse` w `strap_frames.dart`). Trafiają do `pulses` i nigdy nie liczą się jako część historii. Standardowa usługa Bluetooth (`180D`/`2A37`) jest tylko drugim źródłem: na prawdziwej 5.0 (oprogramowanie 50.40.1.0) milczała, a jej brak niczego nie przerywa. Polecenia 14, które włącza ją na stałe w pamięci opaski, nie dodawaj. Na własnym połączeniu aplikacja najpierw wita się z opaską (145), a gdy tętno dołącza do wizyty, nie wita się drugi raz. Ramek 40 na prawdziwej opasce nikt u nas jeszcze nie widział: co opaska odpowiada, pokazuje `pnpm mobile:strap-check`. Polecenie wysyła `strap_pulse.dart`, tylko przy otwartym ekranie treningu, i nic z tego nie zapisuje: wykres treningu powstaje z pamięci opaski. Opaska ma jedno połączenie, więc wizyta i tętno na żywo dzielą je między sobą.
- Dzień z sekund opaski liczy `lib/domain/strap_day.dart`. Licznik kroków i rodzaj ruchu w rekordzie 18 to wniosek autorów cudzych projektów: dopóki nikt nie porównał go z policzonymi krokami, w tekstach jest szacunkiem. Sekunda w `strap_seconds` ma rozmiar zapisany w wierszu, bo starsze są krótsze.
- Protokół znamy z cudzych projektów (lista w `strap_frames.dart`). Ich licencje nie pozwalają na kopiowanie: bierzemy z nich fakty, nigdy kod ani teksty.
- Z opaski zostają w bazie osoby sekundy z około dwóch dni (`strap_seconds`) i noce z 30 (`strap-nights`), bo drugi raz jej nie odda. Na serwer idą noce, a z dni kroki i tętno (`strap-day-…`), wszystko pod `baseline.strap.<numer seryjny>`. Progi snu są z prac van Heesa (DOI w kodzie): zmiana progu wymaga źródła.
- Gdy w śnie albo tuż obok brakuje zapisu, nie zgadujemy, kiedy się zaczął lub skończył. `strapNight` oddaje wtedy zamiast nocy brakujące godziny (`strap-missing`), a telefon mówi o nich na „Dziś” i „Sen”. Powód bierze z notatek opaski (`StrapNote`). Znamy je tylko z cudzych projektów i nikt nie sprawdził ich na prawdziwej opasce, więc służą do tekstu, a nie do liczenia nocy.
- Fazy snu nocy z opaski liczy na telefonie mała sieć (`lib/domain/sleep_stages.dart`), wytrenowana skryptami z `research/sleep-stages`. To, co dostaje, liczą dwa pliki: `strapform.py` i `sleep_stages.dart`. Zmiana po jednej stronie to zmiana po obu i nowy trening. Wagi (`assets/sleep/stages.bin`) i przypadki do testu (`test/fixtures/stages.json`) zapisuje razem `export.py`: nie zmieniaj ich ręcznie.
- Przebieg nocy telefon składa w `timelineOf` (`lib/domain/nights.dart`). Z opaski to najbardziej prawdopodobna faza każdej półminuty według sieci, a gdy sieć faz nie mówi, sen albo czuwanie z bezruchu ręki. Z Health Connect to faza, która zajęła większość półminuty. Tam, gdzie opaska nic nie zapisała, przebieg mówi „brak zapisu”, a nie czuwanie. Minuty faz zostają sumami prawdopodobieństw, więc nie zgadzają się z przebiegiem co do minuty, i ekran to mówi. Noc z Health Connect bez faz nie ma przebiegu.
- Przebieg i tętno nocy na ekranie telefon bierze z `GET /api/v1/nights/{date}` (`NightsStore.loadDetail`), tylko do pamięci. Pyta wyłącznie o noc, którą podał serwer: jego „nie ma nocy” przy nocy, której jeszcze nie dostał, wygląda tak samo jak odpowiedź starszego serwera, a po niej telefon przestaje pytać do następnego wczytania nocy. Reguły wykresów nocy (`lib/domain/night_charts.dart`) to bliźniak `apps/web/app/utils/night-charts.ts`, z przypadkami w eksporcie.
- Obciążenie telefon tylko czyta (`SignalsStore.loadLoad`, `GET /api/v1/load`). Ze starszym serwerem (404) nie ma karty ani obciążenia treningu, a reszta ekranu się nie zmienia.
- Zbiory DOD-H, AAUWSS i sleep-accel służą tylko do sprawdzenia, na ile sieć się myli. Nie ucz na nich i nie wybieraj według nich ustawień. Po nowym treningu popraw liczby w `research/sleep-stages/README.md`, w README i w `nights.evidence.own`. Nagrań z laboratoriów nie commituj.
- Noce z innych opasek czyta `HealthReader.kt` przez Health Connect wbudowany w Androida (od wersji 14), bez biblioteki i bez usług Google, i oddaje je Dartowi bez zmian. Tak samo kroki i tętno. Co jest nocą i z którego dnia, rozstrzyga wyłącznie `lib/domain/nights.dart`, a podział na godziny i odcinki robi `lib/domain/signals.dart`. Sen, kroki i tętno mają osobne przełączniki i zgody, domyślnie wyłączone, a tych danych nie trzymamy w bazie telefonu. Kroki policzone przez sam telefon idą pod `baseline.phone.<losowe id>`.
- Noce nie idą przez kolejkę, tylko prosto na serwer (`lib/features/nights/night_sync.dart`), wszystkie z ostatnich 30 dni za każdym razem. Co się zmieniło, wie serwer. `NightsJob.kt` prosi o to mniej więcej co godzinę, gdy jest sparowana opaska albo włączony odczyt w tle. Drugie, jednorazowe zadanie pozwala dokończyć wizytę u opaski, gdy osoba wyjdzie z aplikacji: inaczej Android zamraża ją po kilku sekundach. Wylogowanie i koniec sesji odwołują zadanie co godzinę.
- Kroki i tętno wysyła tak samo `signal_sync.dart`, przy tej samej okazji. Dni opaski idą, dopóki serwer ich nie potwierdzi. Z Health Connect kroki idą z 30 dni, a tętno po pierwszym razie z ostatnich 3. Trening musi być na serwerze przed swoim tętnem.
- `WhyHealth.kt` mówi Androidowi, po co te dane: działa bez Fluttera, a słowa bierze z `pl.mobile.json`.
- Nie zmieniaj `applicationId` (`io.github.nei7.baseline`): dla telefonu inny identyfikator to inna aplikacja, bez danych tej. Klucza podpisu nie ma w repozytorium (`android/key.properties`, opis w README).
- Ekran, który dotyka bazy w teście widgetu, startuje w `tester.runAsync`. Wspólne pomocniki są w `test/support/app.dart`. Opaskę udaje `FakeStrap` (`test/support/fake_strap.dart`), która mówi jej językiem bajt po bajcie. `StrapLink.kt` nie ma testu automatycznego: po zmianie sprawdź go na telefonie z opaską.

## Wykresy i kolory

- Kolory czterech obszarów (`--area-*` w `apps/web/app/assets/css/main.css`) to zwalidowana paleta dla jasnego i ciemnego tła. Kolor wypełnia tylko znaki (paski, kropki); nazwy i liczby zostają w kolorach tekstu.
- Zmiana palety wymaga ponownej walidacji pod kątem daltonizmu, nie oceny „na oko".
- Fazy snu (`--stage-*`) i strefy wysiłku (`--zone-*`, na telefonie `AppColors.stages` i `AppColors.zones`) to skale uporządkowane: jeden odcień obszaru, a jasność zmienia się w jedną stronę, osobno dla jasnego i ciemnego tła. Drugim znakiem jest miejsce: wiersz albo kolejność w pasku. Nowy stopień wymaga tej samej walidacji co paleta.
