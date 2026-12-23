/**
 * Another assistant, connected over MCP: a key shown once, switches for what it may read and do,
 * the list of what it did with a way back, a new key, and the end of the connection. The assistant
 * is this test: it speaks MCP with the key, the way Claude would. Runs after zz-assistant.spec.ts,
 * as the person who was invited in first-day.spec.ts.
 */
import type { APIRequestContext } from '@playwright/test'
import { type Page, expect, test } from './fixtures'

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

interface Answer {
  status: number
  /** The names of the tools, after tools/list. */
  tools: string[]
  /** What a tool said, after tools/call. */
  data: Record<string, unknown> | null
  refused: boolean
}

/** One request of an assistant. `request` is not the browser: it has no session, only the key. */
async function ask(request: APIRequestContext, address: string, key: string | null, method: string, params?: object): Promise<Answer> {
  const response = await request.post(address, {
    headers: { 'accept': 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18', ...(key ? { authorization: `Bearer ${key}` } : {}) },
    data: { jsonrpc: '2.0', id: 1, method, params }
  })
  if (response.status() !== 200) return { status: response.status(), tools: [], data: null, refused: true }
  const text = await response.text()
  // The answer comes as JSON, or as the one event of a stream.
  const body = JSON.parse(response.headers()['content-type']?.includes('text/event-stream') ? text.split('\n').find(line => line.startsWith('data: '))!.slice(6) : text) as {
    result?: { tools?: { name: string }[], content?: { text: string }[], isError?: boolean }
  }
  const said = body.result?.content?.[0]?.text
  let data: Record<string, unknown> | null = null
  try {
    data = said ? (JSON.parse(said) as Record<string, unknown>) : null
  } catch {
    // Words, not data: a refusal.
  }
  return { status: 200, tools: (body.result?.tools ?? []).map(tool => tool.name), data, refused: body.result?.isError === true || body.result === undefined }
}

test('another assistant is connected with a key, and what it changed can be put back', async ({ page, request }) => {
  const today = await logIn(page)
  await page.goto('/settings')
  const card = page.getByRole('region', { name: 'Inne asystenty' })
  await expect(card.getByText('Nie ma jeszcze żadnego połączenia.')).toBeVisible()

  // Nothing is added or changed, and what the app's own assistant never reads is not read, until the person says so.
  await card.getByRole('button', { name: 'Podłącz asystenta' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Jego dostawca przetwarza te dane według własnych zasad.')).toBeVisible()
  await expect(dialog.getByRole('switch', { name: 'Sen z urządzeń' })).not.toBeChecked()
  await expect(dialog.getByRole('switch', { name: 'Może dodawać i odhaczać' })).not.toBeChecked()
  await expect(dialog.getByRole('switch', { name: 'Może zmieniać' })).not.toBeChecked()
  await page.screenshot({ path: 'test-results/screens/connection-new.png', fullPage: true })
  await dialog.getByLabel('Nazwa').fill('Claude')
  await dialog.getByRole('switch', { name: 'Może dodawać i odhaczać' }).click()
  await dialog.getByRole('switch', { name: 'Może zmieniać' }).click()
  await dialog.getByRole('button', { name: 'Utwórz połączenie' }).click()

  await expect(dialog.getByRole('heading', { name: 'Klucz: Claude' })).toBeVisible()
  const key = await dialog.getByLabel('Klucz', { exact: true }).inputValue()
  const address = await dialog.getByLabel('Adres serwera MCP').inputValue()
  expect(key).toMatch(/^baseline_mcp_\S{20,}$/)
  expect(new URL(address).pathname).toBe('/api/mcp')
  await expect(dialog.locator('pre')).toHaveText(`claude mcp add --transport http baseline ${address} --header "Authorization: Bearer ${key}"`)
  await page.screenshot({ path: 'test-results/screens/connection-key.png', fullPage: true })
  await dialog.getByRole('button', { name: 'Zamknij' }).last().click()
  await expect(dialog).toBeHidden()
  await expect(card.getByText('Czyta, dodaje, odhacza i zmienia · jeszcze nieużywane')).toBeVisible()

  // The assistant: let in only with the key, shown only what the switches allow.
  expect((await ask(request, address, null, 'tools/list')).status, 'without the key').toBe(401)
  expect((await request.get('/api/v1/connections', { headers: { authorization: `Bearer ${key}` } })).status(), 'the key opens nothing else').toBe(401)
  const shown = (await ask(request, address, key, 'tools/list')).tools
  expect(shown).toEqual(expect.arrayContaining(['get_now', 'get_day', 'add_plan_items', 'edit_plan_item']))
  expect(shown).not.toContain('get_sleep')

  const added = await ask(request, address, key, 'tools/call', { name: 'add_plan_items', arguments: { items: [{ kind: 'task', title: 'Kupić bilety', priority: 'normal', date: today }] } })
  expect(added.refused).toBe(false)
  const { itemId } = (added.data!.added as { itemId: string }[])[0]!
  const rename = (title: string) => ask(request, address, key, 'tools/call', { name: 'edit_plan_item', arguments: { itemId, title } })
  expect((await rename('Kupić bilety na pociąg')).refused).toBe(false)

  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Zrobione: Kupić bilety na pociąg' })).toBeVisible()

  // What it did, the latest first, and the way back.
  await page.goto('/settings')
  await expect(card.getByText(/^Czyta, dodaje, odhacza i zmienia · ostatnio dziś o \d\d:\d\d$/)).toBeVisible()
  await card.getByRole('button', { name: 'Co zrobił asystent: Claude' }).click()
  await expect(dialog.getByRole('listitem')).toHaveCount(2)
  await expect(dialog.getByRole('listitem').first()).toContainText('Kupić bilety na pociąg')
  await expect(dialog.getByRole('listitem').first()).toContainText(/Zmieniono w planie · dziś o \d\d:\d\d/)
  await expect(dialog.getByRole('listitem').last()).toContainText(/Dodano do planu · dziś o \d\d:\d\d/)
  // Only a change has something to put back.
  await expect(dialog.getByRole('button', { name: /^Przywróć/ })).toHaveCount(1)
  await page.screenshot({ path: 'test-results/screens/connection-changes.png', fullPage: true })
  await dialog.getByRole('button', { name: 'Przywróć poprzednią wersję: Kupić bilety na pociąg' }).click()
  await expect(page.getByText('Przywrócono poprzednią wersję', { exact: true })).toBeVisible()
  await expect(dialog.getByText(/^Przywrócono dziś o \d\d:\d\d$/)).toBeVisible()
  await expect(dialog.getByRole('button', { name: /^Przywróć/ })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Zamknij' }).last().click()
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Zrobione: Kupić bilety', exact: true })).toBeVisible()

  // A thing the person changed after the assistant is theirs: it is not put back over their change.
  expect((await rename('Kupić bilety do kina')).refused).toBe(false)
  await page.goto('/settings')
  await card.getByRole('button', { name: 'Co zrobił asystent: Claude' }).click()
  const back = dialog.getByRole('button', { name: 'Przywróć poprzednią wersję: Kupić bilety do kina' })
  await expect(back).toBeVisible()
  const own = await page.request.put(`/api/v1/planner/items/${itemId}`, {
    data: { kind: 'task', title: 'Kupić bilety do teatru', notes: '', date: today, time: null, durationMin: null, priority: 'normal', energy: null, repeat: null, doneDate: null, activity: null }
  })
  expect(own.status()).toBe(200)
  await back.click()
  await expect(page.getByText('Tę rzecz zmieniono później. Nie da się jej już przywrócić.', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Zmieniono później, więc nie da się już przywrócić.')).toBeVisible()
  await expect(dialog.getByRole('button', { name: /^Przywróć/ })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Zamknij' }).last().click()

  // A switch turned off takes the tool away at the next request.
  await card.getByRole('button', { name: 'Zmień ustawienia: Claude' }).click()
  await expect(dialog.getByRole('switch', { name: 'Może zmieniać' })).toBeChecked()
  await dialog.getByRole('switch', { name: 'Może zmieniać' }).click()
  await dialog.getByRole('button', { name: 'Zapisz' }).click()
  await expect(dialog).toBeHidden()
  await expect(card.getByText(/^Czyta, dodaje i odhacza · ostatnio dziś o/)).toBeVisible()
  expect((await ask(request, address, key, 'tools/list')).tools).not.toContain('edit_plan_item')
  expect((await rename('Bez zgody')).refused).toBe(true)

  // A new key ends the old one at once.
  await card.getByRole('button', { name: 'Wymień klucz: Claude' }).click()
  await dialog.getByRole('button', { name: 'Wymień klucz' }).click()
  await expect(dialog.getByRole('heading', { name: 'Klucz: Claude' })).toBeVisible()
  const next = await dialog.getByLabel('Klucz', { exact: true }).inputValue()
  expect(next).not.toBe(key)
  await dialog.getByRole('button', { name: 'Zamknij' }).last().click()
  expect((await ask(request, address, key, 'tools/list')).status, 'the key that was replaced').toBe(401)
  expect((await ask(request, address, next, 'tools/list')).status).toBe(200)

  // The connection goes, and what came through it stays.
  await card.getByRole('button', { name: 'Usuń połączenie: Claude' }).click()
  await expect(dialog.getByText('To, co dodał i zmienił, zostaje w aplikacji.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Usuń połączenie' }).click()
  await expect(page.getByText('Usunięto połączenie', { exact: true })).toBeVisible()
  await expect(card.getByText('Nie ma jeszcze żadnego połączenia.')).toBeVisible()
  expect((await ask(request, address, next, 'tools/list')).status, 'the key of a connection that is gone').toBe(401)
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Zrobione: Kupić bilety do teatru' })).toBeVisible()
})
