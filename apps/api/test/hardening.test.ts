/** Guessing passwords, the headers of the pages, and taking one's data away or leaving. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newId } from '@baseline/shared'
import { sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import { countFailures } from '../src/auth/guessing'
import { personalTables } from '../src/account/data'
import { db } from '../src/db/client'
import { inlineScriptHashes, webHeaders } from '../src/http/web-headers'
import { PASSWORD, app, as, createPerson, uniqueEmail, validProfile } from './helpers'

const signIn = (email: string, password: string) => app.request('/api/auth/sign-in/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })

describe('guessing a password', () => {
  it('counts failures only, and forgets them with time', () => {
    let now = 0
    const failures = countFailures(2, 1000, () => now)
    failures.fail('a')
    expect(failures.blocked('a')).toBe(false)
    failures.fail('a')
    expect([failures.blocked('a'), failures.blocked('b')]).toEqual([true, false])
    now = 1001
    expect(failures.blocked('a')).toBe(false)
    failures.fail('a')
    failures.fail('a')
    failures.clear('a')
    expect(failures.blocked('a')).toBe(false)
  })

  it('is stopped after ten tries on one account, with the right password too', async () => {
    const person = await createPerson()
    for (let attempt = 0; attempt < 9; attempt++) expect((await signIn(person.email, 'not the password')).status).toBe(401)
    // The right one in time wipes the slate.
    expect((await signIn(person.email, PASSWORD)).status).toBe(200)
    for (let attempt = 0; attempt < 10; attempt++) await signIn(person.email.toUpperCase(), 'not the password')
    const refused = await signIn(person.email, PASSWORD)
    expect(refused.status).toBe(429)
    expect(await refused.json()).toMatchObject({ code: 'rate_limited' })
    // Others go on as before.
    const other = await createPerson()
    expect((await signIn(other.email, PASSWORD)).status).toBe(200)
  })
})

describe('the headers of the pages', () => {
  it('let only the scripts of the build run', async () => {
    const root = mkdtempSync(join(tmpdir(), 'baseline-web-'))
    try {
      mkdirSync(join(root, 'training'))
      writeFileSync(join(root, 'index.html'), '<script type="importmap">{"a":1}</script><script src="/x.js"></script><script type="application/json">{"b":2}</script>')
      writeFileSync(join(root, 'training/index.html'), '<script type="importmap">{"a":1}</script><script>go()</script>')
      const hashes = inlineScriptHashes(root)
      expect(hashes).toHaveLength(2)
      const page = new Hono().use(webHeaders(root)).get('/', (c) => c.html('ok'))
      const response = await page.request('/')
      const policy = response.headers.get('content-security-policy')!
      for (const hash of hashes) expect(policy).toContain(hash)
      expect(policy).toContain("default-src 'self'")
      expect(/script-src[^;]*/.exec(policy)![0]).not.toContain('unsafe')
      expect(policy).toContain("frame-ancestors 'none'")
      expect(response.headers.get('referrer-policy')).toBe('no-referrer')
    } finally {
      rmSync(root, { recursive: true })
    }
  })
})

describe('one\'s own data', () => {
  const DAY = '2026-06-10'

  async function livedIn(name: string) {
    const person = await createPerson(name)
    await as(person).put('/api/v1/me/profile', validProfile)
    await as(person).put(`/api/v1/journal/${newId()}`, { date: DAY, kind: 'free', title: null, body: `dziennik ${name}`, answers: {} })
    await as(person).put(`/api/v1/measurements/weight/${DAY}`, { value: 80 })
    await as(person).put(`/api/v1/goals/${newId()}`, { kind: 'weight', exerciseId: null, targetKg: 78, date: DAY })
    await as(person).get(`/api/v1/progress/overview?date=${DAY}`)
    await as(person).put('/api/v1/reminders/settings', { plan: '08:00', workout: null, checkin: null })
    return person
  }

  it('comes as one file with every table, and nothing of anybody else', async () => {
    const a = await livedIn('A')
    await livedIn('B')
    const response = await as(a).get('/api/v1/me/export')
    expect(response.headers.get('content-disposition')).toMatch(/^attachment; filename="baseline-\d{4}-\d{2}-\d{2}\.json"$/)
    const text = await response.text()
    const file = JSON.parse(text) as { account: unknown, tables: Record<string, { body?: string }[]> }
    expect(file.account).toEqual({ name: 'A', email: a.email })
    expect(Object.keys(file.tables)).toHaveLength(personalTables().length)
    expect(file.tables.journal_entries).toMatchObject([{ body: 'dziennik A' }])
    expect(file.tables.foods).toEqual([])
    expect(text).not.toContain('dziennik B')
    for (const secret of ['password', 'token', 'p256dh']) expect(text.toLowerCase()).not.toContain(`"${secret}"`)
  })

  it('is gone with the account, every row of it, and only with the password', async () => {
    const a = await livedIn('A')
    const b = await livedIn('B')
    expect((await as(a).post('/api/v1/me/delete', { password: 'not the password' })).status).toBe(403)
    expect((await as(a).get('/api/v1/me')).status).toBe(200)
    expect((await as(a).post('/api/v1/me/delete', { password: PASSWORD })).status).toBe(200)
    expect((await as(a).get('/api/v1/me')).status).toBe(401)
    expect((await signIn(a.email, PASSWORD)).status).toBe(401)

    const tables = (await db.execute<{ table_name: string }>(sql`select table_name from information_schema.columns where table_schema = 'public' and column_name = 'user_id'`)).rows
    expect(tables.length).toBeGreaterThan(25)
    for (const { table_name } of tables) {
      const left = (await db.execute<{ n: number }>(sql`select count(*)::int as n from ${sql.identifier(table_name)} where user_id = ${a.id}`)).rows[0]
      expect(left?.n, table_name).toBe(0)
    }
    expect(await (await as(b).get(`/api/v1/journal?from=${DAY}&to=${DAY}`)).json()).toMatchObject({ items: [{ body: 'dziennik B' }] })
  })

  it('does not let a borrowed phone guess the password for long', async () => {
    const person = await createPerson('C')
    for (let attempt = 0; attempt < 5; attempt++) expect((await as(person).post('/api/v1/me/delete', { password: uniqueEmail() })).status).toBe(403)
    expect((await as(person).post('/api/v1/me/delete', { password: PASSWORD })).status).toBe(429)
  })
})
