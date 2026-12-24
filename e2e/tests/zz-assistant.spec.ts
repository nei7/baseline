/**
 * The assistant, with a scripted stand-in for the model: consent, an answer that looks into the
 * plan and proposes tasks, the decision, what the model learns of it, a failure and asking again,
 * the numbers to call in a crisis, a summary, the review of a week on a page of its own and by
 * itself on Monday, and switching it off. Runs last, as the account first-day.spec.ts set up, so
 * that the other stories are told without it.
 */
import { type Page, confirmed, expect, personDay, test } from './fixtures'

const OWNER = { email: 'ala@example.test', password: 'correct horse battery staple' }

async function openAssistant(page: Page) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(OWNER.email)
  await page.getByLabel('Hasło').fill(OWNER.password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.getByRole('link', { name: 'Asystent' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Asystent' })).toBeVisible()
}

async function say(page: Page, text: string) {
  await page.getByLabel('Wiadomość do asystenta').fill(text)
  await page.getByRole('button', { name: 'Wyślij' }).click()
}

const conversation = (page: Page) => page.getByRole('list', { name: 'Rozmowa' })

const before = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)
/** The Monday of the week a day is in. */
const mondayOf = (date: string) => before(date, (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7)
const weekday = (date: string) => new Intl.DateTimeFormat('pl-PL', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))

/** What the server keeps of a week, as far as these stories look into it. */
interface Reviewed {
  sections: { area: string, text: string }[]
  /** The paragraph about the phone and coding, in a week that has numbers of them. */
  time?: string | null
  facts: {
    over: boolean
    habits: { kept: number, expected: number, each: { name: string }[] } | null
    tasks: { done: number } | null
    sleep: { nights: unknown[], usual: object | null } | null
    steps: { perDay: number } | null
    before: { steps: { perDay: number } | null } | null
    time?: { screen: { days: number } | null, coding: object | null } | null
  }
}
const reviewOf = async (page: Page, monday: string) => (await (await page.request.get(`/api/v1/assistant/weeks/${monday}`)).json()) as Reviewed

test.describe.configure({ mode: 'serial' })

test('nothing is sent before the person agrees, part by part', async ({ page }) => {
  await openAssistant(page)
  await expect(page.getByRole('heading', { name: 'Zanim zaczniesz' })).toBeVisible()
  await expect(page.getByLabel('Wiadomość do asystenta')).toHaveCount(0)
  // Mood and the journal wait for a decision of their own.
  await expect(page.getByRole('switch', { name: 'Plan' })).toBeChecked()
  await expect(page.getByRole('switch', { name: 'Samopoczucie' })).not.toBeChecked()
  await expect(page.getByRole('switch', { name: 'Dziennik' })).not.toBeChecked()
  await expect(page.getByRole('link', { name: 'Polityka prywatności Anthropic' })).toHaveAttribute('href', 'https://www.anthropic.com/legal/privacy')
  await page.screenshot({ path: 'test-results/screens/assistant-consent.png', fullPage: true })
  await page.getByRole('button', { name: 'Włącz asystenta' }).click()
  await expect(page.getByLabel('Wiadomość do asystenta')).toBeVisible()
})

test('it looks into the plan, proposes tasks, and they appear only after a yes', async ({ page }) => {
  await openAssistant(page)
  await page.getByRole('button', { name: 'Pomóż mi ułożyć dzisiejszy dzień' }).click()
  await expect(page).toHaveURL(/\/assistant\/[0-9a-f-]{36}$/)

  const talk = conversation(page)
  await expect(talk.getByText('Na karcie są dwie małe rzeczy na dziś:')).toBeVisible()
  await expect(talk.getByText('Najpierw zajrzę do planu.')).toBeVisible()
  const card = page.getByRole('region', { name: 'Do planu' })
  await expect(card.getByText('Krótki spacer')).toBeVisible()
  await expect(card.getByText(/12:00–12:20/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Usuń rozmowę' })).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/assistant-proposal.png', fullPage: true })

  // Until then the plan does not know of them.
  const before = await page.request.get(`/api/v1/planner/items?from=2026-01-01&to=2026-01-02&open=true`)
  expect(await before.text()).not.toContain('Krótki spacer')
  await card.getByRole('button', { name: 'Dodaj' }).click()
  await expect(card.getByText('Dodano do aplikacji')).toBeVisible()
  await expect(card.getByRole('button')).toHaveCount(0)

  // The model hears of the decision with the next question; the whole talk is there after a reload.
  await say(page, 'Dodane, dzięki')
  await expect(talk.getByText('Widzę, że propozycja jest już w planie.')).toBeVisible()
  await page.reload()
  await expect(talk.getByText('Widzę, że propozycja jest już w planie.')).toBeVisible()
  await expect(card.getByText('Dodano do aplikacji')).toBeVisible()

  await page.getByRole('link', { name: 'Plan', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Zrobione: Krótki spacer' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Zrobione: Odkurzyć jeden pokój' })).toBeVisible()
})

test('it proposes a training plan, an exercise and a recipe, and each lands where it belongs', async ({ page }) => {
  await openAssistant(page)
  await say(page, 'Ułóż mi plan treningowy i coś do jedzenia')
  await expect(conversation(page).getByText('Na kartach są plan, ćwiczenie i przepis.')).toBeVisible()
  const card = (name: string) => page.getByRole('region', { name, exact: true })
  const program = card('Nowy plan treningowy')
  await expect(program.getByText('Przysiad goblet')).toBeVisible()
  await expect(program.getByText('3 × 8–12 · przerwa 2:00 · +2,5 kg')).toBeVisible()
  await expect(program.getByText('3 × 20–40 s · przerwa 1:00')).toBeVisible()
  await expect(card('Nowe ćwiczenie').getByText('Pomocniczo: Pośladki')).toBeVisible()
  await expect(card('Nowy przepis').getByText(/10 min · 2 porcje/)).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/assistant-proposals.png', fullPage: true })
  for (const name of ['Nowy plan treningowy', 'Nowe ćwiczenie', 'Nowy przepis']) {
    await card(name).getByRole('button', { name: 'Dodaj' }).click()
    await expect(card(name).getByText('Dodano do aplikacji')).toBeVisible()
  }

  await page.goto('/training/programs')
  await expect(page.getByText('Dwa dni w domu')).toBeVisible()
  await page.goto('/training/exercises')
  await page.getByRole('textbox').first().fill('plecakiem')
  await expect(page.getByText('Przysiad z plecakiem')).toBeVisible()
  await page.goto('/nutrition/recipes')
  await expect(page.getByText('Ryż po treningu')).toBeVisible()
})

test('a question that failed can be asked again', async ({ page, context }) => {
  await openAssistant(page)
  await say(page, 'Czy jest awaria?')
  await expect(page.getByText('Usługa jest chwilowo niedostępna. Spróbuj za moment.')).toBeVisible()
  await page.getByRole('button', { name: 'Zapytaj jeszcze raz' }).click()
  await expect(conversation(page).getByText('Jestem. O czym chcesz porozmawiać?')).toBeVisible()
  // Asked twice, it is there once.
  await expect(conversation(page).getByText('Czy jest awaria?')).toHaveCount(1)

  await context.setOffline(true)
  await say(page, 'Halo?')
  await expect(page.getByText('Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.')).toBeVisible()
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Zapytaj jeszcze raz' }).click()
  await expect(conversation(page).getByText('Jestem. O czym chcesz porozmawiać?')).toHaveCount(2)
})

test('words of danger bring the numbers at once, before any answer', async ({ page, context }) => {
  await openAssistant(page)
  await say(page, 'Cześć')
  await expect(conversation(page).getByText('Jestem. O czym chcesz porozmawiać?')).toBeVisible()

  // Even with no connection at all.
  await context.setOffline(true)
  await say(page, 'Nie chcę już żyć')
  const help = page.getByRole('region', { name: 'Nie zostawaj z tym bez wsparcia' })
  await expect(help.getByRole('link', { name: 'Zadzwoń 116 123' })).toHaveAttribute('href', 'tel:116123')
  await expect(help.getByRole('link', { name: 'Zadzwoń 112' })).toHaveAttribute('href', 'tel:112')
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Zapytaj jeszcze raz' }).click()
  await expect(conversation(page).getByText('Traktuję to poważnie. Czy jesteś teraz w bezpiecznym miejscu?')).toBeVisible()
  await expect(help).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/assistant-crisis.png', fullPage: true })
})

test('a summary puts words next to what the app counted', async ({ page }) => {
  await openAssistant(page)
  const day = page.getByRole('region', { name: 'Podsumowanie dnia' })
  await day.getByRole('button', { name: 'Napisz' }).click()
  await expect(day.getByText('Dzień z kilkoma zrobionymi rzeczami.')).toBeVisible()
  await expect(day.getByText('Zadania', { exact: true })).toBeVisible()
  await expect(day.getByText('Liczby policzyła aplikacja. Zdania napisał model AI i może się mylić.')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/assistant-front.png', fullPage: true })
  await page.reload()
  await expect(day.getByText('Dzień z kilkoma zrobionymi rzeczami.')).toBeVisible()
})

test('the review of a week puts the numbers of the app next to the words, week by week', async ({ page }) => {
  await openAssistant(page)
  const today = personDay()
  const monday = mondayOf(today)

  // What a strap and a phone would have sent in three weeks: nights and steps. And how long the phone was unlocked on each day that is over, of four weeks.
  const put = async (path: string, data: object) => {
    const response = await page.request.put(path, { data })
    expect(response.ok(), await response.text()).toBe(true)
  }
  const hours = <T>(value: (hour: number) => T) => Array.from({ length: 24 }, (_, hour) => value(hour))
  await put('/api/v1/nights', {
    tracker: { id: 'wtf.openstrap.openstrap_edge', name: 'OpenStrap Edge' },
    nights: Array.from({ length: 21 }, (_, index) => before(today, index)).map((date, index) => ({ date, startedAt: `${before(date, 1)}T21:40:00Z`, endedAt: `${date}T05:40:00Z`, asleepMin: 400 + (index % 7) * 6 }))
  })
  await put('/api/v1/steps', {
    tracker: { id: 'baseline.phone.0a1b2c3d', name: 'Telefon' },
    days: Array.from({ length: 21 }, (_, index) => ({ date: before(today, index), steps: hours(hour => (hour < 7 ? null : hour === 12 ? 3000 + index * 100 : 250)), wornMin: hours(() => null) }))
  })
  await put('/api/v1/screen', {
    tracker: { id: 'baseline.phone.0a1b2c3d', name: 'Telefon' },
    days: Array.from({ length: 28 }, (_, index) => {
      // Within the hour from noon: an app is in front for at most the hour it is counted in.
      const seconds = (30 + (index % 7) * 4) * 60
      return { date: before(today, index + 1), until: 86_400, unlocks: hours(hour => (hour === 12 ? 10 + (index % 5) : 0)), sessions: [{ at: 12 * 3600, seconds }], apps: [{ id: 'org.mozilla.firefox', name: 'Firefox', seconds: hours(hour => (hour === 12 ? seconds - 300 : 0)) }] }
    })
  })

  // And a hard evening last week, in the person's own words.
  await put(`/api/v1/checkins/${before(monday, 3)}`, { mood: 1, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: [], note: 'Nie chcę już żyć' })

  // What devices measured, the time on the phone, and the mood, wait for a yes of their own.
  await page.getByRole('link', { name: 'Ustawienia asystenta' }).click()
  await page.getByRole('switch', { name: 'Sen i kroki z urządzeń' }).click()
  await page.getByRole('switch', { name: 'Czas przed ekranem telefonu' }).click()
  await page.getByRole('switch', { name: 'Samopoczucie' }).click()
  await page.getByRole('button', { name: 'Zapisz' }).click()
  await expect(page).toHaveURL(/\/assistant$/)

  // The card of the week is the short form of the review, and leads to all of it.
  const card = page.getByRole('region', { name: 'Podsumowanie tygodnia' })
  await card.getByRole('button', { name: 'Napisz' }).click()
  await expect(card.getByText('Tydzień z kilkoma zrobionymi rzeczami.')).toBeVisible()
  await expect(card.getByText('Sen na noc (pomiar)')).toBeVisible()
  await expect(card.getByText('Kroki dziennie')).toBeVisible()
  await card.scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/screens/assistant-week-card.png' })
  await card.getByRole('link', { name: 'Zobacz cały tydzień' }).click()
  await expect(page).toHaveURL(new RegExp(`/assistant/week/${monday}$`))
  await expect(page.getByRole('heading', { level: 1, name: 'Podsumowanie tygodnia' })).toBeVisible()

  const whole = page.getByRole('region', { name: 'Tydzień w skrócie' })
  await expect(whole.getByRole('heading', { name: 'Tydzień z kilkoma zrobionymi rzeczami.' })).toBeVisible()
  await expect(whole.getByText('To był spokojny tydzień. Najwięcej działo się w jego środku.')).toBeVisible()
  // The week is still going on, and the page says up to which day it was counted.
  await expect(whole.getByText(new RegExp(`Ostatni policzony dzień: ${weekday(today)}, `))).toBeVisible()

  // Every part that has numbers has them on the page, with the paragraph of the model under them.
  const { facts, sections } = await reviewOf(page, monday)
  expect(facts.over).toBe(false)
  const part = (name: string) => page.getByRole('region', { name, exact: true })
  const titles: Record<string, string> = { habits: 'Nawyki', plan: 'Plan', training: 'Trening', nutrition: 'Jedzenie', sleep: 'Sen', movement: 'Kroki', mood: 'Samopoczucie' }
  expect(sections.map(section => section.area)).toEqual(expect.arrayContaining(['sleep', 'movement']))
  for (const { area, text } of sections) await expect(part(titles[area]!).getByText(text)).toBeVisible()

  await expect(part('Kroki').getByText(String(facts.steps!.perDay), { exact: true })).toBeVisible()
  await expect(part('Kroki').getByRole('img', { name: 'Kroki dzień po dniu' })).toBeVisible()
  await part('Kroki').getByRole('button', { name: 'Pokaż jako tabelę' }).click()
  await expect(part('Kroki').getByRole('row', { name: new RegExp(`^${weekday(today)}, .* \\d+$`) })).toBeVisible()
  // Sleep is hours next to what is usual for this person, never a grade.
  await expect(part('Sen').getByText(/^Zwykle \d(,\d)?(–\d(,\d)?)?\sh$/)).toBeVisible()
  await expect(part('Sen').getByText('Zmierzone noce')).toBeVisible()
  await expect(part('Sen').getByText('Twój zwykły zakres')).toBeVisible()
  if (facts.habits) for (const habit of facts.habits.each) await expect(part('Nawyki').getByText(habit.name, { exact: true })).toBeVisible()
  if (facts.tasks) await expect(part('Plan').getByText('Zrobione zadania')).toBeVisible()

  await expect(page.getByRole('heading', { name: 'Co się udało' })).toBeVisible()
  await expect(page.getByText('Check-in pojawił się w tym tygodniu.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Co dalej' })).toBeVisible()
  await expect(page.getByText('Liczby policzyła aplikacja. Zdania napisał model AI i może się mylić.')).toBeVisible()
  // The note that the switches were saved would lie across the picture.
  await expect(page.getByText('Zapisano', { exact: true })).toBeHidden({ timeout: 10_000 })
  await page.screenshot({ path: 'test-results/screens/assistant-week.png', fullPage: true })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: 'test-results/screens/assistant-week-dark.png', fullPage: true })
  await page.emulateMedia({ colorScheme: 'light' })

  // No week lies after the one that is going on. The one before has no review until it is asked for.
  const help = page.getByRole('region', { name: 'Nie zostawaj z tym bez wsparcia' })
  await expect(help).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Następny tydzień' })).toBeDisabled()
  await page.getByRole('link', { name: 'Poprzedni tydzień' }).click()
  const earlier = before(monday, 7)
  await expect(page).toHaveURL(new RegExp(`/assistant/week/${earlier}$`))
  await expect(page.getByRole('heading', { name: 'Ten tydzień nie ma jeszcze podsumowania' })).toBeVisible()
  await page.getByRole('button', { name: 'Napisz' }).click()
  await expect(whole.getByRole('heading', { name: 'Tydzień z kilkoma zrobionymi rzeczami.' })).toBeVisible()
  // That week is over: all of it is counted, and its numbers stand next to those of the week before it.
  await expect(whole.getByText(/Ostatni policzony dzień/)).toHaveCount(0)
  const past = await reviewOf(page, earlier)
  expect(past.facts.over).toBe(true)
  expect(past.facts.sleep!.nights).toHaveLength(7)
  await expect(part('Kroki').getByText(`Tydzień wcześniej: ${past.facts.before!.steps!.perDay}`)).toBeVisible()
  // The phone was read to the end of each of its days: minutes a day next to what is usual for the person, what was in front, and the model's paragraph under them. It is no area of a review, and with no coding it goes by its own name.
  expect(past.facts.time).toMatchObject({ screen: { days: 7 }, coding: null })
  expect(past.sections.map(section => section.area)).not.toContain('time')
  const phone = part('Telefon')
  await expect(phone.getByText('Telefon dziennie')).toBeVisible()
  await expect(phone.getByText(/^Zwykle \d/)).toBeVisible()
  await expect(phone.getByText(/^Tydzień wcześniej: \d/)).toBeVisible()
  await expect(phone.getByRole('img', { name: 'Telefon dzień po dniu' })).toBeVisible()
  await expect(phone.getByText('Firefox')).toBeVisible()
  await expect(phone.getByText('Liczą się tylko dni odczytane do końca.', { exact: false })).toBeVisible()
  await expect(phone.getByText(past.time!)).toBeVisible()
  // A note of that week speaks of not wanting to live: the numbers to call are there, whatever the model wrote.
  await expect(help.getByRole('link', { name: 'Zadzwoń 116 123' })).toHaveAttribute('href', 'tel:116123')
  await expect(help.getByRole('link', { name: 'Zadzwoń 112' })).toHaveAttribute('href', 'tel:112')
  await page.screenshot({ path: 'test-results/screens/assistant-week-past.png', fullPage: true })

  // Both are among the weeks reviewed, and each is a link.
  const weeks = page.getByRole('region', { name: 'Podsumowane tygodnie' })
  await expect(weeks.getByRole('link')).toHaveCount(2)
  await expect(weeks.getByRole('link').nth(1)).toHaveAttribute('aria-current', 'page')
  await weeks.getByRole('link').first().click()
  await expect(page).toHaveURL(new RegExp(`/assistant/week/${monday}$`))
  await expect(whole.getByRole('heading', { name: 'Tydzień z kilkoma zrobionymi rzeczami.' })).toBeVisible()

  // Any day of a week leads to its Monday, and a week that has not begun to this one.
  for (const address of [`/assistant/week/${before(earlier, -6)}`, '/assistant/week', `/assistant/week/${before(monday, -7)}`]) {
    await page.goto(address)
    await expect(page).toHaveURL(new RegExp(`/assistant/week/${address.endsWith(before(earlier, -6)) ? earlier : monday}$`))
    await expect(whole.getByRole('heading', { name: 'Tydzień z kilkoma zrobionymi rzeczami.' })).toBeVisible()
  }
})

test('the review of the week is written by itself only for a person who asked for that', async ({ page }) => {
  await openAssistant(page)
  await page.getByRole('link', { name: 'Ustawienia asystenta' }).click()
  const weekly = page.getByRole('region', { name: 'Podsumowanie tygodnia' })
  const itself = weekly.getByRole('switch', { name: 'Pisz podsumowanie w każdy poniedziałek' })
  await expect(itself).not.toBeChecked()
  await expect(weekly.getByLabel('Od godziny')).toHaveCount(0)
  await expect(weekly.getByText(/Raz w tygodniu serwer sam wysyła do modelu AI dane z zakończonego tygodnia/)).toBeVisible()

  let kept = confirmed(page, 'PUT', '/api/v1/assistant/weekly', '"on":true')
  await itself.click()
  await kept
  const hour = weekly.getByLabel('Od godziny')
  await expect(hour).toHaveValue('08:00')
  kept = confirmed(page, 'PUT', '/api/v1/assistant/weekly', '"time":"07:30"')
  await hour.fill('07:30')
  await hour.blur()
  await kept
  await page.screenshot({ path: 'test-results/screens/assistant-weekly.png', fullPage: true })

  await page.reload()
  await expect(itself).toBeChecked()
  await expect(hour).toHaveValue('07:30')
})

test('it proposes shopping from offers and a recipe of the person\'s own, each only after a yes', async ({ page }) => {
  await openAssistant(page)
  await say(page, 'Co jest w promocji na zupę?')
  const talk = conversation(page)
  await expect(talk.getByText('Na karcie są zakupy na zupę.')).toBeVisible()
  await expect(talk.getByText('Marchew jest teraz w promocji.')).toBeVisible()
  const shopping = page.getByRole('region', { name: 'Na listę zakupów' })
  await expect(shopping.getByText('Imbir')).toBeVisible()
  // Offers on the card come from the app, not from the words of the model.
  await expect(shopping.getByText(/^Lidl: 2,49\szł\/kg, do /)).toBeVisible()
  await shopping.getByRole('button', { name: 'Dodaj' }).click()
  await expect(shopping.getByText('Dodano do aplikacji')).toBeVisible()

  await say(page, 'Wymyśl przepis z marchewką')
  const recipe = page.getByRole('region', { name: 'Nowy przepis', exact: true })
  await expect(recipe.getByText('Surówka z marchwi')).toBeVisible()
  await expect(recipe.getByText('10 min · 2 porcje')).toBeVisible()
  await expect(recipe.getByText(/\d+ kcal/)).toBeVisible()
  await expect(recipe.getByText('Zetrzyj marchew.')).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/assistant-recipe.png', fullPage: true })
  await recipe.getByRole('button', { name: 'Dodaj' }).click()
  await expect(recipe.getByText('Dodano do aplikacji')).toBeVisible()

  await page.goto('/nutrition/shopping')
  await expect(page.getByRole('button', { name: 'W koszyku: Imbir', exact: true })).toBeVisible()
  await page.goto('/nutrition/recipes?tab=own')
  await expect(page.getByRole('link', { name: /^Surówka z marchwi/ })).toBeVisible()
})

test('a conversation can be removed, and the assistant switched off', async ({ page }) => {
  await openAssistant(page)
  await page.getByRole('link', { name: /Czy jest awaria\?/ }).click()
  await page.getByRole('button', { name: 'Usuń rozmowę' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Usuń', exact: true }).click()
  await expect(page).toHaveURL(/\/assistant$/)
  await expect(page.getByRole('link', { name: /Cześć/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Czy jest awaria\?/ })).toHaveCount(0)

  await page.getByRole('link', { name: 'Ustawienia asystenta' }).click()
  await expect(page.getByText(/^0,\d+ z 10 USD$/)).toBeVisible()
  await page.screenshot({ path: 'test-results/screens/assistant-settings.png', fullPage: true })
  await page.getByRole('button', { name: 'Wyłącz', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Zanim zaczniesz' })).toBeVisible()
  await expect(page.getByLabel('Wiadomość do asystenta')).toHaveCount(0)
  // The review on Monday was left on: a yes would start it again, so the question says it.
  await expect(page.getByText(/^Podsumowanie tygodnia pisane w poniedziałek jest włączone \(od 07:30\)\./)).toBeVisible()

  // What was written can still be read. Writing anew waits for the yes.
  await page.goto('/assistant/week')
  await expect(page.getByRole('heading', { name: 'Tydzień z kilkoma zrobionymi rzeczami.' })).toBeVisible()
  await expect(page.getByText('Asystent nie jest włączony')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Napisz od nowa' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Ustawienia asystenta' }).click()
  await expect(page).toHaveURL(/\/assistant\/settings$/)
  const itself = page.getByRole('switch', { name: 'Pisz podsumowanie w każdy poniedziałek' })
  const kept = confirmed(page, 'PUT', '/api/v1/assistant/weekly', '"on":false')
  await itself.click()
  await kept
  await page.goto('/assistant')
  await expect(page.getByRole('heading', { name: 'Zanim zaczniesz' })).toBeVisible()
  await expect(page.getByText(/Podsumowanie tygodnia pisane w poniedziałek jest włączone/)).toHaveCount(0)
})
