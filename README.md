# Baseline

Jedna aplikacja do codziennych nawyków, treningu siłowego, żywienia, dziennika i planu dnia, z asystentem AI. Działa w przeglądarce i instaluje się na telefonie jako PWA. Backend jest osobnym API w TypeScripcie z kontraktem OpenAPI, żeby w przyszłości mogła z niego korzystać także aplikacja mobilna.

Baseline wspiera codzienne nawyki, ale nie zastępuje lekarza ani terapeuty. Strona „Pomoc w kryzysie" jest dostępna bez logowania i bez połączenia.

## Stan

Gotowy jest fundament (etap 0): logowanie na zaproszenie, profil i onboarding, księga aktywności z poziomami, powłoka aplikacji na telefon i komputer, instalacja jako PWA. Kolejne etapy: nawyki i check-in, trening, dziennik i samopoczucie, żywienie, kalendarz i zadania, asystent AI, postępy.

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

## Polecenia

| Polecenie | Co robi |
|---|---|
| `pnpm dev` | API i aplikacja web jednocześnie |
| `pnpm check` | typy, lint, testy i zgodność kontraktu we wszystkich pakietach |
| `pnpm e2e` | buduje aplikację i przechodzi ją w przeglądarce |
| `pnpm contract` | eksportuje `openapi.json` i odświeża typy klienta |
| `pnpm db:up` / `db:down` / `db:reset` / `db:psql` | lokalna baza |
| `pnpm db:generate` | nowa migracja SQL ze zmian w schemacie |
| `pnpm user:create` | konto bez zaproszenia (dla pierwszej osoby) |

Testy API uruchamiają własny, tymczasowy klaster PostgreSQL i kasują go po zakończeniu.

## Wdrożenie

`compose.yaml` jest przygotowany jako zasób „Docker Compose" w Coolify: usługa `app` (API i aplikacja na porcie 8787) oraz `postgres`. Wymagane zmienne: `PUBLIC_URL`, `BETTER_AUTH_SECRET`, `POSTGRES_PASSWORD`. Serwer sam stosuje migracje przy starcie. Pierwsze konto tworzy się w kontenerze `app`:

```sh
node_modules/.bin/tsx scripts/create-user.ts
```

Obraz nie był jeszcze budowany na tej maszynie (brak Dockera); ta sama topologia, czyli API serwujące zbudowaną aplikację, jest sprawdzana przez testy end-to-end.

## Konwencje

Zasady pracy nad kodem (kontrakt, dane, teksty, commity) są w [CLAUDE.md](CLAUDE.md).
