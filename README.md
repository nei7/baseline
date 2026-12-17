# Baseline

Jedna aplikacja do codziennych nawyków, treningu siłowego, żywienia, dziennika i planu dnia, z asystentem AI. Działa w przeglądarce i instaluje się na telefonie jako PWA. Backend jest osobnym API w TypeScripcie z kontraktem OpenAPI, żeby w przyszłości mogła z niego korzystać także aplikacja mobilna.

Baseline wspiera codzienne nawyki, ale nie zastępuje lekarza ani terapeuty. Strona „Pomoc w kryzysie" jest dostępna bez logowania i bez połączenia.

## Stan

Gotowe:

- **Fundament (etap 0):** logowanie na zaproszenie, profil i onboarding, księga aktywności z poziomami, powłoka aplikacji na telefon i komputer, instalacja jako PWA.
- **Dziś, nawyki, check-in (etap 1):** nawyki z harmonogramem, intencją i wersją minimum, biblioteka nawyków ze źródłami i oceną siły dowodów, spójność i wybaczająca seria, check-in nastroju, tryb gorszego dnia, praca bez połączenia z kolejką zmian na urządzeniu, kopie zapasowe bazy.

- **Trening (etap 2):** katalog 887 ćwiczeń (152 z polską nazwą) i własne ćwiczenia, plany z gotowych układów albo własne, logowanie serii z podpowiedzią ciężaru i licznikiem przerwy, działające bez zasięgu, rekordy, historia, wykres szacowanego 1RM, twarde serie na partię w tygodniu, waga z trendem i obwody.

- **Dziennik i samopoczucie (etap 3):** dziennik z siedmioma rodzajami wpisów (także bez połączenia), kwestionariusze PHQ-9 i GAD-7 w oficjalnym polskim brzmieniu z wynikiem w czasie, plan bezpieczeństwa dostępny offline i na stronie pomocy, wykres nastroju z check-inów. Nawyki mogą zaliczać się same: treningiem, snem albo wpisem w dzienniku.

- **Jedzenie (etap 4, rdzeń):** katalog 6443 produktów ogólnych z makro- i mikroskładnikami (478 z polską nazwą; wyszukiwanie po polsku i po angielsku, także bez polskich liter i w innej odmianie słowa), własne produkty z etykiety, dziennik posiłków na wagę albo szybkim wpisem samych liczb, także bez połączenia (z ostatnio jedzonych), cele dzienne z kalkulatora, który mówi, na czym się opiera, i nie schodzi poniżej potrzeb spoczynkowych.

- **Plan (etap 5):** zadania i wydarzenia z dniem, godziną, ważnością i potrzebną energią, skrzynka na zadania bez dnia, powtarzanie (kolejna runda powstaje po odhaczeniu, spóźnione nie mnożą się w kolejce), kalendarz miesiąca pokazujący plan razem z treningami i terminami kwestionariuszy, oceny aktywności przed i po, a w gorszy dzień ekran „Dziś” zostawia tylko lekkie zadania. Działa bez połączenia.

- **Asystent AI (etap 6):** rozmowa, w której model sam zagląda do danych (tylko tych, na które jest zgoda, osobno dla każdej części), proponuje zadania, wydarzenia, nawyki i wpisy posiłków jako karty do zatwierdzenia, oraz podsumowania dnia i tygodnia z liczbami policzonymi przez aplikację. Numery pomocy pojawiają się od razu po słowach o śmierci lub samookaleczeniu, bez czekania na model. Miesięczny limit kosztu na osobę.

  Sprawdzone na atrapie API mówiącej jego formatem, przez prawdziwe SDK. Rozmowy z prawdziwym modelem jeszcze nie było: wymaga klucza.

- **Postępy (etap 7):** poziom i cztery obszary, wyzwania tygodnia dobrane do średniej z ostatnich tygodni, cele wagi i ciężaru z prognozą przy obecnym tempie (bez celów poniżej granicy niedowagi WHO), mapa roku, osiągnięcia za pojawianie się, także za powrót po przerwie. Przypomnienia push o planie, treningu i check-inie, tylko gdy jest o czym, bez danych w treści. Prawdziwego dostarczenia powiadomienia jeszcze nie sprawdzono: wymaga kluczy i HTTPS.

- **Utwardzenie (etap 8):** hamulec na zgadywanie haseł (na konto i na adres), polityka bezpieczeństwa stron, która nie dopuszcza obcych skryptów, zmiana hasła, pobranie wszystkich swoich danych w jednym pliku i usunięcie konta razem z każdym wierszem.

- **Jedzenie i trening, część zaawansowana:** witaminy i minerały jako średnia z 7 lub 28 dni wobec wartości EFSA, z informacją, ilu danych brakuje; przepisy, które stają się zwykłym produktem; posiłek „jak dzień wcześniej”; zapotrzebowanie policzone z własnego dziennika i wagi. W treningu: dokładanie ciężaru, gdy zapas powtórzeń był wyraźnie większy niż w planie, oraz rozpoznawanie ćwiczenia, które stoi w miejscu, z propozycją lżejszej sesji i uczciwym opisem, jak mało o niej wiadomo.

- **Przepisy i zakupy:** przepis ze składnikami (gramy i miary: łyżki, sztuki, puszki) i krokami dodawanymi po kolei, każdy z własnym minutnikiem. Ekran gotowania prowadzi krok po kroku, przelicza porcje i nie gasi ekranu, a minutniki widać w całej aplikacji. Do tego 47 gotowych przepisów, które można zmienić po swojemu, i lista zakupów ułożona działami sklepu, działająca bez zasięgu: składniki z kilku przepisów sumują się na niej same.

Na później:

- **Jedzenie:** kody kreskowe z Open Food Facts (wymagają adresu kontaktowego w `.env`) i skaner aparatem, zapisane zestawy posiłków, ocena jakości diety.
- **Postępy:** zdjęcia sylwetki.
- **Plan:** podzadania, widok tygodnia z przeciąganiem bloków, nawyki w kalendarzu.
- **Asystent:** podsumowania tworzone o stałej porze, wpis posiłku ze zdjęcia.

## Budowa

| Katalog | Co to jest |
|---|---|
| `apps/api` | API: Hono + zod-openapi, PostgreSQL przez Drizzle, Better Auth. Uruchamiane przez `tsx`, bez kroku budowania. |
| `apps/web` | Nuxt 4 renderowany w przeglądarce (`ssr: false`), Nuxt UI, i18n, PWA. |
| `packages/shared` | Schematy Zod, logika domenowa i treści statyczne wspólne dla API i klientów. |
| `packages/api-client` | Typy wygenerowane z `apps/api/openapi/openapi.json` i klient `openapi-fetch`. |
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
| `pnpm --filter @baseline/api catalog:exercises <plik>` | przebudowuje katalog ćwiczeń z pobranej bazy free-exercise-db |

Testy API uruchamiają własny, tymczasowy klaster PostgreSQL i kasują go po zakończeniu.

## Asystent

Bez klucza asystent jest ukryty, a reszta działa jak zwykle. Żeby go włączyć:

1. Utwórz klucz na <https://platform.claude.com> i wpisz go do `.env` jako `ANTHROPIC_API_KEY` (wzór w `.env.example`).
2. Uruchom API ponownie. W górnym pasku pojawi się ikona asystenta, a pierwsze wejście pyta o zgodę.

Modele (`AI_MODEL_CHAT`, `AI_MODEL_SUMMARY`) i limit kosztu na osobę w miesiącu (`AI_MONTHLY_BUDGET_USD`, domyślnie 10) też ustawia się w `.env`. Cennik, z którego liczony jest koszt, jest w `apps/api/src/assistant/prices.ts`; po zmianie cen u dostawcy trzeba go poprawić.

## Zapomniane hasło

Aplikacja nie wysyła maili, więc nowe hasło ustawia osoba, która prowadzi serwer: `pnpm user:password` (w kontenerze `app`: `node_modules/.bin/tsx scripts/set-password.ts`). Wszystkie urządzenia zostaną wylogowane.

## Powiadomienia

Bez kluczy przypomnienia są wyłączone. `pnpm push:keys` drukuje parę kluczy do wklejenia w `.env` (`PUSH_PUBLIC_KEY`, `PUSH_PRIVATE_KEY`). Zmiana kluczy oznacza, że każde urządzenie musi zgodzić się ponownie. Powiadomienia wymagają HTTPS (poza localhost), a na iPhonie aplikacji dodanej do ekranu głównego.

## Wdrożenie

`compose.yaml` jest przygotowany jako zasób „Docker Compose" w Coolify: usługa `app` (API i aplikacja na porcie 8787), `postgres` oraz `backup`. Wymagane zmienne: `PUBLIC_URL`, `BETTER_AUTH_SECRET`, `POSTGRES_PASSWORD`. Hasło bazy zrób poleceniem `openssl rand -hex 24`: staje się częścią adresu, a znaki `/` i `+` by go zepsuły. Serwer sam stosuje migracje przy starcie. Pierwsze konto tworzy się w kontenerze `app`:

```sh
node_modules/.bin/tsx scripts/create-user.ts
```

Obrazy zbudowano i sprawdzono lokalnie 2026-12-17: scenariusze end-to-end (bez asystenta i powiadomień, które wymagają kluczy), ponowne uruchomienie z zachowaniem danych oraz kopia i odtworzenie według instrukcji niżej. Samego wdrożenia w Coolify jeszcze nie było. Na co dzień tę samą topologię, czyli API serwujące zbudowaną aplikację, sprawdza `pnpm e2e`.

## Kopie zapasowe

Usługa `backup` raz na dobę zapisuje całą bazę do jednego pliku na wolumenie `backups`. Każdy plik jest od razu odczytywany w całości, bo kopia, której nie da się odczytać, nie jest kopią. Pliki starsze niż 30 dni są usuwane, ale siedem najnowszych zostaje zawsze. Gdy przez dwie doby nie powstanie żadna kopia, kontener przechodzi w stan `unhealthy`.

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
| Kwestionariusze PHQ-9 i GAD-7 | [phqscreeners.com](https://www.phqscreeners.com/), wersje „Polish for Poland” | domena publiczna, zgoda na powielanie nie jest wymagana | Brzmienie pytań przepisane bez zmian do `packages/shared/src/content/questionnaires.ts`; progi nasilenia z instrukcji autorów. Sprawdzone 2026-12-16. |
| Produkty spożywcze | [USDA FoodData Central](https://fdc.nal.usda.gov/): Foundation Foods (2026-10-29) i SR Legacy (2018-04) | domena publiczna, CC0 1.0 | Wartości w 100 g w `apps/api/data/food-catalog.json`, zbudowane skryptem `catalog:foods` z plików pobranych ze strony USDA. Bez dań restauracyjnych, żywności dla niemowląt i pozycji z nazwami marek. Polskie nazwy są własne (`food-names-pl.json`). Aplikacja podaje źródło na ekranie jedzenia. |
| Gotowe przepisy | własne teksty, pisane do tej aplikacji | jak reszta kodu | 47 dań w `apps/api/data/recipe-catalog.json`. Wartości liczy serwer ze składników z katalogu USDA; waga gotowego dania jest szacunkiem i aplikacja to mówi. |
| Wartości referencyjne witamin i minerałów | [EFSA, Dietary Reference Values, raport zbiorczy z 2017 r.](https://doi.org/10.2903/sp.efsa.2017.e15121) | powielanie dozwolone z podaniem źródła | Wartości dla dorosłych w `packages/shared/src/domain/nutrients.ts`. Ekran witamin podaje źródło i nie nazywa niższej średniej niedoborem. |
| Ćwiczenia | [free-exercise-db](https://github.com/yuhonas/free-exercise-db) 1.1.0 | Unlicense | Nazwy, sprzęt i partie mięśni w `apps/api/data/exercise-catalog.json`. Bez zdjęć (niepewne pochodzenie) i bez angielskich instrukcji. Polskie nazwy są własne (`exercise-names-pl.json`). |

## Konwencje

Zasady pracy nad kodem (kontrakt, dane, teksty, commity) są w [CLAUDE.md](CLAUDE.md).
