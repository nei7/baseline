/**
 * Nights measured by straps and watches. The phone of the person reads and sends those of an app
 * (apps/mobile), and any other program sends them with a key; here both are done the same way, and
 * then looked at in the browser. Runs after first-day.spec.ts, as the person who was invited there:
 * nothing else of the suite belongs to her.
 */
import { readFile } from 'node:fs/promises'
import { deflateRawSync } from 'node:zlib'
import { type Page, confirmed, expect, test } from './fixtures'

const GUEST = { email: 'ola@example.test', password: 'another long password' }

/** Logs in and says which day the app takes for today. */
async function logIn(page: Page): Promise<string> {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(GUEST.email)
  await page.getByLabel('Hasło').fill(GUEST.password)
  const asked = page.waitForRequest(request => request.url().includes('/api/v1/today?'))
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/$/)
  return new URL((await asked).url()).searchParams.get('date')!
}

const before = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)

const nightOf = (date: string, measured: Record<string, number>) =>
  ({ date, startedAt: `${before(date, 1)}T21:40:00Z`, endedAt: `${date}T05:40:00Z`, ...measured })

/** The way the phone sends what it read. */
async function sendNights(page: Page, nights: ReturnType<typeof nightOf>[]) {
  const response = await page.request.put('/api/v1/nights', {
    data: { tracker: { id: 'wtf.openstrap.openstrap_edge', name: 'OpenStrap Edge' }, nights }
  })
  expect(response.ok(), await response.text()).toBe(true)
}

test.describe.configure({ mode: 'serial' })

test('nights of a strap stand next to what is usual for the person', async ({ page }) => {
  const today = await logIn(page)
  await expect(page.getByRole('heading', { name: 'Nawyki na dziś' })).toBeVisible()
  await expect(page.getByText('Ostatnia noc')).toBeHidden()

  // Nobody has to wear a strap: without nights the page says where they would come from.
  await page.getByRole('link', { name: 'Głowa', exact: true }).click()
  await expect(page.getByText('Nosisz opaskę lub zegarek?')).toBeVisible()
  await page.getByRole('link', { name: 'Zobacz sen' }).click()
  await expect(page.getByRole('heading', { name: 'Nie ma tu jeszcze żadnej nocy' })).toBeVisible()

  // Twelve nights from 6 h 40 min to 7 h 35 min, and the one that has just ended.
  await sendNights(page, [
    ...Array.from({ length: 12 }, (_, index) => nightOf(before(today, index + 1), { asleepMin: 400 + index * 5, hrvMs: 56 + index, restingHr: 54 })),
    nightOf(today, { asleepMin: 431, deepMin: 82, remMin: 97, lightMin: 252, hrvMs: 64.2, restingHr: 52, breathsPerMin: 14.1 })
  ])

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ostatnia noc: 7 h 11 min' })).toBeVisible()
  await expect(page.getByText('Zwykle 6 h 46 min – 7 h 30 min')).toBeVisible()
  await expect(page.getByText('Tętno spoczynkowe 52/min · HRV 64 ms')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/today-night.png', fullPage: true })

  await page.getByRole('link', { name: 'Zobacz sen' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sen' })).toBeVisible()
  const night = page.locator('section', { has: page.locator('#night-title') })
  await expect(night.getByText('7 h 11 min')).toBeVisible()
  await expect(night.getByText(/ · OpenStrap Edge$/)).toBeVisible()
  await expect(page.getByText(/^Ostatnia synchronizacja dziś o \d\d:\d\d$/)).toBeVisible()
  await expect(night.getByText('Zwykle 57–66 ms')).toBeVisible()
  await expect(night.getByText('14,1/min')).toBeVisible()
  await expect(night.getByText('1 h 22 min')).toBeVisible()
  await expect(night.getByRole('button', { name: 'Następna noc' })).toBeDisabled()

  await page.getByRole('tab', { name: 'HRV' }).click()
  await expect(page.getByRole('img', { name: /Zmienność tętna/ })).toBeVisible()
  await page.getByText('Na ile ufać tym liczbom').click()
  await expect(page.getByRole('link', { name: /Miller D\.J\./ })).toHaveAttribute('href', 'https://doi.org/10.3390/s22166317')
  await page.screenshot({ path: 'test-results/screens/sleep.png', fullPage: true })

  // The night before had no stages, and eleven nights before it are enough to say what is usual.
  await night.getByRole('button', { name: 'Poprzednia noc' }).click()
  await expect(night.getByText('6 h 40 min', { exact: true })).toBeVisible()
  await expect(night.getByText('Fazy snu (szacunek)')).toBeHidden()
})

test('the check-in offers the measured sleep and saves it only when told to', async ({ page }) => {
  await logIn(page)
  await expect(page.getByRole('heading', { name: 'Ostatnia noc: 7 h 11 min' })).toBeVisible()

  // One tap on a face is the mood and nothing more.
  const mood = confirmed(page, 'PUT', '/api/v1/checkins/', '"mood":4')
  await page.getByRole('radio', { name: 'Dobrze', exact: true }).click()
  expect((await mood).request().postDataJSON()).toMatchObject({ mood: 4, sleepHours: null })

  await expect(page.getByLabel('Sen ostatniej nocy')).toHaveValue('7,2')
  await expect(page.getByText('Tyle zmierzyła opaska. Możesz to poprawić.')).toBeVisible()
  const details = confirmed(page, 'PUT', '/api/v1/checkins/', '"sleepHours":7.2')
  await page.getByRole('button', { name: 'Zapisz' }).click()
  await details
})

// `request` is not the browser: it has no session, so all it can do here is done with the key.
test('anything else sends its nights with a key, and the person says which tracker counts', async ({ page, request }) => {
  const today = await logIn(page)
  await page.goto('/settings')
  const card = page.getByRole('region', { name: 'Opaski i zegarki' })
  await expect(card.getByText('OpenStrap Edge')).toBeVisible()
  await expect(card.getByText(/^13 nocy · ostatnio dziś o \d\d:\d\d$/)).toBeVisible()
  // There is nothing to choose from yet.
  await expect(card.getByText('Główne', { exact: true })).toBeHidden()

  await card.getByRole('button', { name: 'Podłącz' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nazwa').fill('Zegarek')
  await dialog.getByRole('button', { name: 'Utwórz klucz' }).click()
  await expect(dialog.getByRole('heading', { name: 'Klucz: Zegarek' })).toBeVisible()
  const key = await dialog.getByLabel('Klucz', { exact: true }).inputValue()
  const address = await dialog.getByLabel('Adres').inputValue()
  const example = JSON.parse(await dialog.locator('pre').innerText()) as { nights: object[] }
  await page.screenshot({ path: 'test-results/screens/tracker-key.png' })
  await dialog.getByRole('button', { name: 'Zamknij' }).last().click()
  await expect(dialog).toBeHidden()
  await expect(card.getByText('0 nocy · jeszcze nic nie przyszło')).toBeVisible()

  const send = (nights: object[], as = key) => request.put(address, { headers: { authorization: `Bearer ${as}` }, data: { nights } })
  expect((await request.put(address, { data: { nights: [] } })).status(), 'without the key').toBe(401)
  const sent = await send([nightOf(today, { asleepMin: 402, restingHr: 55 }), nightOf(before(today, 13), { asleepMin: 388 })])
  expect(await sent.json()).toEqual({ saved: 2, removed: 0 })
  expect((await request.get('/api/v1/nights?from=2026-01-01&to=2026-01-02', { headers: { authorization: `Bearer ${key}` } })).status(), 'the key reads nothing').toBe(401)

  // The night both of them measured is still that of the first one, until the person says otherwise.
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ostatnia noc: 7 h 11 min' })).toBeVisible()
  await page.goto('/settings')
  await expect(card.getByText(/^2 noce · ostatnio dziś o/)).toBeVisible()
  await expect(card.getByText('Główne', { exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/trackers.png', fullPage: true })
  await card.getByRole('button', { name: 'Ustaw jako główne: Zegarek' }).click()
  await expect(card.getByRole('button', { name: 'Ustaw jako główne: OpenStrap Edge' })).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ostatnia noc: 6 h 42 min' })).toBeVisible()

  // A new key, and the one before it is worth nothing.
  await page.goto('/settings')
  await card.getByRole('button', { name: 'Nowy klucz: Zegarek' }).click()
  await dialog.getByRole('button', { name: 'Utwórz nowy klucz' }).click()
  await expect(dialog.getByLabel('Klucz', { exact: true })).not.toHaveValue(key)
  const renewed = await dialog.getByLabel('Klucz', { exact: true }).inputValue()
  await page.keyboard.press('Escape')
  expect((await send([])).status()).toBe(401)
  // What the dialog shows as an example is what the server takes.
  expect(await (await send(example.nights, renewed)).json()).toEqual({ saved: 1, removed: 0 })

  // Without the tracker its nights are gone, and the other one counts again.
  await card.getByRole('button', { name: 'Usuń: Zegarek' }).click()
  await dialog.getByRole('button', { name: 'Usuń' }).click()
  await expect(dialog).toBeHidden()
  await expect(card.getByText('Zegarek')).toBeHidden()
  expect((await send([], renewed)).status()).toBe(401)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ostatnia noc: 7 h 11 min' })).toBeVisible()
})

// ---- a copy from WHOOP ------------------------------------------------------------------------

/** A zip archive, with only what a program has to find in it. */
function zipped(files: Record<string, string>): Buffer {
  const parts: Buffer[] = []
  const list: Buffer[] = []
  let at = 0
  for (const [name, text] of Object.entries(files)) {
    const packed = deflateRawSync(text)
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034B50)
    head.writeUInt16LE(8, 8)
    head.writeUInt16LE(name.length, 26)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014B50)
    entry.writeUInt16LE(8, 10)
    entry.writeUInt32LE(packed.length, 20)
    entry.writeUInt16LE(name.length, 28)
    entry.writeUInt32LE(at, 42)
    parts.push(head, Buffer.from(name), packed)
    list.push(entry, Buffer.from(name))
    at += head.length + name.length + packed.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054B50)
  end.writeUInt16LE(list.length / 2, 10)
  end.writeUInt32LE(at, 16)
  return Buffer.concat([...parts, ...list, end])
}

const SLEEP_COLUMNS = 'Cycle start time,Cycle end time,Cycle timezone,Sleep onset,Wake onset,Sleep performance %,Respiratory rate (rpm),Asleep duration (min),In bed duration (min),Light sleep duration (min),Deep (SWS) duration (min),REM duration (min),Awake duration (min),Sleep need (min),Sleep debt (min),Sleep efficiency %,Sleep consistency %,Nap'
const SLEPT = { nights: 400, last: '2025-07-05' }

/** A made-up copy: the nights, one nap, and an entry of the journal that nobody but its owner should see. */
function copyFromWhoop(): Buffer {
  const rows = Array.from({ length: SLEPT.nights }, (_, index) => {
    const day = before(SLEPT.last, index)
    const asleep = 400 + (index % 60)
    return `${before(day, 1)} 22:48:10,,UTC+02:00,${before(day, 1)} 22:48:10,${day} 07:12:44,90,15.1,${asleep},504,${asleep - 180},88,92,40,480,10,95,80,false`
  })
  const nap = `${SLEPT.last} 14:00:00,,UTC+02:00,${SLEPT.last} 14:00:00,${SLEPT.last} 14:40:00,20,15.0,35,40,35,0,0,5,480,10,90,80,true`
  return zipped({
    'journal_entries.csv': 'Cycle start time,Question text,Answered yes,Notes\n2025-07-05 22:48:10,A private question?,true,tylko dla mnie\n',
    'sleeps.csv': [SLEEP_COLUMNS, ...rows, nap, ''].join('\n')
  })
}

test('nights come in from a copy WHOOP made, and go out as a table', async ({ page }) => {
  const today = await logIn(page)
  await page.goto('/settings')
  const card = page.getByRole('region', { name: 'Opaski i zegarki' })
  const part = page.getByRole('region', { name: 'Noce z kopii danych WHOOP' })
  const file = part.locator('input[type=file]')
  await file.setInputFiles({ name: 'wydatki.csv', mimeType: 'text/csv', buffer: Buffer.from('Data,Kwota\n2026-01-01,12\n') })
  await expect(part.getByText('To nie wygląda na kopię danych z WHOOP.')).toBeVisible()

  const sent: string[] = []
  page.on('request', request => sent.push(request.postData() ?? ''))
  const copy = { name: 'my_whoop_data.zip', mimeType: 'application/zip', buffer: copyFromWhoop() }
  await file.setInputFiles(copy)
  const dialog = page.getByRole('dialog', { name: 'Wczytać te noce?' })
  await expect(dialog.getByText('400 nocy, od 1 czerwca 2024 do 5 lipca 2025')).toBeVisible()
  await expect(dialog.getByText('Pomijamy drzemki krótsze niż 3 godziny i drugi sen tego samego dnia: 1.')).toBeVisible()
  await expect(part.getByText('To nie wygląda na kopię danych z WHOOP.')).toBeHidden()
  await page.screenshot({ path: 'test-results/screens/whoop-import.png' })
  await dialog.getByRole('button', { name: 'Wczytaj noce' }).click()
  await expect(dialog).toBeHidden()
  await expect(card.getByText(/^400 nocy · ostatnio dziś o \d\d:\d\d$/)).toBeVisible()
  // More than a year does not go at once. The journal does not go at all.
  expect(sent.filter(body => body.includes('"whoop.export"')).map(body => (JSON.parse(body) as { nights: object[] }).nights.length)).toEqual([366, 34])
  expect(sent.filter(body => body.includes('tylko dla mnie') || body.includes('private question'))).toEqual([])

  // These nights are older than those of the strap, and measured in another way: they have a line of their own.
  await page.getByRole('link', { name: 'Zobacz sen' }).click()
  const many = page.getByRole('region', { name: 'Noce na wykresie' })
  await expect(many.getByRole('tab', { name: '2 miesiące' })).toHaveAttribute('aria-selected', 'true')
  await expect(many.getByText('WHOOP (z pliku)')).toBeHidden()
  await many.getByRole('tab', { name: 'Wszystkie' }).click()
  await expect(many.getByRole('listitem').filter({ hasText: 'WHOOP (z pliku)' })).toBeVisible()
  await expect(many.getByText('Każdy punkt to średnia z jednego tygodnia. Każde urządzenie ma swoją linię, bo każde mierzy trochę inaczej.')).toBeVisible()
  const night = page.locator('section', { has: page.locator('#night-title') })
  await night.getByLabel('Przejdź do dnia').fill('2024-07-18')
  await expect(night.getByRole('heading', { name: 'czwartek, 18 lipca 2024' })).toBeVisible()
  await expect(night.getByText('22:48 – 07:12 · WHOOP (z pliku)')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/sleep-all.png', fullPage: true })

  // Joined, the two have one line, and every night still says what measured it.
  await page.goto('/settings')
  await card.getByRole('button', { name: 'Połącz WHOOP (z pliku) z: OpenStrap Edge' }).click()
  await expect(card.getByRole('button', { name: 'Rozłącz: WHOOP (z pliku)' })).toBeVisible()
  await expect(card.getByRole('button', { name: /^Ustaw jako główne/ })).toBeHidden()
  await page.screenshot({ path: 'test-results/screens/trackers-joined.png', fullPage: true })
  await page.goto('/mind/sleep')
  await many.getByRole('tab', { name: 'Wszystkie' }).click()
  await expect(many.getByText(/Połączone urządzenia mają wspólną linię/)).toBeVisible()
  await expect(many.getByText('WHOOP (z pliku)')).toBeHidden()
  await page.screenshot({ path: 'test-results/screens/sleep-joined.png', fullPage: true })
  await night.getByLabel('Przejdź do dnia').fill('2024-07-18')
  await expect(night.getByText('22:48 – 07:12 · WHOOP (z pliku)')).toBeVisible()

  const saved = page.waitForEvent('download')
  await many.getByRole('link', { name: 'Pobierz wszystkie noce (CSV)' }).click()
  const download = await saved
  expect(download.suggestedFilename()).toMatch(/^baseline-noce-\d{4}-\d\d-\d\d\.csv$/)
  const rows = (await readFile(await download.path(), 'utf8')).trimEnd().split('\r\n')
  expect(rows).toHaveLength(1 + SLEPT.nights + 13)
  expect(rows[1]).toBe('2024-06-01;WHOOP (z pliku);2024-05-31 22:48;2024-06-01 07:12;439;88;92;259;;;15,1')

  // Once more the same file: nothing is there twice.
  await page.goto('/settings')
  await file.setInputFiles(copy)
  await dialog.getByRole('button', { name: 'Wczytaj noce' }).click()
  await expect(dialog).toBeHidden()
  await expect(card.getByText(/^400 nocy ·/)).toBeVisible()
  await expect(card.getByRole('button', { name: 'Rozłącz: WHOOP (z pliku)' })).toBeVisible()

  // Without the strap nothing is recent, so the last nights there are stand in.
  const removal = page.getByRole('dialog', { name: /^Usunąć/ })
  await card.getByRole('button', { name: 'Usuń: OpenStrap Edge' }).click()
  await removal.getByRole('button', { name: 'Usuń' }).click()
  await expect(removal).toBeHidden()
  await page.goto('/mind/sleep')
  await expect(night.getByRole('heading', { name: 'sobota, 5 lipca 2025' })).toBeVisible()
  await expect(many.getByRole('tab', { name: '2 miesiące' })).toHaveAttribute('aria-selected', 'true')
  await page.screenshot({ path: 'test-results/screens/sleep-copy.png', fullPage: true })

  // A strap put on again has two nights, which alone would pass for all there is. So the page opens on more.
  await sendNights(page, [1, 0].map(ago => nightOf(before(today, ago), { asleepMin: 420 })))
  await page.reload()
  await expect(many.getByRole('tab', { name: 'Wszystkie' })).toHaveAttribute('aria-selected', 'true')
  await expect(many.getByText('Każdy punkt to średnia z jednego tygodnia.')).toBeVisible()
  // What the person chooses stays.
  await many.getByRole('tab', { name: '2 miesiące' }).click()
  await expect(many.getByText('Każdy punkt to średnia z jednego tygodnia.')).toBeHidden()
  await expect(many.getByRole('tab', { name: '2 miesiące' })).toHaveAttribute('aria-selected', 'true')

  await page.goto('/settings')
  await card.getByRole('button', { name: 'Usuń: WHOOP (z pliku)' }).click()
  await expect(removal.getByText('Znikną też wszystkie noce z tego pliku. Możesz go potem wczytać ponownie.')).toBeVisible()
  await removal.getByRole('button', { name: 'Usuń' }).click()
  await expect(card.getByText('WHOOP (z pliku)')).toBeHidden()
})
