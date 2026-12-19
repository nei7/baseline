/**
 * The plan: a task typed in one line and ticked off on the first screen, an event with an hour,
 * a repeating task and its next round, the calendar and a task added from it, the inbox
 * and tasks of earlier days, an activity rated before and after, a change made without a
 * connection, and a hard day that leaves only the light tasks. Runs after nutrition.spec.ts, as
 * the account first-day.spec.ts set up.
 */
import { type Page, confirmed, expect, test } from './fixtures'

const OWNER = { email: 'ala@example.test', password: 'correct horse battery staple' }

// The days of this story are counted from today, as the person sees it in Warsaw.
const TODAY = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date())
const at = (date: string) => new Date(`${date}T12:00:00Z`)
const plusDays = (days: number) => new Date(at(TODAY).getTime() + days * 86_400_000).toISOString().slice(0, 10)
const TOMORROW = plusDays(1)
const YESTERDAY = plusDays(-1)
const NEXT_WEEK = plusDays(7)
const IN_TWO_WEEKS = plusDays(14)

const dayLabel = (date: string) => new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(at(date))
const weekday = (date: string, length: 'long' | 'short') => new Intl.DateTimeFormat('pl-PL', { weekday: length, timeZone: 'UTC' }).format(at(date))
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

async function logIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(OWNER.email)
  await page.getByLabel('Hasło').fill(OWNER.password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/$/)
}

async function openPlan(page: Page) {
  await logIn(page)
  await page.getByRole('link', { name: 'Plan', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Plan' })).toBeVisible()
}

/** Types a task into the one-line field and sends it. */
async function addQuick(page: Page, title: string) {
  await page.getByLabel('Nowe zadanie').fill(title)
  await page.getByLabel('Nowe zadanie').press('Enter')
}

/** The page, or a part of it: both are searched the same way. */
type Scope = Pick<Page, 'getByRole'>

const section = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const tick = (scope: Scope, title: string) => scope.getByRole('button', { name: `Zrobione: ${title}` })
const untick = (scope: Scope, title: string) => scope.getByRole('button', { name: `Cofnij: ${title}` })
const row = (scope: Scope, title: string) => scope.getByRole('button', { name: `${title}: otwórz` })

/** The button of a day in the grid of the calendar, turning the page when the day is in a later month. */
async function showDay(page: Page, date: string) {
  const day = page.getByRole('button', { name: new RegExp(`^${escaped(dayLabel(date))}`) })
  for (let turns = 0; turns < 2 && (await day.count()) === 0; turns++) await page.getByRole('button', { name: 'Następny miesiąc' }).click()
  await day.click()
  await expect(day).toHaveAttribute('aria-pressed', 'true')
  return day
}

test.describe.configure({ mode: 'serial' })

test('a task typed in one line lands on today, and ticking it off on the first screen earns points', async ({ page }) => {
  await openPlan(page)
  await expect(page.getByText('Na dziś nic nie ma w planie.')).toBeVisible()

  await addQuick(page, 'Zadzwonić do dentysty')
  await expect(section(page, 'Dziś').getByRole('button', { name: 'Zrobione: Zadzwonić do dentysty' })).toBeVisible()
  await expect(page.getByLabel('Nowe zadanie')).toHaveValue('')

  // The first screen shows the plan of the day; a task is ticked off right there.
  await page.getByRole('link', { name: 'Dziś', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Plan na dziś' })).toBeVisible()
  await expect(page.getByText('1 do zrobienia')).toBeVisible()
  await tick(page, 'Zadzwonić do dentysty').click()
  await expect(untick(page, 'Zadzwonić do dentysty')).toBeVisible()
  await expect(page.getByText('+5 XP', { exact: true })).toBeVisible()
  await expect(page.getByText('1 do zrobienia')).toHaveCount(0)

  // Taken back and done again: the task is open, then done, and it is still one task.
  await untick(page, 'Zadzwonić do dentysty').click()
  await expect(page.getByText('1 do zrobienia')).toBeVisible()
  const done = confirmed(page, 'PUT', '/api/v1/planner/items/', `"doneDate":"${TODAY}"`)
  await tick(page, 'Zadzwonić do dentysty').click()
  await expect(untick(page, 'Zadzwonić do dentysty')).toBeVisible()
  await done
  await page.reload()
  await expect(untick(page, 'Zadzwonić do dentysty')).toBeVisible()
})

test('an event has its hour, and a repeating task gets its next round when it is done', async ({ page }) => {
  await openPlan(page)

  await page.getByRole('button', { name: 'Więcej opcji' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Nowe zadanie' })).toBeVisible()
  await dialog.getByRole('radio', { name: 'Wydarzenie' }).click()
  await expect(dialog.getByRole('heading', { name: 'Nowe wydarzenie' })).toBeVisible()
  // What belongs to a task only is not asked of an event.
  await expect(dialog.getByText('Jak ważne')).toHaveCount(0)

  // Without words it is not saved, and the form says what is missing.
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(dialog.getByText('Wpisz, co to jest.')).toBeVisible()

  await dialog.getByLabel('Co', { exact: true }).fill('Wizyta u fizjoterapeuty')
  await expect(dialog.getByText('Wpisz, co to jest.')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Jutro', exact: true }).click()
  await expect(dialog.getByLabel('Dzień')).toHaveValue(TOMORROW)
  await dialog.getByLabel('Godzina').fill('17:00')
  await dialog.getByLabel('Ile to zajmie').click()
  await page.getByRole('option', { name: '45 min', exact: true }).click()
  await page.screenshot({ path: 'test-results/screens/plan-form.png' })
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(dialog).toHaveCount(0)

  await page.getByRole('tab', { name: 'Nadchodzące' }).click()
  const tomorrow = section(page, dayLabel(TOMORROW))
  await expect(row(tomorrow, 'Wizyta u fizjoterapeuty')).toContainText('17:00–17:45')
  // An event is not ticked off.
  await expect(tick(tomorrow, 'Wizyta u fizjoterapeuty')).toHaveCount(0)

  // A task for today that comes back every week, on the weekday it starts on.
  await page.getByRole('tab', { name: 'Dziś' }).click()
  await page.getByRole('button', { name: 'Więcej opcji' }).click()
  await dialog.getByLabel('Co', { exact: true }).fill('Podlać kwiaty')
  await expect(dialog.getByLabel('Dzień')).toHaveValue(TODAY)
  await dialog.getByLabel('Powtarzanie').click()
  await page.getByRole('option', { name: 'Co tydzień', exact: true }).click()
  await expect(dialog.getByRole('button', { name: weekday(TODAY, 'long'), exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.getByText('Kolejne zadanie pojawi się, gdy odhaczysz to. Spóźnione nie mnożą się w kolejce.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()

  const today = section(page, 'Dziś')
  await expect(row(today, 'Podlać kwiaty')).toContainText(`co tydzień: ${weekday(TODAY, 'short')}`)
  await tick(today, 'Podlać kwiaty').click()
  await expect(untick(today, 'Podlać kwiaty')).toBeVisible()

  // Done today, it waits again a week from now.
  await page.getByRole('tab', { name: 'Nadchodzące' }).click()
  await expect(tick(section(page, dayLabel(NEXT_WEEK)), 'Podlać kwiaty')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/plan-upcoming.png', fullPage: true })
})

test('the calendar shows what each day holds and takes a task for the day that is chosen', async ({ page }) => {
  await openPlan(page)
  await page.getByRole('link', { name: 'Kalendarz' }).click()
  await expect(page).toHaveURL(/\/plan\/calendar$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(at(TODAY)))

  // Today is chosen to begin with; both tasks of the day are counted and listed.
  const today = page.getByRole('button', { name: new RegExp(`^${escaped(dayLabel(TODAY))}`) })
  await expect(today).toHaveAttribute('aria-pressed', 'true')
  await expect(today).toHaveAttribute('aria-current', 'date')
  await expect(today).toHaveAccessibleName(`${dayLabel(TODAY)}: 2 rzeczy w planie`)
  await expect(untick(section(page, dayLabel(TODAY)), 'Zadzwonić do dentysty')).toBeVisible()
  await expect(untick(section(page, dayLabel(TODAY)), 'Podlać kwiaty')).toBeVisible()

  // A week from now: the next round of the repeating task.
  const nextWeek = await showDay(page, NEXT_WEEK)
  await expect(nextWeek).toHaveAccessibleName(`${dayLabel(NEXT_WEEK)}: 1 rzecz w planie`)
  await expect(tick(section(page, dayLabel(NEXT_WEEK)), 'Podlać kwiaty')).toBeVisible()

  // Two weeks from now there is nothing yet. A task added from the calendar lands on the day that is chosen.
  const later = await showDay(page, IN_TWO_WEEKS)
  await expect(later).toHaveAccessibleName(dayLabel(IN_TWO_WEEKS))
  const laterDay = section(page, dayLabel(IN_TWO_WEEKS))
  await expect(laterDay.getByText('Na ten dzień nic nie ma w planie.')).toBeVisible()
  await addQuick(page, 'Wybrać zdjęcia do albumu')
  await expect(tick(laterDay, 'Wybrać zdjęcia do albumu')).toBeVisible()
  await expect(later).toHaveAccessibleName(`${dayLabel(IN_TWO_WEEKS)}: 1 rzecz w planie`)
  await page.screenshot({ path: 'test-results/screens/plan-calendar.png', fullPage: true })

  // "Today" leads back, also from another month.
  await page.getByRole('button', { name: 'Następny miesiąc' }).click()
  await page.getByRole('button', { name: 'Dziś', exact: true }).click()
  await expect(today).toHaveAttribute('aria-pressed', 'true')
})

test('a task without a day waits in the inbox, and tasks of earlier days are moved to today in one go', async ({ page }) => {
  await openPlan(page)

  await page.getByRole('tab', { name: 'Skrzynka' }).click()
  await expect(page.getByText('Skrzynka jest pusta. Trafiają tu zadania bez dnia.')).toBeVisible()
  await addQuick(page, 'Kupić żarówki')
  await expect(tick(section(page, 'Skrzynka'), 'Kupić żarówki')).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Skrzynka (1)' })).toBeVisible()

  // From the menu of the task it goes onto today.
  await page.getByRole('button', { name: 'Więcej: Kupić żarówki' }).click()
  await page.getByRole('menuitem', { name: 'Przenieś na dziś' }).click()
  await expect(page.getByText('Skrzynka jest pusta. Trafiają tu zadania bez dnia.')).toBeVisible()
  await page.getByRole('tab', { name: 'Dziś' }).click()
  await expect(tick(section(page, 'Dziś'), 'Kupić żarówki')).toBeVisible()

  // A task of a day that has passed stays visible and is not called late.
  await page.getByRole('button', { name: 'Więcej opcji' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Co', { exact: true }).fill('Oddać książki')
  await dialog.getByLabel('Dzień').fill(YESTERDAY)
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  const earlier = section(page, 'Z wcześniejszych dni')
  // Its day is shown next to it.
  await expect(row(earlier, 'Oddać książki')).toContainText(String(Number(YESTERDAY.slice(8))))
  await expect(earlier.getByText('Czekają, aż znajdzie się na nie czas. Możesz je przenieść albo usunąć.')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/plan-today.png', fullPage: true })

  // The first screen says how many there are, and leads to them.
  await page.getByRole('link', { name: 'Dziś', exact: true }).click()
  await page.getByRole('link', { name: '1 z wcześniejszych dni' }).click()
  await expect(page).toHaveURL(/\/plan$/)
  const moved = confirmed(page, 'PUT', '/api/v1/planner/items/', 'Oddać książki')
  await page.getByRole('button', { name: 'Przenieś wszystkie na dziś' }).click()
  await expect(earlier).toHaveCount(0)
  await expect(tick(section(page, 'Dziś'), 'Oddać książki')).toBeVisible()
  await moved
  await page.reload()
  await expect(tick(section(page, 'Dziś'), 'Oddać książki')).toBeVisible()
  await expect(earlier).toHaveCount(0)
})

test('an activity is rated before and after, and the plan keeps both', async ({ page }) => {
  await openPlan(page)
  await page.getByRole('button', { name: 'Więcej opcji' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Co', { exact: true }).fill('Spacer nad rzeką')
  await dialog.getByRole('switch', { name: 'To coś dla mnie' }).click()
  await dialog.getByLabel('Spodziewana przyjemność').fill('3')
  await expect(dialog.getByText('3 / 10')).toBeVisible()

  // Where the idea comes from is said with its sources, and with what the research does not cover.
  await dialog.getByText('Skąd ten pomysł').click()
  await expect(dialog.getByText(/O osobach w dobrej formie mówią tylko cztery porównania/)).toBeVisible()
  await expect(dialog.getByText('Oceny są tylko Twoją notatką. Aplikacja niczego z nich nie wylicza i niczego nie ocenia.')).toBeVisible()
  await expect(dialog.getByRole('link', { name: /Mazzucchelli T\.G\., Kane R\.T\., Rees C\.S\. \(2010\)/ })).toHaveAttribute('href', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2882847/')
  await page.screenshot({ path: 'test-results/screens/plan-activity.png', fullPage: true })
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(dialog).toHaveCount(0)

  // Ticked off, it asks how it was, starting from what was expected.
  const today = section(page, 'Dziś')
  await tick(today, 'Spacer nad rzeką').click()
  await expect(dialog.getByRole('heading', { name: 'Jak było?' })).toBeVisible()
  await expect(dialog.getByLabel('Przyjemność', { exact: true })).toHaveValue('3')
  await dialog.getByLabel('Przyjemność', { exact: true }).fill('7')
  const rated = confirmed(page, 'PUT', '/api/v1/planner/items/', '"gotPleasure":7')
  await dialog.getByRole('button', { name: 'Zapisz' }).click()
  await expect(dialog).toHaveCount(0)

  await expect(row(today, 'Spacer nad rzeką')).toContainText('przyjemność: spodziewana 3, była 7')
  await rated
  await page.reload()
  await expect(row(section(page, 'Dziś'), 'Spacer nad rzeką')).toContainText('przyjemność: spodziewana 3, była 7')
  await expect(untick(section(page, 'Dziś'), 'Spacer nad rzeką')).toBeVisible()
})

test('the plan is changed without a connection and sent later', async ({ page, context }) => {
  await openPlan(page)
  await expect(tick(section(page, 'Dziś'), 'Kupić żarówki')).toBeVisible()

  await context.setOffline(true)
  await addQuick(page, 'Wynieść śmieci')
  await tick(section(page, 'Dziś'), 'Wynieść śmieci').click()
  await expect(untick(section(page, 'Dziś'), 'Wynieść śmieci')).toBeVisible()
  // Made and done before anything could be sent: one change waits, not two.
  await expect(page.getByText('1 zmiana czeka na połączenie')).toBeVisible()

  await context.setOffline(false)
  await expect(page.getByText('1 zmiana czeka na połączenie')).toHaveCount(0)
  await page.reload()
  await page.getByRole('tab', { name: 'Zrobione' }).click()
  await expect(untick(section(page, dayLabel(TODAY)), 'Wynieść śmieci')).toBeVisible()
  await expect(untick(section(page, dayLabel(TODAY)), 'Zadzwonić do dentysty')).toBeVisible()
})

test('on a hard day the first screen keeps only what takes little energy', async ({ page }) => {
  await openPlan(page)
  await page.getByRole('button', { name: 'Więcej opcji' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Co', { exact: true }).fill('Odpisać na jednego maila')
  await dialog.getByRole('radio', { name: 'Mało' }).click()
  await expect(dialog.getByText('W gorszy dzień ekran „Dziś” zostawia tylko to, co wymaga mało energii.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Dodaj', exact: true }).click()
  await expect(row(section(page, 'Dziś'), 'Odpisać na jednego maila')).toContainText('mało energii')

  await page.getByRole('link', { name: 'Dziś', exact: true }).click()
  await expect(page.getByText('3 do zrobienia')).toBeVisible()
  await expect(tick(page, 'Kupić żarówki')).toBeVisible()

  await page.getByRole('button', { name: 'Dziś jest ciężko' }).click()
  await expect(tick(page, 'Odpisać na jednego maila')).toBeVisible()
  await expect(tick(page, 'Kupić żarówki')).toHaveCount(0)
  await expect(tick(page, 'Oddać książki')).toHaveCount(0)
  await expect(page.getByText('1 do zrobienia')).toBeVisible()
  await expect(page.getByText('2 zadania poczekają na lepszy dzień.')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/today-hard-plan.png', fullPage: true })

  // Back to an ordinary day, everything is there again.
  await page.getByRole('button', { name: 'Zwykły dzień' }).click()
  await expect(tick(page, 'Kupić żarówki')).toBeVisible()
  await expect(page.getByText('2 zadania poczekają na lepszy dzień.')).toHaveCount(0)
})
