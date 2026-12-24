/**
 * Where a day went: the time on the phone, sent the way the phone sends it (apps/mobile), with a
 * night, workouts and things of the plan that have an hour, looked at in the browser on one clock,
 * next to what is usual for the person and over many days. Then coding, read from WakaTime after
 * the person pasted a token in the settings, on the same clock with the focus the phone left of
 * it, and both forgotten again. Uses an account of its own, invited by the one first-day.spec.ts
 * set up: nothing here changes the days other specs count.
 */
import { type Page, confirmed, expect, personDay, test } from './fixtures'

const OWNER = { email: 'ala@example.test', password: 'correct horse battery staple' }
const PERSON = { name: 'Tymek', email: 'czas@example.test', password: 'a password for the clock' }
const PHONE = { id: 'baseline.phone.c2a5e7', name: 'Telefon' }
const WATCH = { id: 'com.example.watch', name: 'Zegarek' }

async function fillLogin(page: Page, person: { email: string, password: string }) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(person.email)
  await page.getByLabel('Hasło').fill(person.password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/$/)
}

const before = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)

/** The moment a clock in Warsaw, where the person lives, shows an hour of a day. */
function moment(date: string, clock: string): string {
  const wall = Date.parse(`${date}T${clock}:00Z`)
  const shown = Date.parse(`${new Date(wall).toLocaleString('sv-SE', { timeZone: 'Europe/Warsaw' }).replace(' ', 'T')}Z`)
  return new Date(wall - (shown - wall)).toISOString()
}

async function put(page: Page, path: string, data: object) {
  const response = await page.request.put(path, { data })
  expect(response.ok(), await response.text()).toBe(true)
}

/** A stretch written with hours and minutes: at(9, 30, 45) begins at 9:30 and lasts 45 minutes. */
const at = (hour: number, minute: number, minutes: number) => ({ at: hour * 3600 + minute * 60, seconds: minutes * 60 })
/** Nothing in any hour but those given. */
const hours = (values: Record<number, number> = {}) => Array.from({ length: 24 }, (_, hour) => values[hour] ?? 0)

const FIREFOX = 'org.mozilla.firefox'
const SIGNAL = 'org.thoughtcrime.securesms'

/**
 * What the phone recorded of a day, by how many days ago it was. Today is read until 16:00,
 * whatever the hour is now: the server does not ask. Yesterday is the day the tests look at: eight
 * times in the hand, 1 h 39 min in all, once in the night and again five minutes after waking.
 * Every other day is whole and a little different from the next, so that there is a usual range.
 *
 * On both of those days the phone is in the hand for five minutes from 14:20. That is in the
 * middle of the hour of coding the stand-in for WakaTime has for the day before its today, which
 * is the person's yesterday, or their today when it is past midnight and not three yet.
 */
function phoneOn(date: string, ago: number) {
  if (ago === 0) {
    return { date, until: 16 * 3600, unlocks: hours({ 7: 2, 9: 1, 12: 3, 14: 1 }), sessions: [at(7, 20, 8), at(9, 0, 6), at(12, 30, 25), at(14, 20, 5)], apps: [{ id: FIREFOX, name: 'Firefox', seconds: hours({ 7: 400, 12: 1300 }) }] }
  }
  if (ago === 1) {
    return {
      date,
      until: 86_400,
      unlocks: hours({ 3: 1, 7: 3, 8: 2, 12: 4, 14: 1, 16: 2, 20: 3, 22: 2 }),
      sessions: [at(3, 0, 2), at(7, 10, 12), at(8, 0, 10), at(12, 15, 20), at(14, 20, 5), at(16, 40, 5), at(20, 30, 30), at(22, 20, 15)],
      apps: [
        { id: FIREFOX, name: 'Firefox', seconds: hours({ 7: 600, 12: 900, 20: 1500 }) },
        { id: SIGNAL, name: 'Signal', seconds: hours({ 8: 500, 12: 200, 22: 800 }) },
        { id: 'com.example.maps', name: 'Mapy', seconds: hours({ 16: 240 }) }
      ]
    }
  }
  const [morning, evening] = [10 + (ago % 5) * 3, 30 + (ago % 4) * 10]
  return {
    date,
    until: 86_400,
    unlocks: hours({ 7: 2, 12: 3 + (ago % 3), 20: 4, 22: ago === 2 ? 1 : 0 }),
    // Two days ago the phone was put down a quarter of an hour before the night the tests look at began.
    sessions: [at(7, 30, morning), at(12, 15, 20), at(20, 30, evening), ...(ago === 2 ? [at(22, 30, 25)] : [])],
    apps: [{ id: FIREFOX, name: 'Firefox', seconds: hours({ 7: morning * 50, 20: evening * 40 }) }, { id: SIGNAL, name: 'Signal', seconds: hours({ 12: 900 }) }]
  }
}

/** The days with a workout, by how many days ago they were. Five of them, and fifteen whole days of the phone without one. */
const TRAINED = [1, 4, 8, 11, 15]

test.describe.configure({ mode: 'serial' })

/** The day that was today when the days were sent. The tests after the first go by it, also when a night has passed since. */
let today = ''

test('a day is on one clock, with its numbers next to what is usual for the person', async ({ page, browser }) => {
  // The first person invites; everything else happens as the invited one, in the page this suite watches.
  const context = await browser.newContext()
  const owner = await context.newPage()
  await fillLogin(owner, OWNER)
  const invite = (await (await owner.request.post('/api/v1/invites', { data: { id: crypto.randomUUID() } })).json()) as { url: string }
  await context.close()

  await page.goto(new URL(invite.url).pathname + new URL(invite.url).search)
  await page.getByLabel('Imię').fill(PERSON.name)
  await page.getByLabel('E-mail').fill(PERSON.email)
  await page.getByLabel('Hasło').fill(PERSON.password)
  await page.getByRole('button', { name: 'Załóż konto' }).click()
  const asked = page.waitForRequest(request => request.url().includes('/api/v1/today?'))
  await page.getByRole('button', { name: 'Zaczynamy' }).click()
  await expect(page).toHaveURL(/\/$/)
  today = new URL((await asked).url()).searchParams.get('date')!
  const yesterday = before(today, 1)

  // Nobody has to send any of this: without it the first screen has no card, and the page says where each part would come from.
  await expect(page.getByRole('heading', { name: 'Nawyki na dziś' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Zobacz czas' })).toBeHidden()
  await page.getByRole('link', { name: 'Głowa', exact: true }).click()
  await page.getByRole('link', { name: 'Zobacz czas' }).click()
  await expect(page).toHaveURL(/\/mind\/time$/)
  await expect(page.getByRole('heading', { name: 'Czas', level: 1 })).toBeVisible()
  const clock = page.getByRole('region', { name: 'Dzień na zegarze' })
  const phone = page.getByRole('region', { name: 'Telefon', exact: true })
  const coding = page.getByRole('region', { name: 'Kodowanie', exact: true })
  await expect(clock.getByText('Tego dnia nie ma nic do pokazania na zegarze.')).toBeVisible()
  await expect(phone.getByText('Czas przed ekranem wysyła Baseline na Androidzie. Włącz to w telefonie, w Ustawieniach.')).toBeVisible()
  await expect(coding.getByText('Czas kodowania czytamy z WakaTime. Połączysz je w Ustawieniach.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'W dłuższym czasie' })).toBeHidden()

  // Three weeks of the phone, two nights, five workouts, and two things in the plan of yesterday.
  await put(page, '/api/v1/screen', { tracker: PHONE, days: Array.from({ length: 21 }, (_, ago) => phoneOn(before(today, ago), ago)) })
  await put(page, '/api/v1/nights', {
    tracker: WATCH,
    nights: [
      { date: yesterday, startedAt: moment(before(today, 2), '23:10'), endedAt: moment(yesterday, '07:05'), asleepMin: 444 },
      { date: today, startedAt: moment(yesterday, '23:40'), endedAt: moment(today, '06:50'), asleepMin: 408 }
    ]
  })
  const { items } = (await (await page.request.get('/api/v1/exercises')).json()) as { items: { id: string, namePl: string | null }[] }
  for (const ago of TRAINED) {
    const date = before(today, ago)
    await put(page, `/api/v1/workouts/${crypto.randomUUID()}`, {
      rev: 1, date, name: 'Góra A', startedAt: moment(date, '17:30'), finishedAt: moment(date, '18:35'), programId: null, programDayId: null, bodyweightKg: null, note: null,
      exercises: [{
        id: crypto.randomUUID(), exerciseId: items.find(({ namePl }) => namePl)!.id, supersetGroup: null, note: null, prescription: null,
        sets: [{ id: crypto.randomUUID(), type: 'working', weightKg: 60, reps: 8, rir: null, durationSec: null, completedAt: moment(date, '17:40') }]
      }]
    })
  }
  const planned = { kind: 'task', notes: '', date: yesterday, durationMin: null, priority: 'normal', energy: null, repeat: null, doneDate: null, activity: null }
  await put(page, `/api/v1/planner/items/${crypto.randomUUID()}`, { ...planned, kind: 'event', title: 'Spotkanie zespołu', time: '10:00', durationMin: 30 })
  await put(page, `/api/v1/planner/items/${crypto.randomUUID()}`, { ...planned, title: 'Odebrać paczkę', time: '16:15', doneDate: yesterday })

  // The first screen says how much there is so far, and up to when the phone was read.
  await page.getByRole('link', { name: 'Dziś', exact: true }).click()
  await expect(page.getByText('Telefon: 44 min · stan na 16:00')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/today-time.png', fullPage: true })
  await page.getByRole('link', { name: 'Zobacz czas' }).click()

  // Today: read until four, so nothing is known of the evening, and the chart says which part that is.
  await expect(phone.getByText('44 min', { exact: true })).toBeVisible()
  await expect(phone.getByText(/Do tej pory, stan na 16:00\./)).toBeVisible()
  await expect(phone.getByText('Od zaśnięcia do pobudki bez odblokowania')).toBeVisible()
  await expect(clock.getByRole('img')).toHaveAttribute('aria-label', /Sen, 6 h 48 min\. Telefon, 44 min$/)
  await expect(clock.getByText('Bez odczytu')).toBeVisible()

  // Yesterday: the night that ended in it and the beginning of the next, the plan, the workout and the phone on the same hours.
  await page.getByRole('button', { name: 'Poprzedni dzień' }).click()
  const chart = clock.getByRole('img')
  await expect(chart).toHaveAttribute('aria-label', /Sen, 7 h 24 min\. Trening, 1 h 5 min\. Plan\. Telefon, 1 h 39 min$/)
  await expect(clock.getByText('Bez odczytu')).toBeHidden()
  await expect(clock.getByText('Noc należy do dnia, w którym się kończy. Wieczorem widać początek następnej.')).toBeVisible()

  // The numbers of the day, each next to what the three weeks before it say is usual.
  await expect(phone.getByText('1 h 39 min', { exact: true })).toBeVisible()
  await expect(phone.getByText('18', { exact: true })).toBeVisible()
  // A range is written so that a line breaks only at its dash: the spaces inside each end are not plain ones.
  await expect(phone.getByText(/^Zwykle\s1\sh\s\d+\smin\s–\s1\sh\s\d+\smin$/)).toBeVisible()
  await expect(phone.getByText(/^Zwykle\s\d+–\d+$/)).toBeVisible()
  await expect(phone.getByText(/Liczymy czas, w którym telefon był odblokowany, razem z ekranem głównym\./)).toBeVisible()
  await expect(phone.getByRole('listitem').filter({ hasText: 'Firefox' })).toContainText('50 min')
  await expect(phone.getByRole('listitem').filter({ hasText: 'Signal' })).toContainText('25 min')
  await expect(phone.getByRole('listitem').filter({ hasText: 'Mapy' })).toContainText('4 min')

  // The phone around the night: facts from the evening to the morning, and no word about how it should be.
  for (const line of ['W ciągu 1 h przed zaśnięciem: 25 min', 'Odłożony 15 min przed zaśnięciem', 'Od zaśnięcia do pobudki: 2 min, 1 odblokowanie', 'Pierwsze odblokowanie 5 min po pobudce', 'W ciągu 30 min po pobudce: 12 min']) {
    await expect(phone.getByText(line, { exact: true })).toBeVisible()
  }

  // Pointing at a quarter to six shows what the day had then.
  const box = (await chart.boundingBox())!
  await chart.click({ position: { x: box.width * (17.75 / 24), y: 65 } })
  await expect(clock.getByText('Góra A, 17:30–18:35')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/time.png', fullPage: true })

  // The same day in words, for somebody who cannot see the chart.
  await clock.getByRole('button', { name: 'Pokaż jako tabelę' }).click()
  for (const row of ['00:00–07:05 Sen 7 h 5 min', '10:00–10:30 Plan: Spotkanie zespołu 30 min', '16:15 Plan: Odebrać paczkę, zrobione –', '17:30–18:35 Trening: Góra A 1 h 5 min', '23:40–24:00 Sen 20 min']) {
    await expect(clock.getByRole('row', { name: row, exact: true })).toBeVisible()
  }
  await expect(clock.getByRole('row', { name: '03:00–04:00 2 min 1', exact: true })).toBeVisible()
  await expect(clock.getByRole('row', { name: '12:00–13:00 20 min 4', exact: true })).toBeVisible()
})

test('many days are a line next to what is usual, and days with a workout stand next to days without', async ({ page }) => {
  await fillLogin(page, PERSON)
  await page.goto('/mind/time')
  await page.getByLabel('Przejdź do dnia').fill(before(today, 1))

  const trends = page.getByRole('region', { name: 'W dłuższym czasie' })
  await expect(trends.getByRole('heading', { name: 'Czas przed ekranem telefonu, w godzinach' })).toBeVisible()
  await expect(trends.getByRole('img', { name: /^Czas przed ekranem telefonu/ }).first()).toBeVisible()
  await expect(trends.getByText('Zwykle u Ciebie')).toBeVisible()
  await expect(trends.getByText(/Bez dzisiejszego dnia i bez dni, w których odczyt z telefonu nie sięga do końca\./)).toBeVisible()

  // The mean of each hour of the day and of each weekday, over the days that were read to their end.
  await expect(trends.getByRole('img', { name: 'Czas przed ekranem telefonu: Średnio o każdej godzinie, w minutach' })).toBeVisible()
  await expect(trends.getByRole('img', { name: 'Czas przed ekranem telefonu: Średnio w każdy dzień tygodnia, w godzinach' })).toBeVisible()
  await expect(trends.getByRole('listitem').filter({ hasText: 'Firefox' })).toBeVisible()

  // Five days with a workout and fifteen without. Today is neither: it is not over.
  const sides = trends.getByRole('row').filter({ hasText: 'Telefon' })
  await expect(sides).toContainText('z 5 dni')
  await expect(sides).toContainText('z 15 dni')
  await expect(trends.getByText('To średnie z dni z treningiem i z dni bez treningu. Pokazują tylko, co szło w parze. Nie mówią, że jedno wynika z drugiego.')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/time-trends.png', fullPage: true })

  // Twelve weeks at once: a point for each week.
  await trends.getByRole('tab', { name: '12 tygodni' }).click()
  await expect(trends.getByText(/Każdy punkt to średnia z jednego tygodnia\./)).toBeVisible()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: 'test-results/screens/time-dark.png', fullPage: true })
})

test('coding is read from WakaTime with a token that is never shown again, and stands on the same clock', async ({ page }) => {
  await fillLogin(page, PERSON)
  // WakaTime counts its days from midnight and the person's day begins at three. The day before its today, the one it has
  // an hour of coding for at any time of the night, is the person's yesterday, or their today when it is not three yet.
  const coded = before(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' }), 1)

  // The page says where coding would come from, and leads to the settings.
  await page.goto('/mind/time')
  const coding = page.getByRole('region', { name: 'Kodowanie', exact: true })
  await coding.getByRole('link', { name: 'Otwórz Ustawienia' }).click()
  const card = page.getByRole('region', { name: 'WakaTime' })
  await expect(card.getByText(/Token trzymamy na serwerze zaszyfrowany i nigdy więcej go nie pokazujemy\./)).toBeVisible()
  await card.getByRole('button', { name: 'Połącz' }).click()
  const dialog = page.getByRole('dialog')
  const field = dialog.getByLabel('Token WakaTime')
  const submit = dialog.getByRole('button', { name: 'Połącz' })
  await expect(field).toHaveAttribute('type', 'password')
  await expect(submit).toBeDisabled()

  // A token WakaTime does not take is not kept, and the dialog says that of the token.
  await field.fill('waka_tok_mistyped')
  await submit.click()
  await expect(dialog.getByText('Nie zapisaliśmy tego tokenu.')).toBeVisible()
  await expect(dialog.getByText('WakaTime go nie przyjmuje. Sprawdź, czy jest wklejony w całości.', { exact: true })).toBeVisible()

  // The one it takes: the card says that it is linked, when it was last read and which days there are.
  await field.fill('waka_tok_e2e')
  const linked = confirmed(page, 'PUT', '/api/v1/coding/link', 'waka_tok_e2e')
  await submit.click()
  await expect(page.getByText('Połączono z WakaTime', { exact: true })).toBeVisible()
  await linked
  await expect(card.getByText(/^Połączono\. Ostatni odczyt: dziś o \d\d:\d\d\.$/)).toBeVisible()
  await expect(card.getByText(/^Dni z kodowaniem: 2, od .+ do .+\.$/)).toBeVisible()

  // Nothing shows the token again: changing it begins with an empty field. One that is not taken leaves the link as it was.
  await card.getByRole('button', { name: 'Zmień token' }).click()
  await expect(field).toHaveValue('')
  await field.fill('waka_tok_mistyped')
  await submit.click()
  await expect(dialog.getByText('WakaTime go nie przyjmuje. Sprawdź, czy jest wklejony w całości. Wcześniejsze połączenie działa dalej.', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Anuluj' }).click()
  await expect(card.getByText(/^Połączono\. Ostatni odczyt: dziś o \d\d:\d\d\.$/)).toBeVisible()
  await expect(card.getByText(/Zapisany token przestał działać/)).toBeHidden()

  // The hours of the days before today come with the reading that begins right after the link.
  await expect.poll(async () => ((await (await page.request.get(`/api/v1/time/${coded}`)).json()) as { coding: { spans: unknown[] | null } | null }).coding?.spans?.length).toBe(1)

  // An hour of coding from two to three. The phone was in the hand for five minutes of it, so only the 35 minutes after that are focus.
  await page.getByRole('link', { name: 'Głowa', exact: true }).click()
  await page.getByRole('link', { name: 'Zobacz czas' }).click()
  await page.getByLabel('Przejdź do dnia').fill(coded)
  const clock = page.getByRole('region', { name: 'Dzień na zegarze' })
  await expect(clock.getByRole('img')).toHaveAttribute('aria-label', /Kodowanie: baseline, 1 h\. Skupienie, 35 min$/)
  await expect(coding.locator('dl')).toHaveText(/Kodowanie\s*1 h\s*Skupienie\s*35 min/)
  await expect(coding.getByText(/Skupienie to nasza własna definicja: kodowanie przez co najmniej 25 minut, w którym telefon nie był odblokowany na dłużej niż 30 sekund\./)).toBeVisible()
  await expect(coding.getByRole('listitem').filter({ hasText: 'baseline' })).toContainText('1 h')
  await expect(coding.getByRole('listitem').filter({ hasText: 'TypeScript' })).toContainText('1 h')
  await page.screenshot({ path: 'test-results/screens/time-coding.png', fullPage: true })
  await clock.getByRole('button', { name: 'Pokaż jako tabelę' }).click()
  await expect(clock.getByRole('row', { name: '14:00–15:00 Kodowanie: baseline 1 h', exact: true })).toBeVisible()
  await expect(clock.getByRole('row', { name: '14:25–15:00 Skupienie 35 min', exact: true })).toBeVisible()
  await expect(clock.getByRole('row', { name: '14:00–15:00 5 min 1', exact: true })).toBeVisible()

  // Over many days coding is one more thing to look at. One day of it is too little for a line.
  const trends = page.getByRole('region', { name: 'W dłuższym czasie' })
  await trends.getByRole('tab', { name: 'Kodowanie' }).click()
  await expect(trends.getByRole('heading', { name: 'Czas kodowania, w godzinach' })).toBeVisible()
  await expect(trends.getByText('Wykres pojawi się po dwóch pełnych dniach.')).toBeVisible()
  await expect(trends.getByRole('listitem').filter({ hasText: 'baseline' })).toBeVisible()

  // The first screen has it too: two hours so far on the day WakaTime calls today, and the whole hour on the day before it.
  await page.getByRole('link', { name: 'Dziś', exact: true }).click()
  await expect(page.getByText(coded === personDay() ? /^Kodowanie: 1 h$/ : /^Kodowanie: 2 h · stan na \d\d:\d\d$/)).toBeVisible()

  // Asked for, the server reads today and yesterday at once, and not again within a minute.
  await page.goto('/settings')
  await card.getByRole('button', { name: 'Odśwież' }).click()
  await expect(page.getByText('Odczytano WakaTime', { exact: true })).toBeVisible()
  await card.getByRole('button', { name: 'Odśwież' }).click()
  await expect(page.getByText('WakaTime było czytane przed chwilą. Odczekaj minutę i spróbuj ponownie.', { exact: true })).toBeVisible()

  // Undone, the token is gone and the days stay, until the person removes them as well.
  await card.getByRole('button', { name: 'Rozłącz' }).click()
  await expect(dialog.getByRole('checkbox', { name: 'Usuń też dni, które już odczytano' })).not.toBeChecked()
  const unlinked = confirmed(page, 'DELETE', '/api/v1/coding/link')
  await dialog.getByRole('button', { name: 'Rozłącz' }).click()
  await expect(page.getByText('Rozłączono WakaTime', { exact: true })).toBeVisible()
  await unlinked
  await expect(card.getByText('WakaTime nie jest połączone. Zostały dni odczytane wcześniej.')).toBeVisible()
  await card.getByRole('button', { name: 'Usuń te dni' }).click()
  const removed = confirmed(page, 'DELETE', '/api/v1/coding/link')
  await dialog.getByRole('button', { name: 'Usuń', exact: true }).click()
  await expect(page.getByText('Usunięto dni kodowania', { exact: true })).toBeVisible()
  await removed
  await expect(card.getByRole('button', { name: 'Połącz' })).toBeVisible()
  await expect(card.getByText(/Zostały dni odczytane wcześniej/)).toBeHidden()
  expect((await (await page.request.get(`/api/v1/time/${coded}`)).json()) as { coding: object | null }).toMatchObject({ coding: null })
})

test('none of it is kept on the device, and the time on the phone is forgotten when the person asks', async ({ page, context }) => {
  await fillLogin(page, PERSON)
  await page.goto('/mind/time')
  const yesterday = before(today, 1)
  await page.getByLabel('Przejdź do dnia').fill(yesterday)
  const phone = page.getByRole('region', { name: 'Telefon', exact: true })
  await expect(phone.getByText('1 h 39 min', { exact: true })).toBeVisible()

  // Without a connection a day that was not looked at cannot be shown, and one that was stays on the screen.
  await context.setOffline(true)
  await page.getByLabel('Przejdź do dnia').fill(before(today, 5))
  await expect(page.getByText('Nie można teraz pokazać tego dnia')).toBeVisible()
  await expect(page.getByText('Tych danych nie trzymamy na urządzeniu, więc potrzebne jest połączenie z serwerem.')).toBeVisible()
  await page.getByLabel('Przejdź do dnia').fill(yesterday)
  await expect(phone.getByText('1 h 39 min', { exact: true })).toBeVisible()
  await context.setOffline(false)

  // Asked first, and told that a phone that still sends will send its days again.
  await page.getByRole('button', { name: 'Usuń czas z telefonu' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(/Telefon, w którym wysyłanie czasu jest nadal włączone, wyśle swoje dni jeszcze raz\./)).toBeVisible()
  const forgotten = confirmed(page, 'DELETE', '/api/v1/screen')
  await dialog.getByRole('button', { name: 'Usuń', exact: true }).click()
  await expect(page.getByText('Usunięto czas z telefonu z 21 dni', { exact: true })).toBeVisible()
  await forgotten

  // The night, the workout and the plan are still on the clock; the phone is gone from the day, from the trends and from the first screen.
  await expect(page.getByRole('region', { name: 'Dzień na zegarze' }).getByRole('img')).toHaveAttribute('aria-label', /Sen, 7 h 24 min\. Trening, 1 h 5 min\. Plan$/)
  await expect(phone.getByText('Czas przed ekranem wysyła Baseline na Androidzie. Włącz to w telefonie, w Ustawieniach.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'W dłuższym czasie' })).toBeHidden()
  expect((await (await page.request.get(`/api/v1/time/${yesterday}`)).json()) as { screen: object | null }).toMatchObject({ screen: null })
  await page.getByRole('link', { name: 'Dziś', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Nawyki na dziś' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Zobacz czas' })).toBeHidden()
})
