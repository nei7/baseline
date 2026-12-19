/**
 * Steps and the pulse, sent the way the phone sends them (apps/mobile) and looked at in the browser.
 * Runs after nights.spec.ts, as the same person: their strap and their phone come on top of what
 * measured their nights there.
 */
import { type Page, expect, test } from './fixtures'

const GUEST = { email: 'ola@example.test', password: 'another long password' }
const STRAP = { id: 'baseline.strap.5AG0000001', name: 'WHOOP 5.0' }
const PHONE = { id: 'baseline.phone.0f1e2d3c', name: 'Telefon' }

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

test.describe.configure({ mode: 'serial' })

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
  await expect(heart.getByText('10:00–11:00')).toBeVisible()
  await expect(heart.getByText('Twój stres w check-inie: 4 na 5')).toBeVisible()
  await expect(heart.getByText('Zwykle w spokoju').first()).toBeVisible()

  const weeks = page.getByRole('region', { name: 'Kroki w ostatnich tygodniach' })
  await expect(weeks.getByText('Każde urządzenie ma swoją linię')).toBeVisible()
  await page.getByText('Na ile ufać tym liczbom').click()
  await expect(page.getByRole('link', { name: /Siepe B\.S\./ })).toHaveAttribute('href', 'https://doi.org/10.1037/abn0001013')
  await heart.getByRole('img').hover()
  await page.screenshot({ path: 'test-results/screens/signals.png', fullPage: true })

  // An ordinary day, with nothing to point out.
  await page.getByRole('button', { name: 'Poprzedni dzień' }).click()
  await expect(heart.getByText('Tego dnia nic nie odbiegało')).toBeVisible()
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
  const date = before(today, 2)
  const begun = Date.parse(`${date}T16:00:00Z`)
  const moment = (minute: number) => new Date(begun + minute * 60_000).toISOString()
  const { items } = (await (await page.request.get('/api/v1/exercises')).json()) as { items: { id: string, namePl: string | null }[] }
  const id = crypto.randomUUID()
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
})
