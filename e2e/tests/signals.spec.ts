/**
 * Steps and the pulse, sent the way the phone sends them (apps/mobile) and looked at in the browser,
 * and the load the server works out from that pulse. Runs after nights.spec.ts, as the same person:
 * their strap and their phone come on top of what measured their nights there.
 */
import { type Page, expect, test } from './fixtures'

const GUEST = { email: 'ola@example.test', password: 'another long password' }
const STRAP = { id: 'baseline.strap.5AG0000001', name: 'WHOOP 5.0' }
const PHONE = { id: 'baseline.phone.0f1e2d3c', name: 'Telefon' }
/** What measured the nights in nights.spec.ts. */
const EDGE = { id: 'wtf.openstrap.openstrap_edge', name: 'OpenStrap Edge' }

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

async function put(page: Page, path: string, data: object) {
  const response = await page.request.put(path, { data })
  expect(response.ok(), await response.text()).toBe(true)
}

const hours = <T>(value: (hour: number) => T) => Array.from({ length: 24 }, (_, hour) => value(hour))
const pieces = <T>(value: (hour: number, piece: number) => T) => Array.from({ length: 288 }, (_, piece) => value(piece / 12, piece))

/** A day with the strap: asleep at first, then mostly sitting, with a walk at five in the afternoon. `stirred` is an hour before noon. */
function pulseOn(date: string, { stirred = false } = {}) {
  const on = (hour: number) => stirred && hour >= 10 && hour < 11
  const walks = (hour: number) => hour >= 17 && hour < 18
  return {
    date,
    beats: pieces((hour, piece) => (walks(hour) ? 112 : hour < 7 ? 52 + (piece % 3) : on(hour) ? 92 : 66 + (piece % 8))),
    stillBeats: pieces((hour, piece) => (walks(hour) ? null : hour < 7 ? 52 + (piece % 3) : on(hour) ? 92 : 66 + (piece % 8))),
    hrv: pieces((hour, piece) => (walks(hour) ? null : on(hour) ? 18 : 44 + (piece % 12)))
  }
}

/**
 * The same day with more effort in it, by how many days ago it was: a run after the walk on most
 * days, and five minutes near the highest pulse on some. On one day the strap was on the wrist from
 * eight to two only. A day sent again keeps what it had where the new one has nothing, so that day
 * is one the first test did not send.
 */
const SHORT_DAY = 17
function effortOn(date: string, ago: number) {
  const day = pulseOn(date, { stirred: ago === 1 })
  if (ago === SHORT_DAY) return { ...day, beats: pieces(hour => (hour < 8 || hour >= 14 ? null : hour >= 12 && hour < 12.5 ? 150 : 70)), stillBeats: pieces(() => null), hrv: pieces(() => null) }
  const run = (ago % 4) * 2
  return { ...day, beats: day.beats.map((beats, piece) => (piece >= 216 && piece < 216 + run ? 150 : (ago % 5 === 0 || ago === 1) && piece === 228 ? 165 : beats)) }
}

/** A day as a table of days ending on another writes it: with the year only where it is not the same. */
const dayText = (date: string, last: string) =>
  new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: date.slice(0, 4) === last.slice(0, 4) ? undefined : 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))

test.describe.configure({ mode: 'serial' })

/** Handed from the test that trains to the one that looks at the load of that workout. */
let workoutId = ''

test('steps and the pulse of a day come from one device at a time', async ({ page }) => {
  const today = await logIn(page)
  await expect(page.getByRole('heading', { name: 'Nawyki na dziś' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Kroki/ })).toBeHidden()
  await page.goto('/mind/signals')
  await expect(page.getByRole('heading', { name: 'Nie ma tu jeszcze tętna ani kroków' })).toBeVisible()

  const yesterday = before(today, 1)
  const days = Array.from({ length: 14 }, (_, index) => before(today, index + 1))
  // The strap lay on its charger from noon to two, when the phone went out for a walk.
  const worn = (hour: number) => (hour === 12 || hour === 13 ? 0 : 60)
  await put(page, '/api/v1/steps', {
    tracker: STRAP,
    days: [
      { date: today, steps: hours(hour => (hour === 0 ? 640 : null)), wornMin: hours(hour => (hour === 0 ? 60 : null)) },
      ...days.map((date, index) => ({ date, steps: hours(hour => (hour < 7 || worn(hour) === 0 ? 0 : 300 + index * 10)), wornMin: hours(worn) }))
    ]
  })
  await put(page, '/api/v1/steps', { tracker: PHONE, days: days.map(date => ({ date, steps: hours(hour => (hour < 7 ? null : hour === 12 ? 1500 : 200)), wornMin: hours(() => null) })) })
  await put(page, '/api/v1/heart', { tracker: STRAP, days: days.map(date => pulseOn(date, { stirred: date === yesterday })) })
  await put(page, `/api/v1/checkins/${yesterday}`, { mood: 3, energy: null, stress: 4, sleepHours: null, sleepQuality: null, note: null, tags: [] })

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Kroki: 640' })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/today-steps.png', fullPage: true })
  await page.getByRole('link', { name: 'Zobacz tętno i kroki' }).click()
  await page.getByRole('button', { name: 'Poprzedni dzień' }).click()

  // 15 hours of the strap with 300 each, and the two it missed from the phone: 1500 and 200. Never both.
  const steps = page.getByRole('region', { name: 'Kroki', exact: true })
  await expect(steps.getByText('6200', { exact: true })).toBeVisible()
  await expect(steps.getByText('WHOOP 5.0, Telefon')).toBeVisible()
  await steps.getByRole('button', { name: 'Pokaż jako tabelę' }).click()
  await expect(steps.getByRole('row', { name: /^12:00–13:00 1500$/ })).toBeVisible()
  await expect(steps.getByRole('row', { name: /^14:00–15:00 300$/ })).toBeVisible()

  const heart = page.getByRole('region', { name: 'Tętno', exact: true })
  await expect(heart.getByText('112/min')).toBeVisible()
  await expect(heart.getByText('Zwykle w spokoju').first()).toBeVisible()

  // The hour before noon was spent still with the pulse up and its variability down: the highest level.
  // What the person said of the day themselves stands next to it, and neither changes the other.
  const body = page.getByRole('region', { name: 'Stres z ciała', exact: true })
  const high = body.getByRole('listitem').filter({ hasText: 'Wysoki, od 2' })
  await expect(body.getByText(/^Średnio \d,\d na 3$/)).toBeVisible()
  await expect(high).toHaveText(/1 h$/)
  await expect(body.getByText('Twój stres w check-inie: 4 na 5')).toBeVisible()
  await expect(body.getByText('Jedno nie poprawia drugiego: to, co czujesz, i to, co zmierzyła opaska, często się różnią.')).toBeVisible()
  await body.getByRole('button', { name: 'Pokaż jako tabelę' }).first().click()
  await expect(body.getByRole('row', { name: /^10:00–11:00 3,0$/ })).toBeVisible()
  await expect(body.getByRole('row', { name: /^17:00–18:00 / })).toBeHidden()

  const weeks = page.getByRole('region', { name: 'Kroki w ostatnich tygodniach' })
  await expect(weeks.getByText('Każde urządzenie ma swoją linię')).toBeVisible()
  // The load has its own, in its card.
  await page.getByText('Na ile ufać tym liczbom').last().click()
  await expect(page.getByRole('link', { name: /Siepe B\.S\./ })).toHaveAttribute('href', 'https://doi.org/10.1037/abn0001013')
  await heart.getByRole('img').hover()
  await page.screenshot({ path: 'test-results/screens/signals.png', fullPage: true })

  // An ordinary day, with nothing to point out.
  await page.getByRole('button', { name: 'Poprzedni dzień' }).click()
  await expect(body.getByText('Twój stres w check-inie')).toBeHidden()
  await expect(high).toHaveText(/0 min$/)
  await expect(body.getByText('Twój stres w check-inie')).toBeHidden()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: 'test-results/screens/signals-dark.png', fullPage: true })
})

test('the main device is chosen for steps apart from sleep', async ({ page }) => {
  const today = await logIn(page)
  await page.goto('/settings')
  const card = page.getByRole('region', { name: 'Opaski i zegarki' })
  await expect(card.getByText(/^kroki · ostatnio/)).toBeVisible()
  const mainFor = async (signal: string) => {
    const { items } = (await (await page.request.get('/api/v1/trackers')).json()) as { items: { name: string, mainFor: string[] }[] }
    return items.find(tracker => tracker.mainFor.includes(signal))?.name
  }
  const sleep = await mainFor('sleep')
  await expect(card.getByRole('combobox', { name: 'Kroki' })).toHaveText(STRAP.name)
  // Only one of them measures the pulse, and those that measured nights are joined together: nothing to choose there.
  await expect(card.getByRole('combobox')).toHaveCount(1)
  await card.getByRole('combobox', { name: 'Kroki' }).click()
  await page.getByRole('option', { name: PHONE.name }).click()
  await expect(card.getByRole('combobox', { name: 'Kroki' })).toHaveText(PHONE.name)
  expect([await mainFor('steps'), await mainFor('sleep')]).toEqual([PHONE.name, sleep])
  await page.screenshot({ path: 'test-results/screens/trackers-signals.png', fullPage: true })

  // 16 hours of the phone with 200 and one with 1500. At night it counted nothing, and neither did the strap.
  const { items } = (await (await page.request.get(`/api/v1/steps?from=${before(today, 1)}&to=${before(today, 1)}`)).json()) as { items: { total: number }[] }
  expect(items[0]!.total).toBe(4700)
})

test('a finished workout shows its pulse with the sets marked', async ({ page }) => {
  const today = await logIn(page)
  // Long enough ago to be no part of the days the next test looks at.
  const date = before(today, 40)
  const begun = Date.parse(`${date}T16:00:00Z`)
  const moment = (minute: number) => new Date(begun + minute * 60_000).toISOString()
  const { items } = (await (await page.request.get('/api/v1/exercises')).json()) as { items: { id: string, namePl: string | null }[] }
  const id = crypto.randomUUID()
  workoutId = id
  await put(page, `/api/v1/workouts/${id}`, {
    rev: 1, date, name: 'Trening A', startedAt: moment(0), finishedAt: moment(40), programId: null, programDayId: null, bodyweightKg: null, note: null,
    exercises: [{
      id: crypto.randomUUID(), exerciseId: items.find(({ namePl }) => namePl)!.id, supersetGroup: null, note: null, prescription: null,
      sets: [8, 13, 18, 23, 28].map(minute => ({ id: crypto.randomUUID(), type: 'working', weightKg: 60, reps: 8, rir: null, durationSec: null, completedAt: moment(minute) }))
    }]
  })
  await page.goto(`/training/workout/${id}`)
  await expect(page.getByRole('heading', { name: 'Trening A' })).toBeVisible()
  const heart = page.getByRole('region', { name: 'Tętno w treningu' })
  await expect(heart).toBeHidden()

  // Up in each set and down after it, with a minute in which the strap lost the pulse.
  const beats = Array.from({ length: 480 }, (_, index) => (index >= 400 && index < 412 ? null : Math.round(108 + 34 * Math.max(0, Math.sin(((index / 12 - 5.5) / 5) * 2 * Math.PI)))))
  await put(page, `/api/v1/workouts/${id}/heart`, { tracker: STRAP, startedAt: moment(0), beats })
  await page.reload()
  await expect(heart.getByText('142/min')).toBeVisible()
  await expect(heart.getByText('WHOOP 5.0')).toBeVisible()
  await expect(heart.getByText('Zakończona seria')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/workout-heart.png', fullPage: true })

  // Nothing says yet what this person's resting and highest pulse are, so the workout has no load.
  // The page about the pulse says what is missing.
  await expect(heart.getByText('Pokażemy je, gdy będzie znane Twoje tętno spoczynkowe i najwyższe.')).toBeVisible()
  await heart.getByRole('link', { name: 'Zobacz, czego brakuje' }).click()
  await expect(page).toHaveURL(/\/mind\/signals$/)
  await expect(page.getByRole('region', { name: 'Obciążenie' })).toBeVisible()
})

test('the load of a day stands next to what is usual for the person, once its basis is known', async ({ page }) => {
  const today = await logIn(page)
  const ago = (days: number) => before(today, days)
  const openDay = async (date: string) => {
    await page.goto('/mind/signals')
    await page.getByLabel('Przejdź do dnia').fill(date)
  }
  const load = page.getByRole('region', { name: 'Obciążenie' })

  // No night has a pulse yet, and the profile has neither a date of birth nor a highest pulse.
  await openDay(ago(1))
  await expect(load.getByText('Tej liczby nie da się jeszcze policzyć.')).toBeVisible()
  await expect(load.getByText(/^Nie znamy Twojego tętna spoczynkowego\. .* co najmniej 3 nocy z tętnem/)).toBeVisible()
  await expect(load.getByText(/^Nie znamy Twojego najwyższego tętna\./)).toBeVisible()
  await expect(load.getByRole('img')).toBeHidden()
  await page.screenshot({ path: 'test-results/screens/load-missing.png', fullPage: true })

  await load.getByRole('link', { name: 'Otwórz profil' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await page.getByLabel('Data urodzenia').fill('1990-06-15')
  await page.getByRole('button', { name: 'Zapisz' }).click()
  await expect(page.getByText('Zapisano profil.', { exact: true })).toBeVisible()
  await openDay(ago(1))
  await expect(load.getByText(/^Nie znamy Twojego tętna spoczynkowego\./)).toBeVisible()
  await expect(load.getByText(/^Nie znamy Twojego najwyższego tętna\./)).toBeHidden()

  // Nights with a resting pulse of 50, and a month of days with the strap, one of them missing and one cut short.
  const nights = Array.from({ length: 69 }, (_, index) => ({ date: ago(index + 2), startedAt: `${ago(index + 3)}T21:40:00Z`, endedAt: `${ago(index + 2)}T05:40:00Z`, asleepMin: 430, restingHr: 50 }))
  await put(page, '/api/v1/nights', { tracker: EDGE, nights })
  const days = Array.from({ length: 30 }, (_, index) => index + 1).filter(day => day !== 20)
  await put(page, '/api/v1/heart', { tracker: STRAP, days: days.map(day => effortOn(ago(day), day)) })

  // The highest pulse comes from the age until the person gives their own, and the card says which it is.
  await openDay(ago(1))
  await expect(load.getByText(/Najwyższe wyliczamy z wieku, bo w profilu nie ma Twojego własnego\./)).toBeVisible()
  await expect(load.getByText('W profilu nie ma płci, więc każda minuta liczy się tak jak u mężczyzn.')).toBeVisible()
  await load.getByRole('link', { name: 'Otwórz profil' }).click()
  await page.getByLabel('Najwyższe tętno').fill('174')
  await page.getByRole('button', { name: 'Zapisz' }).click()
  await expect(page.getByText('Zapisano profil.', { exact: true })).toBeVisible()

  // Yesterday: an hour stirred up, an hour of walking, ten minutes of running and five near the highest pulse.
  await openDay(ago(1))
  await expect(load.getByText('Suma z tętna, zanim trafi na skalę: 144')).toBeVisible()
  await expect(load.getByRole('img', { name: 'Tego dnia: 11,1 na 21, umiarkowane' })).toBeVisible()
  await expect(load.getByText('7,1–13,4 na 21', { exact: true })).toBeVisible()
  await expect(load.getByRole('img', { name: /^Minuty w strefach wysiłku/ })).toHaveAccessibleName('Minuty w strefach wysiłku: Lekki 60 min, Umiarkowany 60 min, Intensywny 10 min, Blisko maksimum 5 min')
  await expect(load.getByRole('listitem').filter({ hasText: 'Blisko maksimum' })).toHaveText(/5 min$/)
  // Of the three weeks before the last seven days, one day has no pulse and one was cut short.
  await expect(load.getByText('Ostatnie 7 dni: średnio 11,4 na dzień, z 7 pełnych dni. Trzy tygodnie przed nimi: średnio 10,7 na dzień, z 19 pełnych dni.')).toBeVisible()
  await expect(load.getByText(/tętna spoczynkowego \(50\/min\) do najwyższego \(174\/min\)\. .* Najwyższe jest z Twojego profilu\./)).toBeVisible()

  // Thirty days as bars, the day cut short among them, and the same as a table.
  const chart = load.getByRole('img', { name: /^Obciążenie dzień po dniu, od / })
  await expect(load.getByText('Niepełny dzień: mniej niż 10 godzin pomiaru poza nocą')).toBeVisible()
  await chart.hover()
  await expect(load.getByText(/^Zmierzono poza nocą: \d+ h/)).toBeVisible()
  await expect(load.getByText(/^\d+,\d na 21$/)).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/load.png', fullPage: true })
  await load.getByRole('button', { name: 'Pokaż jako tabelę' }).click()
  await expect(load.getByRole('row')).toHaveCount(1 + days.length)
  await expect(load.getByRole('row', { name: new RegExp(`^${dayText(ago(1), ago(1))} 11,1 umiarkowane \\d+ h$`) })).toBeVisible()
  await expect(load.getByRole('row', { name: new RegExp(`^${dayText(ago(SHORT_DAY), ago(1))} 9,5 lekkie 6 h, niepełny dzień$`) })).toBeVisible()
  await expect(load.getByRole('row', { name: new RegExp(`^${dayText(ago(20), ago(1))} `) })).toBeHidden()

  await load.getByText('Na ile ufać tym liczbom').click()
  await expect(load.getByText(/Dowody dla liczby z całego dnia są słabe\.$/)).toBeVisible()
  await expect(load.getByText(/^Skala 0–21 jest nasza\./)).toBeVisible()
  await expect(load.getByRole('link', { name: /Banister E\.W\./ })).toHaveAttribute('href', 'https://doi.org/10.2114/ahs1983.11.345')
  await expect(load.getByRole('link', { name: /Zhang Y\./ })).toHaveAttribute('href', 'https://doi.org/10.1080/02640414.2020.1767348')

  // A day cut short has its number as it is, and the card says how long it was measured.
  await openDay(ago(SHORT_DAY))
  await expect(load.getByText('Suma z tętna, zanim trafi na skalę: 114')).toBeVisible()
  await expect(load.getByRole('img', { name: 'Tego dnia: 9,5 na 21, lekkie' })).toBeVisible()
  await expect(load.getByText('Niepełny dzień: tętno było mierzone przez 6 h poza nocą, a pełny dzień liczymy od 10 godzin. Niczego nie doliczamy.')).toBeVisible()

  // Six whole days before it are not enough to say what is usual, nor for the weeks before to stand next to its week.
  await openDay(ago(24))
  await expect(load.getByText('Suma z tętna, zanim trafi na skalę: 78')).toBeVisible()
  await expect(load.getByRole('img', { name: 'Tego dnia: 7,1 na 21, lekkie' })).toBeVisible()
  await expect(load.getByText('Co jest u Ciebie zwykłe, pokażemy, gdy zbierze się 10 pełnych dni z 4 tygodni. Potrzeba jeszcze 4.')).toBeVisible()
  await expect(load.getByText('Ostatnie 7 dni: średnio 10,4 na dzień, z 7 pełnych dni. Trzy tygodnie przed nimi pokażemy obok, gdy będzie w nich co najmniej 10 pełnych dni.')).toBeVisible()

  // Today nothing has measured the pulse, and the days before are still there.
  await openDay(today)
  await expect(load.getByText('Tego dnia nic nie mierzyło tętna.')).toBeVisible()
  await expect(chart).toBeVisible()

  // The workout of the test before this one now has a load too, from its own pulse.
  await page.goto(`/training/workout/${workoutId}`)
  const heart = page.getByRole('region', { name: 'Tętno w treningu' })
  await expect(heart.getByText('Obciążenie treningu')).toBeVisible()
  await expect(heart.getByText('Suma z tętna, zanim trafi na skalę: 67')).toBeVisible()
  await expect(heart.getByText('6,2 na 21', { exact: true })).toBeVisible()
  await expect(heart.getByRole('img', { name: /^Minuty w strefach wysiłku/ })).toHaveAccessibleName('Minuty w strefach wysiłku: Lekki 0 min, Umiarkowany 25 min, Intensywny 14 min, Blisko maksimum 0 min')
  await expect(heart.getByRole('link', { name: 'Przegląd 44 badań' })).toHaveAttribute('href', 'https://doi.org/10.1080/02640414.2020.1767348')
  await page.screenshot({ path: 'test-results/screens/workout-load.png', fullPage: true })

  await page.emulateMedia({ colorScheme: 'dark' })
  await openDay(ago(1))
  await expect(load.getByText('Suma z tętna, zanim trafi na skalę: 144')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/load-dark.png', fullPage: true })
})
