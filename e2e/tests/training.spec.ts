/**
 * Training: a plan put together by hand, a workout logged set by set, the next one suggested from
 * the last and finished without a connection, a record, both workouts in the calendar of the plan,
 * an exercise of one's own with a photograph, and body weight. Runs after plan.spec.ts, as the
 * account first-day.spec.ts set up.
 */
import { type Locator, type Page, confirmed, expect, test } from './fixtures'

const OWNER = { email: 'ala@example.test', password: 'correct horse battery staple' }
const SQUAT = 'Przysiad ze sztangą na plecach'
const BENCH = 'Wyciskanie sztangi na ławce poziomej'
const PLANK = 'Deska (plank)'

async function logIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(OWNER.email)
  await page.getByLabel('Hasło').fill(OWNER.password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/$/)
}

/** Types a set of the squat and ticks it off. */
async function doSquatSet(page: Page, n: number, kg: string, reps: string) {
  await page.getByLabel(`Ciężar, seria ${n}: ${SQUAT}`).fill(kg)
  await page.getByLabel(`Powtórzenia, seria ${n}: ${SQUAT}`).fill(reps)
  await page.getByRole('button', { name: `Zalicz serię ${n}: ${SQUAT}` }).click()
  await expect(page.getByRole('button', { name: `Cofnij serię ${n}: ${SQUAT}` })).toBeVisible()
}

/** Adds an exercise to a day of the plan being written, found by a few words of its name. */
async function addToPlan(page: Page, day: number, words: string, name: string) {
  await page.getByRole('button', { name: 'Dodaj ćwiczenie' }).nth(day).click()
  const picker = page.getByRole('dialog', { name: 'Wybierz ćwiczenie' })
  await picker.getByLabel('Szukaj ćwiczenia').fill(words)
  // By its whole name: a squat on the back can be a deep one too, and a deadlift can be one with dumbbells.
  await picker.getByRole('button').filter({ has: page.getByText(name, { exact: true }) }).click()
  await expect(picker).toBeHidden()
}

/** Changes the numbers of an exercise of the plan being written. */
async function setNumbers(page: Page, name: string, numbers: Record<string, string>, rest: string) {
  await page.getByRole('button', { name: `Zmień ustawienia: ${name}` }).click()
  const editor = page.getByRole('dialog', { name })
  for (const [label, value] of Object.entries(numbers)) {
    await editor.getByLabel(label).fill(value)
    await editor.getByLabel(label).blur()
  }
  await editor.getByLabel('Przerwa').click()
  await page.getByRole('option', { name: rest, exact: true }).click()
  return editor
}

/** A photograph to choose, drawn in the page: a machine with a seat and two handles. */
async function photograph(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 1200
    const pen = canvas.getContext('2d')!
    const box = (color: string, x: number, y: number, width: number, height: number) => {
      pen.fillStyle = color
      pen.fillRect(x, y, width, height)
    }
    box('#d8d3c8', 0, 0, 1600, 900)
    box('#8c8a86', 0, 900, 1600, 300)
    box('#33383d', 420, 180, 70, 800)
    box('#33383d', 420, 930, 760, 60)
    box('#a3262a', 700, 640, 320, 80)
    box('#33383d', 830, 720, 60, 220)
    box('#33383d', 490, 380, 420, 40)
    box('#1b1d1f', 880, 340, 40, 130)
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]!
  })
  return { name: 'maszyna.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') }
}

/** Whether a picture is really there, not only its frame. */
const drawn = (picture: Locator) => expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)

test.describe.configure({ mode: 'serial' })

test('a plan put together by hand becomes the one workouts are offered from', async ({ page }) => {
  await logIn(page)
  await page.getByRole('link', { name: 'Trening', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Nie masz jeszcze planu' })).toBeVisible()

  // Nothing is ready-made: the plans are the person's own, and there are none.
  await page.getByRole('link', { name: 'Plany' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Plany treningowe' })).toBeVisible()
  await expect(page.getByText('Nie ma jeszcze żadnego planu.')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/training-plans.png', fullPage: true })
  await page.getByRole('link', { name: 'Nowy plan' }).click()

  // An empty plan is not a plan, and the form says what is missing.
  await page.getByRole('button', { name: 'Dodaj plan' }).click()
  await expect(page.getByText('Podaj nazwę planu.')).toBeVisible()
  await page.getByLabel('Nazwa planu').fill('Całe ciało 3× w tygodniu')
  await page.getByRole('button', { name: 'Dodaj plan' }).click()
  await expect(page.getByText('Każdy dzień potrzebuje przynajmniej jednego ćwiczenia.')).toBeVisible()

  await page.getByLabel('Dzień 1').fill('Trening A')
  await addToPlan(page, 0, 'przysiad plecach', SQUAT)
  await expect(page.getByText('3 × 8–12 · przerwa 2:00 · +2,5 kg')).toBeVisible()
  const editor = await setNumbers(page, SQUAT, { 'Powt. od': '5', 'Powt. do': '8' }, '3:00')
  await page.screenshot({ path: 'test-results/screens/training-plan-exercise.png' })
  await editor.getByRole('button', { name: 'Gotowe' }).click()
  await expect(page.getByText('3 × 5–8 · przerwa 3:00 · +2,5 kg')).toBeVisible()
  await addToPlan(page, 0, 'wyciskanie ławka poziomej', BENCH)
  await (await setNumbers(page, BENCH, { 'Powt. od': '5', 'Powt. do': '8' }, '3:00')).getByRole('button', { name: 'Gotowe' }).click()
  // An exercise tracked by time starts with seconds instead of reps, and has no load to add.
  await addToPlan(page, 0, 'deska plank', PLANK)
  await (await setNumbers(page, PLANK, { 'Sekundy od': '30', 'Sekundy do': '60' }, '1:30')).getByRole('button', { name: 'Gotowe' }).click()
  await expect(page.getByText('3 × 30–60 s · przerwa 1:30')).toBeVisible()

  await page.getByRole('button', { name: 'Dodaj dzień' }).click()
  await page.getByLabel('Dzień 2').fill('Trening B')
  await addToPlan(page, 1, 'martwy rumuński', 'Martwy ciąg rumuński')
  await page.screenshot({ path: 'test-results/screens/training-plan-form.png', fullPage: true })

  await page.getByRole('button', { name: 'Dodaj plan' }).click()
  await expect(page).toHaveURL(/\/training$/)
  await expect(page.getByText('Następny trening · Całe ciało 3× w tygodniu')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Trening A' })).toBeVisible()
  await expect(page.getByText(`${SQUAT} · ${BENCH} · ${PLANK}`)).toBeVisible()
})

test('a workout is logged set by set and earns its points when it is finished', async ({ page }) => {
  await logIn(page)
  await page.getByRole('link', { name: 'Trening', exact: true }).click()
  await page.getByRole('button', { name: 'Zacznij' }).click()
  await expect(page).toHaveURL(/\/training\/workout\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Trening A' })).toBeVisible()

  // Nothing to go by the first time: the plan's range is the guide.
  await expect(page.getByText('Pierwszy raz: dobierz ciężar, z którym zrobisz 5–8 powtórzeń.').first()).toBeVisible()
  // A timed exercise is guided by its range of seconds.
  await expect(page.getByText('Cel: 30–60 s w każdej serii.')).toBeVisible()

  // A set without a load cannot be ticked off; the app says what is missing.
  await page.getByRole('button', { name: `Zalicz serię 1: ${SQUAT}` }).click()
  await expect(page.getByText('Wpisz ciężar i powtórzenia, żeby zaliczyć serię. Bez obciążenia wpisz 0.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: `Cofnij serię 1: ${SQUAT}` })).toHaveCount(0)

  await doSquatSet(page, 1, '60', '8')
  // The rest starts by itself, with the time the plan gives this exercise.
  const rest = page.getByRole('timer', { name: 'Przerwa' })
  await expect(rest).toContainText(/2:5\d/)
  await page.screenshot({ path: 'test-results/screens/workout.png', fullPage: true })

  // How was it done? A look over the workout: the rest goes on in sight, and what is typed stays.
  await page.getByLabel(`Ciężar, seria 2: ${SQUAT}`).fill('60,0')
  await page.getByRole('button', { name: `Jak wykonać: ${SQUAT}` }).click()
  const look = page.getByRole('dialog', { name: SQUAT })
  await expect(look.getByText('Odepchnij podłogę i wróć do góry.')).toBeVisible()
  await drawn(look.getByRole('img', { name: `${SQUAT}: Początek` }))
  await expect(look.getByRole('region', { name: 'Jakie mięśnie pracują' })).toBeVisible()
  await expect(look.getByRole('timer', { name: 'Przerwa' })).toContainText(/2:\d\d/)
  await page.screenshot({ path: 'test-results/screens/workout-preview.png' })
  await look.getByRole('button', { name: 'Zamknij' }).click()
  await expect(look).toBeHidden()
  await expect(page.getByLabel(`Ciężar, seria 2: ${SQUAT}`)).toHaveValue('60')
  await expect(rest).toBeVisible()
  await rest.getByRole('button', { name: 'Pomiń' }).click()
  await expect(rest).toBeHidden()

  // A comma works as the decimal separator; the next sets are typed the same way.
  await doSquatSet(page, 2, '60,0', '8')
  await page.getByRole('timer', { name: 'Przerwa' }).getByRole('button', { name: 'Pomiń' }).click()
  await doSquatSet(page, 3, '60', '8')

  // A timed set has a clock of its own: time to get into position, the goal the plan asks for, and
  // stopped earlier it is written down as long as it really was. It is taken back afterwards.
  await page.getByRole('button', { name: `Włącz minutnik, seria 1: ${PLANK}` }).click()
  const clock = page.getByRole('timer', { name: 'Minutnik' })
  await expect(clock).toContainText('Przygotuj się')
  await expect(clock).toContainText(PLANK, { timeout: 10_000 })
  await expect(clock).toContainText(/0:2[0-8]/)
  await page.screenshot({ path: 'test-results/screens/workout-clock.png' })
  await page.getByRole('button', { name: `Zatrzymaj minutnik, seria 1: ${PLANK}` }).click()
  await expect(clock).toBeHidden()
  await expect(page.getByLabel(`Sekundy, seria 1: ${PLANK}`)).toHaveValue(/^\d$/)
  // The rest after it is the one the plan gives it.
  await expect(page.getByRole('timer', { name: 'Przerwa' })).toContainText(/1:[12]\d/)
  // One second is a goal too, and a set that reaches its goal ends by itself.
  await page.getByLabel(`Sekundy, seria 2: ${PLANK}`).fill('1')
  await page.getByLabel(`Sekundy, seria 2: ${PLANK}`).blur()
  await page.getByRole('button', { name: `Włącz minutnik, seria 2: ${PLANK}` }).click()
  await expect(page.getByRole('timer', { name: 'Przerwa' })).toBeHidden()
  await expect(page.getByRole('button', { name: `Cofnij serię 2: ${PLANK}` })).toBeVisible({ timeout: 10_000 })
  await page.getByRole('timer', { name: 'Przerwa' }).getByRole('button', { name: 'Pomiń' }).click()
  for (const n of [1, 2]) {
    await page.getByRole('button', { name: `Cofnij serię ${n}: ${PLANK}` }).click()
    await expect(page.getByRole('button', { name: `Zalicz serię ${n}: ${PLANK}` })).toBeVisible()
  }

  // A reload in the middle of a workout loses nothing: it lives on the device and on the server.
  await page.reload()
  await expect(page.getByLabel(`Ciężar, seria 2: ${SQUAT}`)).toHaveValue('60')
  await expect(page.getByRole('button', { name: `Cofnij serię 3: ${SQUAT}` })).toBeVisible()

  await page.getByRole('button', { name: 'Zakończ', exact: true }).click()
  // The other exercises of the day were not done; the app asks before leaving them out.
  const confirm = page.getByRole('dialog', { name: 'Zakończyć trening?' })
  await expect(confirm).toContainText('nie trafi do historii')
  await confirm.getByRole('button', { name: 'Zakończ trening' }).click()

  const summary = page.getByRole('dialog', { name: 'Trening zapisany' })
  await expect(summary).toContainText('1440')
  await expect(summary).toContainText('+30 XP za ukończony trening')
  // The first session is the starting point, not a record.
  await expect(summary).not.toContainText('rekord')
  await page.screenshot({ path: 'test-results/screens/workout-summary.png' })
  await summary.getByRole('button', { name: 'Gotowe' }).click()

  await expect(page).toHaveURL(/\/training$/)
  await expect(page.getByText('serie: 3 · 1440 kg')).toBeVisible()
  // The plan moves on to its next day.
  await expect(page.getByRole('heading', { name: 'Trening B' })).toBeVisible()
  await expect(page.getByText('1 trening · 3 ciężkie serie')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/training.png', fullPage: true })
})

test('the next workout builds on the last one, works without a connection and names the record', async ({ page, context }) => {
  await logIn(page)
  await page.getByRole('link', { name: 'Trening', exact: true }).click()
  // The same day of the plan again, to meet the squat a second time.
  await page.getByRole('button', { name: 'Trening A', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Trening A' })).toBeVisible()

  // Every set reached the top of the range last time, so the suggestion is more load.
  await expect(page.getByText(/Ostatnio \(.+\): 60 kg × 8, 8, 8/)).toBeVisible()
  await expect(page.getByText('Dziś: 62,5 kg × 5 powt. Ostatnio każda seria doszła do 8, więc ciężar idzie w górę.')).toBeVisible()
  await expect(page.getByLabel(`Ciężar, seria 1: ${SQUAT}`)).toHaveAttribute('placeholder', '62,5')

  // In the gym the connection goes. Ticking a set with empty fields takes the suggested numbers.
  await context.setOffline(true)
  await page.getByRole('button', { name: `Zalicz serię 1: ${SQUAT}` }).click()
  await expect(page.getByLabel(`Ciężar, seria 1: ${SQUAT}`)).toHaveValue('62,5')
  await expect(page.getByLabel(`Powtórzenia, seria 1: ${SQUAT}`)).toHaveValue('5')
  await expect(page.getByText(/czeka na połączenie/).first()).toBeVisible()

  await page.getByRole('button', { name: 'Zakończ', exact: true }).click()
  await page.getByRole('dialog', { name: 'Zakończyć trening?' }).getByRole('button', { name: 'Zakończ trening' }).click()

  // The record is told on the device, from what it kept of the last workout.
  const summary = page.getByRole('dialog', { name: 'Trening zapisany' })
  await expect(summary).toContainText('Nowy rekord')
  await expect(summary).toContainText(`${SQUAT} · największy ciężar: 62,5 kg (było 60 kg)`)
  await expect(summary).toContainText('Trening czeka na połączenie. Wyśle się sam.')

  await context.setOffline(false)
  await summary.getByRole('button', { name: 'Gotowe' }).click()
  await expect(page).toHaveURL(/\/training$/)
  await expect(page.getByText(/czeka na połączenie/)).toBeHidden({ timeout: 15_000 })

  // The server has both workouts, and counts both in the week.
  await page.reload()
  await expect(page.getByText('2 treningi · 4 ciężkie serie')).toBeVisible()
  await expect(page.getByText('serie: 1 · 313 kg')).toBeVisible()

  // The first screen knows about today's training too.
  await page.getByRole('link', { name: 'Dziś', exact: true }).click()
  await expect(page.getByText('Zrobione dziś: Trening A')).toBeVisible()
})

test('the calendar of the plan shows the workouts of the day', async ({ page }) => {
  await logIn(page)
  await page.goto('/plan/calendar')

  // Today is chosen to begin with. The mark under its number is said in words as well.
  await expect(page.locator('[aria-current="date"]')).toHaveAccessibleName(/[:,] trening$/)
  const workouts = page.getByRole('link', { name: /Trening A.*Trening zrobiony/ })
  await expect(workouts).toHaveCount(2)
  await expect(workouts.first()).toHaveAttribute('href', /^\/training\/workout\/[0-9a-f-]{36}$/)
  await page.screenshot({ path: 'test-results/screens/plan-calendar-training.png', fullPage: true })
})

test('an exercise shows its bests and sessions, and the catalogue is searched without Polish letters', async ({ page }) => {
  await logIn(page)
  await page.goto('/training/exercises')
  await page.getByLabel('Szukaj ćwiczenia').fill('przysiad plecach')
  await page.getByRole('link', { name: new RegExp(SQUAT) }).click()

  await expect(page.getByRole('heading', { level: 1, name: SQUAT })).toBeVisible()
  await expect(page.getByText('Barbell Squat · Czworogłowe uda · Sztanga')).toBeVisible()
  // How it is done: where it starts and ends, drawn and described, and who drew it.
  for (const moment of ['Początek', 'Koniec ruchu']) {
    const drawing = page.getByRole('img', { name: `${SQUAT}: ${moment}` })
    await expect(drawing).toBeVisible()
    await expect.poll(() => drawing.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(440)
  }
  await expect(page.getByText('Odepchnij podłogę i wróć do góry.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'CC BY-SA 4.0' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Szukaj filmu na YouTube' })).toHaveAttribute('href', /search_query=Barbell%20Squat/)
  // Which muscles work, and which only help.
  const muscles = page.getByRole('region', { name: 'Jakie mięśnie pracują' })
  await expect(muscles.getByRole('listitem').filter({ hasText: 'Czworogłowe uda' })).toContainText('główna praca')
  await expect(muscles.getByRole('listitem').filter({ hasText: 'Pośladki' })).toContainText('pomaga')
  await muscles.getByText('Dlaczego bez procentów?').click()
  await expect(muscles.getByRole('link', { name: /Vigotsky/ })).toBeVisible()
  await muscles.getByText('Dlaczego bez procentów?').click()
  await expect(page.getByRole('heading', { name: 'Najlepsze wyniki' })).toBeVisible()
  // Heaviest load 62.5 kg; best estimate from 60 kg x 8.
  await expect(page.getByText('62,5 kg', { exact: true })).toBeVisible()
  await expect(page.getByText('76 kg', { exact: true })).toBeVisible()
  await expect(page.getByText('60 kg × 8, 8, 8')).toBeVisible()
  await expect(page.getByText('62,5 kg × 5')).toBeVisible()
  // Both sessions were today: one day is a point, and a chart needs at least two.
  await expect(page.getByRole('img', { name: /Szacowany 1RM w czasie/ })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/screens/exercise.png', fullPage: true })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: 'test-results/screens/exercise-dark.png', fullPage: true })
  await page.emulateMedia({ colorScheme: null })

  // Looked for by its kind: stretches apart from rolling, and neither among the lifts.
  await page.goto('/training/exercises')
  await page.getByLabel('Szukaj ćwiczenia').fill('łydki')
  const kinds = page.getByRole('group', { name: 'Rodzaj ćwiczenia' })
  const calf = page.getByRole('link', { name: /łyd/i })
  await kinds.getByRole('button', { name: 'Rolowanie' }).click()
  await expect(calf.first()).toContainText('Rolowanie · Łydki')
  await kinds.getByRole('button', { name: 'Rozciąganie i mobilność' }).click()
  await expect(calf.first()).toContainText('Rozciąganie i mobilność · Łydki')
  await expect(calf.filter({ hasText: 'Rolowanie ·' })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/screens/exercises-kind.png' })
  await kinds.getByRole('button', { name: 'Rozciąganie i mobilność' }).click()
  await expect(kinds.getByRole('button', { pressed: true })).toHaveCount(0)

  // And by the place: a group of muscles, a muscle, or a part of one, which its page shows on the body.
  await page.getByLabel('Szukaj ćwiczenia').fill('wyciskanie sztangi')
  const place = page.getByRole('combobox', { name: 'Partia' })
  const choose = async (name: string) => {
    await place.click()
    await page.getByRole('option', { name, exact: true }).click()
    await expect(place).toHaveText(name)
  }
  const flat = page.getByRole('link', { name: new RegExp(BENCH) })
  const incline = page.getByRole('link', { name: /Wyciskanie sztangi na ławce skośnej/ })
  await choose('Klatka piersiowa')
  await expect(flat).toContainText('Siłowe · Środkowa klatka · Sztanga')
  await expect(incline.first()).toBeVisible()
  await place.click()
  await expect(page.getByRole('option', { name: 'Tył barków' })).toBeAttached()
  await page.screenshot({ path: 'test-results/screens/exercises-places.png' })
  await page.keyboard.press('Escape')
  await choose('Górna klatka')
  await expect(incline.first()).toContainText('Górna klatka')
  await expect(flat).toHaveCount(0)
  await choose('Nogi i pośladki')
  await expect(incline).toHaveCount(0)
  await choose('Górna klatka')
  await incline.first().click()
  const parts = page.getByRole('region', { name: 'Jakie mięśnie pracują' })
  await expect(parts.getByRole('listitem').filter({ hasText: 'Klatka piersiowa' })).toContainText('Górna klatka')
  await expect(parts.getByRole('listitem').filter({ hasText: 'Barki' })).toContainText('Przód barków')
  await expect(parts.getByText('Mocniejszy kolor to część mięśnia')).toBeVisible()
  await parts.scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/screens/exercise-parts.png', fullPage: true })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: 'test-results/screens/exercise-parts-dark.png', fullPage: true })
  await page.emulateMedia({ colorScheme: null })

  // An exercise of one's own, for the machine no catalogue knows.
  await page.goto('/training/exercises')
  await page.getByLabel('Szukaj ćwiczenia').fill('sciaganie drazka')
  await expect(page.getByRole('link', { name: /Ściąganie drążka wyciągu górnego szerokim chwytem/ })).toBeVisible()
  await page.getByLabel('Szukaj ćwiczenia').fill('Maszyna Hammer na plecy')
  await expect(page.getByText('Nic nie pasuje.')).toBeVisible()
  await page.getByRole('button', { name: 'Własne ćwiczenie' }).click()
  const form = page.getByRole('dialog', { name: 'Własne ćwiczenie' })
  await expect(form.getByLabel('Nazwa')).toHaveValue('Maszyna Hammer na plecy')
  await form.getByRole('button', { name: 'Środek pleców' }).click()
  await form.getByRole('button', { name: 'Dodaj ćwiczenie' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Maszyna Hammer na plecy' })).toBeVisible()
  await expect(page.getByText('To ćwiczenie nie ma jeszcze żadnej zapisanej sesji.')).toBeVisible()
  // Nobody has described it yet, and only its owner can.
  await expect(page.getByText('Nie ma tu jeszcze opisu.')).toBeVisible()
  await page.getByRole('button', { name: 'Dodaj opis' }).click()
  // The form is long, and starts at what is asked for.
  await expect(page.getByRole('dialog', { name: 'Zmień' }).getByLabel('Jak je wykonać')).toBeInViewport()
  await expect(page.getByRole('dialog', { name: 'Zmień' }).getByLabel('Nazwa')).not.toBeInViewport()
  await page.screenshot({ path: 'test-results/screens/exercise-describe.png' })

  // A hold has one drawing; an exercise nobody has described yet says so and still leads to a film.
  await page.goto('/training/exercises')
  await page.getByLabel('Szukaj ćwiczenia').fill('deska plank')
  await page.getByRole('link', { name: /Deska \(plank\)/ }).click()
  await expect(page.getByRole('img', { name: 'Deska (plank): Pozycja' })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/exercise-guide.png', fullPage: true })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: 'test-results/screens/exercise-guide-dark.png', fullPage: true })
  await page.emulateMedia({ colorScheme: null })
  await page.goto('/training/exercises')
  await page.getByLabel('Szukaj ćwiczenia').fill('90/90 Hamstring')
  await page.getByRole('link', { name: /90\/90 Hamstring/ }).click()
  await expect(page.getByText('Tego ćwiczenia jeszcze nie opisaliśmy.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Jakie mięśnie rozciągasz' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Szukaj filmu na YouTube' })).toBeVisible()
})

test('an exercise of one\'s own has a photograph, steps and a film, also in the middle of a workout', async ({ page, context }) => {
  await logIn(page)
  const own = 'Wiosłowanie na maszynie w siadzie'
  await page.goto('/training/exercises')
  await page.getByRole('button', { name: 'Własne ćwiczenie' }).click()
  const form = page.getByRole('dialog', { name: 'Własne ćwiczenie' })
  await form.getByLabel('Nazwa').fill(own)
  // Saved while the photograph is on its way, the exercise would be left without it.
  let arrive = () => {}
  const held = new Promise<void>((resolve) => { arrive = resolve })
  await page.route('**/api/v1/pictures/*', async (route) => {
    await held
    await route.continue()
  }, { times: 1 })
  await form.locator('input[type=file]').setInputFiles(await photograph(page))
  await expect(form.getByText('Wysyłam zdjęcie…')).toBeVisible()
  await expect(form.getByRole('button', { name: 'Dodaj ćwiczenie' })).toBeDisabled()
  arrive()
  await expect(form.getByRole('button', { name: `Zmień zdjęcie: ${own}` })).toBeVisible()
  // Pasted from somewhere, with numbers. A film is one film, not a search or a channel.
  await form.getByLabel('Jak je wykonać').fill('1. Ustaw siedzisko tak, żeby uchwyty były na wysokości brzucha.\n2. Przyciągnij uchwyty i ściągnij łopatki.\n\n3. Wróć powoli, aż ręce będą proste.')
  await form.getByLabel('Film na YouTube').fill('https://www.youtube.com/@kanal')
  await form.getByRole('button', { name: 'Dodaj ćwiczenie' }).click()
  await expect(form.getByText('To nie wygląda na link do filmu na YouTube.')).toBeVisible()
  await expect(form.getByLabel('Film na YouTube')).toBeFocused()
  // Where in the muscle it works most: only the parts of the muscles that work can be said.
  await expect(form.getByRole('button', { name: 'Tył barków' })).toHaveCount(0)
  await form.getByRole('button', { name: 'Dolna klatka' }).click()
  await expect(form.getByRole('button', { name: 'Dolna klatka' })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: 'test-results/screens/exercise-own-form.png' })
  await form.getByLabel('Film na YouTube').fill('https://youtu.be/dQw4w9WgXcQ?si=abcdef&t=43')
  await form.getByRole('button', { name: 'Dodaj ćwiczenie' }).click()

  /** The same on its page and over a workout. */
  const described = async (place: Page | Locator) => {
    await drawn(place.getByRole('img', { name: `Zdjęcie ćwiczenia: ${own}` }))
    await expect(place.getByRole('listitem').filter({ hasText: /^Przyciągnij uchwyty i ściągnij łopatki\.$/ })).toBeVisible()
    await expect(place.getByRole('link', { name: 'Obejrzyj film na YouTube' })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=43s')
    await expect(place.getByRole('link', { name: 'Szukaj filmu na YouTube' })).toHaveCount(0)
  }
  await expect(page.getByRole('heading', { level: 1, name: own })).toBeVisible()
  await described(page)
  await page.screenshot({ path: 'test-results/screens/exercise-own.png', fullPage: true })

  // What was written is there to be changed.
  await page.getByRole('button', { name: 'Zmień', exact: true }).click()
  const editing = page.getByRole('dialog', { name: 'Zmień' })
  await expect(editing.getByLabel('Jak je wykonać')).toHaveValue(/^Ustaw siedzisko .+\nPrzyciągnij .+\nWróć powoli/)
  await expect(editing.getByLabel('Film na YouTube')).toHaveValue('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=43s')
  await expect(editing.getByRole('button', { name: `Usuń zdjęcie: ${own}` })).toBeVisible()
  await expect(editing.getByRole('button', { name: 'Dolna klatka' })).toHaveAttribute('aria-pressed', 'true')
  await editing.getByRole('button', { name: 'Zapisz' }).click()
  await expect(editing).toBeHidden()
  await described(page)

  // In a workout, and in a gym without a signal.
  await page.getByRole('link', { name: 'Trening', exact: true }).click()
  await page.getByRole('button', { name: 'Trening bez planu' }).click()
  await page.getByRole('button', { name: 'Dodaj ćwiczenie' }).click()
  const picker = page.getByRole('dialog', { name: 'Wybierz ćwiczenie' })
  await picker.getByLabel('Szukaj ćwiczenia').fill('wiosłowanie siadzie')
  await picker.getByRole('button', { name: own }).click()
  await page.getByLabel(`Ciężar, seria 1: ${own}`).fill('45')
  await context.setOffline(true)
  await page.getByRole('button', { name: `Jak wykonać: ${own}` }).click()
  const look = page.getByRole('dialog', { name: own })
  await described(look)
  await page.screenshot({ path: 'test-results/screens/workout-preview-own.png' })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: 'test-results/screens/workout-preview-own-dark.png' })
  await page.emulateMedia({ colorScheme: null })
  await look.getByRole('button', { name: 'Zamknij' }).click()
  await expect(page.getByLabel(`Ciężar, seria 1: ${own}`)).toHaveValue('45')
  await context.setOffline(false)

  // Not a workout to keep.
  await page.getByRole('button', { name: 'Więcej opcji treningu' }).click()
  await page.getByRole('menuitem', { name: 'Usuń trening' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Usuń trening' }).click()
  await expect(page).toHaveURL(/\/training$/)
})

test('body weight is kept per day and shown with its trend', async ({ page }) => {
  await logIn(page)
  await page.goto('/training/body')
  await expect(page.getByRole('heading', { level: 1, name: 'Pomiary ciała' })).toBeVisible()
  await expect(page.getByText('Nie ma jeszcze pomiarów.')).toBeVisible()

  const today = await page.getByLabel('Dzień').inputValue()
  /** The row of a value in the list of measurements (the trend above the chart shows numbers too). */
  const entry = (value: string) => page.getByRole('listitem').filter({ hasText: `${value} kg` })
  const before = (days: number) => new Date(Date.parse(`${today}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)

  for (const [days, value] of [[9, '83,2'], [6, '82,6'], [3, '82,9'], [0, '82,1']] as const) {
    await page.getByLabel('Dzień').fill(before(days))
    await page.getByLabel('Wartość (kg)').fill(value)
    await page.getByRole('button', { name: 'Zapisz' }).click()
    await expect(entry(value)).toBeVisible()
  }

  // The trend is smoother than the scale: it has not come all the way down to today's 82.1.
  await expect(page.getByRole('img', { name: /Waga, od/ })).toBeVisible()
  // The rate says over how many days it was measured.
  await expect(page.getByText(/kg na tydzień \(z ostatnich 9 dni\)/)).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/body.png', fullPage: true })

  // The values are on the server, and the latest one is the body weight of the next workout.
  await page.reload()
  await expect(entry('83,2')).toBeVisible()
  // The newest one is first in the list.
  const removed = confirmed(page, 'DELETE', '/api/v1/measurements/')
  await page.getByRole('button', { name: /Usuń pomiar: .*/ }).first().click()
  await expect(entry('82,1')).toHaveCount(0)
  await removed
  await page.reload()
  await expect(entry('82,9')).toBeVisible()
  await expect(entry('82,1')).toHaveCount(0)
})

test('a habit kept by training needs no tick: today\'s workouts already keep it', async ({ page }) => {
  await logIn(page)
  await page.goto('/habits/library')
  const strength = page.getByRole('listitem').filter({ hasText: 'Trening siłowy' }).first()
  await strength.getByRole('link', { name: 'Dodaj' }).click()
  await expect(page).toHaveURL(/\/habits\/new\?template=strength-training$/)

  // The library entry comes set to be kept by a finished workout.
  await expect(page.getByRole('radio', { name: 'Automatycznie, według reguły' })).toBeChecked()
  await expect(page.getByLabel('Co liczyć')).toContainText('Skończone treningi')
  await expect(page.getByText('1 trening dziennie')).toBeVisible()
  await page.getByRole('button', { name: 'Dodaj nawyk' }).click()
  await expect(page).toHaveURL(/\/$/)

  // Two workouts were finished today; nothing has to be ticked.
  const row = page.getByRole('listitem').filter({ hasText: 'Trening siłowy' })
  await expect(row.getByText('Zaliczone automatycznie')).toBeVisible()
  await expect(row.getByRole('button', { name: 'Zaliczone automatycznie: Trening siłowy' })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: 'test-results/screens/today-auto-habit.png', fullPage: true })
})

test('an exercise that stands still says so kindly, and a lighter session is one tap away', async ({ page }) => {
  await logIn(page)
  const { items } = (await (await page.request.get('/api/v1/exercises')).json()) as { items: { id: string, namePl: string | null }[] }
  const exerciseId = items.find(exercise => exercise.namePl === BENCH)!.id

  // Five weeks of the same three sets, the last of them a week ago.
  for (const week of [5, 4, 3, 2, 1]) {
    const at = new Date(Date.now() - week * 7 * 86_400_000).toISOString()
    const response = await page.request.put(`/api/v1/workouts/${crypto.randomUUID()}`, {
      data: {
        rev: 1,
        date: at.slice(0, 10),
        name: 'Trening A',
        startedAt: at,
        finishedAt: at,
        programId: null,
        programDayId: null,
        bodyweightKg: null,
        note: null,
        exercises: [{
          id: crypto.randomUUID(),
          exerciseId,
          supersetGroup: null,
          note: null,
          prescription: null,
          sets: [8, 7, 7].map(reps => ({ id: crypto.randomUUID(), type: 'working', weightKg: 80, reps, rir: null, durationSec: null, completedAt: at }))
        }]
      }
    })
    expect(response.ok()).toBe(true)
  }

  await page.goto(`/training/exercises/${exerciseId}`)
  const card = page.getByRole('region', { name: 'Wynik stoi w miejscu' })
  await expect(card).toContainText('(4 sesje) nie przybyło tu ani ciężaru, ani powtórzeń')
  await card.getByText('Co o tym wiadomo').click()
  await expect(card.getByText(/^Niewiele\./)).toBeVisible()
  await expect(card.getByRole('link', { name: /PeerJ/ })).toHaveAttribute('href', 'https://doi.org/10.7717/peerj.16777')
  await page.screenshot({ path: 'test-results/screens/exercise-stall.png', fullPage: true })

  // In the workout the suggestion stays, and the lighter session is an offer next to it.
  await page.getByRole('link', { name: 'Trening', exact: true }).click()
  await page.getByRole('button', { name: 'Trening A', exact: true }).click()
  await expect(page.getByText('Dziś: 80 kg × 8 powt. w każdej serii.')).toBeVisible()
  await expect(page.getByText(/^Bez kroku naprzód od .+\. Jeśli chcesz, zrób dziś lżej\.$/)).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/workout-stall.png', fullPage: true })
  await page.getByRole('button', { name: /^Lżej dziś: 72,5 kg × \d+$/ }).click()
  await expect(page.getByLabel(`Ciężar, seria 1: ${BENCH}`)).toHaveValue('72,5')
  await expect(page.getByLabel(`Ciężar, seria 3: ${BENCH}`)).toHaveValue('72,5')
  await expect(page.getByRole('button', { name: /^Lżej dziś/ })).toHaveCount(0)

  // Not a workout to keep.
  await page.getByRole('button', { name: 'Więcej opcji treningu' }).click()
  await page.getByRole('menuitem', { name: 'Usuń trening' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Usuń trening' }).click()
  await expect(page).toHaveURL(/\/training$/)
})
