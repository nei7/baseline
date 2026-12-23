/**
 * The scores of a day and a person's own aims, in the browser. Runs after signals.spec.ts, as the
 * same person: their strap has a month of pulse there and their profile says what their highest
 * pulse is, which the load and the stress of the body stand on. The last test is the other person,
 * who wears nothing and set no aim.
 */
import { type Page, confirmed, expect, test } from './fixtures'

const GUEST = { email: 'ola@example.test', password: 'another long password' }
const OWNER = { email: 'ala@example.test', password: 'correct horse battery staple' }
/** What measured the pulse and the steps in signals.spec.ts. */
const STRAP = { id: 'baseline.strap.5AG0000001', name: 'WHOOP 5.0' }
const PHONE = { id: 'baseline.phone.0f1e2d3c', name: 'Telefon' }
/** Worn at night only. It sends the variability of the pulse, which the watch of nights.spec.ts never did. */
const RING = { id: 'com.example.ring', name: 'Pierścień' }

/** Logs in and says which day the app takes for today. */
async function logIn(page: Page, person: { email: string, password: string }): Promise<string> {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(person.email)
  await page.getByLabel('Hasło').fill(person.password)
  const asked = page.waitForRequest(request => request.url().includes('/api/v1/today?'))
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/$/)
  return new URL((await asked).url()).searchParams.get('date')!
}

const before = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)

async function put(page: Page, path: string, data: object) {
  const response = await page.request.put(path, { data })
  expect(response.ok(), await response.text()).toBe(true)
}

const hours = <T>(value: (hour: number) => T) => Array.from({ length: 24 }, (_, hour) => value(hour))
const pieces = <T>(value: (hour: number, piece: number) => T) => Array.from({ length: 288 }, (_, piece) => value(piece / 12, piece))

const nightOf = (date: string, measured: Record<string, number>) =>
  ({ date, startedAt: `${before(date, 1)}T21:40:00Z`, endedAt: `${date}T05:40:00Z`, ...measured })

/**
 * A day with the strap, as in signals.spec.ts: asleep at first, then mostly sitting, stirred up for
 * an hour before noon, and walking at five. The whole day at once, whatever the hour is now: the
 * server does not ask, and so the numbers are the same whenever this runs.
 */
function pulseOn(date: string) {
  const on = (hour: number) => hour >= 10 && hour < 11
  const walks = (hour: number) => hour >= 17 && hour < 18
  return {
    date,
    beats: pieces((hour, piece) => (walks(hour) ? 112 : hour < 7 ? 52 + (piece % 3) : on(hour) ? 92 : 66 + (piece % 8))),
    stillBeats: pieces((hour, piece) => (walks(hour) ? null : hour < 7 ? 52 + (piece % 3) : on(hour) ? 92 : 66 + (piece % 8))),
    hrv: pieces((hour, piece) => (walks(hour) ? null : on(hour) ? 18 : 44 + (piece % 12)))
  }
}

/** The points of the person, from the ledger. */
const points = async (page: Page) => ((await (await page.request.get('/api/v1/progress')).json()) as { overall: { xp: number } }).overall.xp

test.describe.configure({ mode: 'serial' })

test('the scores of today stand on the first screen, and each leads to the page behind it', async ({ page }) => {
  const today = await logIn(page, GUEST)
  // A fortnight of nights with a pulse at rest and its variability, and the one that has just ended, much like them.
  await put(page, '/api/v1/nights', {
    tracker: RING,
    nights: [
      ...Array.from({ length: 14 }, (_, index) => nightOf(before(today, index + 1), { asleepMin: 420 + (index % 4) * 10, hrvMs: 52 + (index % 5) * 3, restingHr: 53 + (index % 3) })),
      nightOf(today, { asleepMin: 452, hrvMs: 57, restingHr: 54 })
    ]
  })
  // Several things measured these nights, and a score is of the night that counts.
  await put(page, '/api/v1/trackers/main', { id: RING.id, signal: 'sleep' })
  await put(page, '/api/v1/heart', { tracker: STRAP, days: [pulseOn(today)] })

  await page.goto('/')
  const body = page.getByRole('region', { name: 'Ciało dziś' })
  const ring = (name: string) => body.getByRole('img', { name: new RegExp(`^${name}: `) })
  // Each number with the word for where on its scale it is. How regular a night was goes by the hour the
  // clocks show, and they change twice a year: so the night and the recovery are asked for a number
  // here, and the pages behind them for the same one. The load is an hour of walking and an hour stirred up.
  await expect(ring('Sen')).toHaveAccessibleName(/^Sen: \d+ na 100, (średnia|wysoka)$/)
  await expect(ring('Regeneracja')).toHaveAccessibleName(/^Regeneracja: \d+ na 100, (niska|zwykła|wysoka)$/)
  await expect(ring('Obciążenie')).toHaveAccessibleName('Obciążenie: 6,8 na 21, lekkie')
  const said = async (name: string) => (await ring(name).getAttribute('aria-label'))!.replace(/^[^:]+: /, '')
  const [sleep, recovery, strain] = [await said('Sen'), await said('Regeneracja'), await said('Obciążenie')]
  // How long the body was still outside the night also moves with the clocks. The hour before noon is the only one at the highest level, in any season.
  await expect(body.getByText(/^średnio \d,\d na 3 · (niski|średni)$/)).toBeVisible()
  await expect(body.getByRole('img', { name: /^Stres z ciała: / })).toHaveAccessibleName(/^Stres z ciała: Niski, poniżej 1: .+; Średni, od 1 do 2: .+; Wysoki, od 2: 1 h$/)
  await expect(body.getByText('Obciążenie i stres pokazują dzień do tej chwili.')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/today-scores.png', fullPage: true })

  // On the narrowest phones the three rings still stand side by side, and nothing runs off the screen.
  const size = page.viewportSize()!
  await page.setViewportSize({ width: 360, height: size.height })
  const tops = await Promise.all(['Sen', 'Regeneracja', 'Obciążenie'].map(async name => Math.round((await ring(name).boundingBox())!.y)))
  expect(new Set(tops).size).toBe(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/screens/today-scores-360.png', fullPage: true })
  await page.setViewportSize(size)

  // The night: its score, what it is made of, and what the hours are measured against.
  await body.getByRole('link', { name: 'Zobacz ocenę snu' }).click()
  await expect(page).toHaveURL(/\/mind\/sleep$/)
  const night = page.getByRole('region', { name: 'Ocena snu' })
  await expect(night.getByRole('img', { name: `Ocena snu: ${sleep}` })).toBeVisible()
  await expect(night.getByText('Wzór jest nasz.')).toBeVisible()
  await expect(night.getByRole('meter', { name: 'Godziny snu' })).toHaveAttribute('aria-valuenow', '94')
  await expect(night.getByText('7 h 32 min z 8 h')).toBeVisible()
  await expect(night.getByRole('meter', { name: 'Ciągłość' })).toHaveAttribute('aria-valuenow', '100')
  await expect(night.getByText('Sen zajął 94% czasu od zaśnięcia do pobudki.')).toBeVisible()
  await expect(night.getByText(/^Godziny liczymy wobec 8 godzin: to środek zaleceń dla dorosłych/)).toBeVisible()
  await expect(night.getByRole('link', { name: 'Ustaw cel snu' })).toHaveAttribute('href', '/progress')
  await expect(night.getByRole('img', { name: /^Ocena snu z ostatnich 30 dni, od / })).toBeVisible()
  await page.getByText('Skąd ta ocena i na ile jej ufać').click()
  await expect(page.getByText(/^Wzór ułożyliśmy sami: godziny snu to 70% oceny/)).toBeVisible()
  await expect(page.getByRole('link', { name: /Windred D\.P\./ })).toHaveAttribute('href', 'https://doi.org/10.1093/sleep/zsad253')
  await page.screenshot({ path: 'test-results/screens/sleep-score.png', fullPage: true })

  // How the body came out of it, among the nights of the same ring.
  await page.goto('/')
  await body.getByRole('link', { name: 'Zobacz regenerację' }).click()
  await expect(page).toHaveURL(/\/mind\/recovery$/)
  const came = page.getByRole('region', { name: 'Regeneracja' })
  await expect(came.getByRole('img', { name: `Regeneracja: ${recovery}` })).toBeVisible()
  await expect(came.getByText('57 ms. Zwykle u Ciebie 52–63 ms.')).toBeVisible()
  await expect(came.getByText(/^54\/min\. Zwykle u Ciebie 53–55\/min\.$/)).toBeVisible()
  await expect(came.getByText(/Porównujemy z 14 nocami z ostatnich 4 tygodni, z tego samego urządzenia\.$/)).toBeVisible()
  await expect(came.getByRole('img', { name: /^Regeneracja z ostatnich 30 dni, od / })).toBeVisible()
  await page.getByText('Skąd ta liczba i na ile jej ufać').click()
  await expect(page.getByText(/to nie jest Recovery z WHOOP/)).toBeVisible()
  await expect(page.getByRole('link', { name: /Plews D\.J\./ })).toHaveAttribute('href', 'https://doi.org/10.1007/s40279-013-0071-8')
  await page.screenshot({ path: 'test-results/screens/recovery.png', fullPage: true })
  // The first night of the ring has none of its own to stand next to, and the page says what is missing, not a number.
  await page.getByLabel('Przejdź do dnia').fill(before(today, 14))
  await expect(came.getByText('Tej nocy nie da się jeszcze tak policzyć.')).toBeVisible()
  await expect(came.getByText('Potrzeba 10 nocy z HRV i tętnem z ostatnich 4 tygodni, z tego samego urządzenia. Jest 0.')).toBeVisible()
  await expect(came.getByRole('img', { name: /^Regeneracja: / })).toBeHidden()

  // The load of the day on its scale, and the stress of the body through it.
  await page.goto('/')
  await body.getByRole('link', { name: 'Zobacz obciążenie i stres z ciała' }).click()
  await expect(page).toHaveURL(/\/mind\/signals$/)
  await expect(page.getByRole('region', { name: 'Obciążenie' }).getByRole('img', { name: `Tego dnia: ${strain}` })).toBeVisible()
  const stirred = page.getByRole('region', { name: 'Stres z ciała', exact: true })
  await expect(stirred.getByRole('listitem').filter({ hasText: 'Wysoki, od 2' })).toHaveText(/1 h$/)

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: 'test-results/screens/signals-scores-dark.png', fullPage: true })
  await page.goto('/')
  await expect(ring('Sen')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/today-scores-dark.png', fullPage: true })
  await page.goto('/mind/recovery')
  await expect(came.getByRole('img', { name: `Regeneracja: ${recovery}` })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/recovery-dark.png', fullPage: true })
  await page.goto('/mind/sleep')
  await expect(night.getByRole('img', { name: `Ocena snu: ${sleep}` })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/sleep-score-dark.png', fullPage: true })
})

test('the recovery has a page of its own, next to sleep', async ({ page }) => {
  await logIn(page, GUEST)
  await page.getByRole('link', { name: 'Głowa', exact: true }).click()
  await expect(page.getByText('Jak ciało wyszło z nocy na tle Twoich zwykłych nocy: HRV, tętno spoczynkowe i sen.')).toBeVisible()
  await page.getByRole('link', { name: 'Zobacz regenerację' }).click()
  await expect(page).toHaveURL(/\/mind\/recovery$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Regeneracja' })).toBeVisible()
  const came = page.getByRole('region', { name: 'Regeneracja' })
  await expect(came.getByRole('img', { name: /^Regeneracja: \d+ na 100, (niska|zwykła|wysoka)$/ })).toBeVisible()
  // The same days as a table, for those who do not see the bars.
  await came.getByRole('button', { name: 'Pokaż jako tabelę' }).click()
  await expect(came.getByRole('row')).toHaveCount(1 + 5)
  // A day before, and back: the day after today is not there to go to.
  await page.getByRole('button', { name: 'Poprzedni dzień' }).click()
  await expect(page.getByRole('button', { name: 'Następny dzień' })).toBeEnabled()
  await page.getByRole('button', { name: 'Następny dzień' }).click()
  await expect(page.getByRole('button', { name: 'Następny dzień' })).toBeDisabled()
})

test('an aim for steps is set among the goals, and is met on the first screen once the steps are in', async ({ page }) => {
  const today = await logIn(page, GUEST)
  await page.getByRole('link', { name: 'Zobacz postępy' }).click()
  const form = page.getByRole('region', { name: 'Cele dnia i tygodnia' })
  await expect(form.getByText('Wybierz, co chcesz robić. Spełniony cel dnia daje 15 XP, a tygodnia 40 XP. Niespełniony nic nie kosztuje.')).toBeVisible()
  await expect(form.getByRole('switch')).toHaveCount(7)
  const steps = form.getByRole('group', { name: 'Kroki dziennie' })
  await expect(steps).toBeHidden()

  // Switched on, it begins with a number, and every change is saved at once.
  let saved = confirmed(page, 'PUT', '/api/v1/aims/steps', '"amount":8000')
  await form.getByRole('switch', { name: 'Cel: Kroki' }).click()
  await saved
  await expect(steps.getByText('8000', { exact: true })).toBeVisible()
  saved = confirmed(page, 'PUT', '/api/v1/aims/steps', '"amount":7000')
  await steps.getByRole('button', { name: 'Mniej' }).click()
  await steps.getByRole('button', { name: 'Mniej' }).click()
  await saved
  await expect(steps.getByText('7000', { exact: true })).toBeVisible()
  await expect(form.getByText('15 XP za dzień')).toBeVisible()
  await expect(form.getByText('Punktów nie ma za wagę, regenerację ani stres z ciała: tego nie robisz, to się dzieje.')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/aims-form.png', fullPage: true })

  // So far the strap counted 640 steps today. The card says how far that is, and no word about the rest.
  await page.goto('/')
  const aims = page.getByRole('region', { name: 'Twoje cele' })
  await expect(aims.getByText('640 z 7000')).toBeVisible()
  await expect(aims.getByRole('meter', { name: 'Kroki' })).toHaveAttribute('aria-valuenow', '9')
  await expect(aims.getByText('Spełniony')).toBeHidden()
  await expect(aims.getByRole('listitem')).toHaveCount(1)
  await page.screenshot({ path: 'test-results/screens/today-aims.png', fullPage: true })

  // The phone sends two hours of walking. The aim is met, and its points are in the ledger once, however often the steps come.
  const had = await points(page)
  const walked = { tracker: PHONE, days: [{ date: today, steps: hours(hour => (hour === 1 || hour === 2 ? 3300 : null)), wornMin: hours(() => null) }] }
  await put(page, '/api/v1/steps', walked)
  await put(page, '/api/v1/steps', walked)
  expect(await points(page)).toBe(had + 15)
  await page.reload()
  await expect(aims.getByText('7240 z 7000')).toBeVisible()
  await expect(aims.getByRole('meter', { name: 'Kroki' })).toHaveAttribute('aria-valuenow', '100')
  await expect(aims.getByText('Spełniony')).toBeVisible()
  await expect(aims.getByText('+15 XP')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/today-aims-met.png', fullPage: true })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: 'test-results/screens/today-aims-met-dark.png', fullPage: true })

  // Put away, the aim leaves the first screen and gives its points of today back. It keeps its number for later.
  await aims.getByRole('link', { name: 'Zmień cele' }).click()
  await expect(page).toHaveURL(/\/progress$/)
  await expect(steps.getByText('7000', { exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/aims-form-dark.png', fullPage: true })
  saved = confirmed(page, 'PUT', '/api/v1/aims/steps', '"active":false')
  await form.getByRole('switch', { name: 'Cel: Kroki' }).click()
  await saved
  await expect(steps).toBeHidden()
  expect(await points(page)).toBe(had)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Kroki: 7240' })).toBeVisible()
  await expect(aims).toBeHidden()
})

test('somebody who wears nothing and set no aim sees neither card', async ({ page }) => {
  const scores = page.waitForResponse(response => response.url().includes('/api/v1/scores?') && response.ok())
  const aims = page.waitForResponse(response => response.url().includes('/api/v1/aims?') && response.ok())
  await logIn(page, OWNER)
  await Promise.all([scores, aims])
  await expect(page.getByRole('heading', { name: 'Nawyki na dziś' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Ciało dziś' })).toBeHidden()
  await expect(page.getByRole('region', { name: 'Twoje cele' })).toBeHidden()
  await expect(page.getByText('Nie udało się wczytać ocen.')).toBeHidden()

  // The pages behind them say what would bring something there, and nothing is switched on for anybody.
  await page.goto('/mind/recovery')
  await expect(page.getByRole('heading', { name: 'Nie ma tu jeszcze regeneracji' })).toBeVisible()
  await page.goto('/progress')
  const form = page.getByRole('region', { name: 'Cele dnia i tygodnia' })
  await expect(form.getByRole('switch')).toHaveCount(7)
  await expect(form.getByRole('switch', { checked: true })).toHaveCount(0)
  await expect(form.getByRole('group')).toHaveCount(0)
})
