/**
 * The backup scripts, run for real against the test database: a backup is restored into a second,
 * empty database and compared with the first. A backup nobody has restored is only a hope.
 *
 * On the server the scripts run in the Alpine image of PostgreSQL, where the shell and every
 * tool is BusyBox. The dev shell provides the same BusyBox (BASELINE_BUSYBOX_BIN in flake.nix),
 * and everything here runs twice: with the usual tools and with those.
 */
import { type ChildProcess, spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { newId } from '@baseline/shared'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type Person, as, createPerson } from './helpers'

const scripts = resolve(import.meta.dirname, '../../../scripts')
const sourceUrl = process.env.DATABASE_URL!
const BACKUP_NAME = /^baseline-\d{8}T\d{6}Z\.dump$/

const busybox = process.env.BASELINE_BUSYBOX_BIN
const shells = [
  { shell: 'the usual shell', path: process.env.PATH ?? '', database: 'baseline_restore_test' },
  ...(busybox ? [{ shell: 'BusyBox, as on the server', path: `${busybox}:${process.env.PATH ?? ''}`, database: 'baseline_restore_test_busybox' }] : [])
]

async function rows<T extends pg.QueryResultRow>(url: string, text: string, values: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    return (await client.query<T>(text, values)).rows
  } finally {
    await client.end()
  }
}

/** The name a backup made that many days ago has. */
const nameFrom = (daysAgo: number) =>
  `baseline-${new Date(Date.now() - daysAgo * 86_400_000)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z')}.dump`

const tempDirs: string[] = []
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'baseline-backup-'))
  tempDirs.push(dir)
  return dir
}

let person: Person
const habitId = newId()

beforeAll(async () => {
  person = await createPerson('Backup Person')
  const saved = await as(person).put(`/api/v1/habits/${habitId}`, {
    name: 'Kopia zapasowa',
    kind: 'boolean',
    area: 'organisation',
    unit: null,
    target: null,
    minimalTarget: null,
    cue: null,
    minimalLabel: null,
    schedule: { type: 'daily' },
    templateId: null,
    effectiveFrom: '2026-06-10'
  })
  expect(saved.status).toBe(200)
})

afterAll(() => {
  for (const path of tempDirs) rmSync(path, { recursive: true, force: true })
})

it('runs with BusyBox too when the dev shell provides it', () => {
  // Outside the dev shell there is nothing to compare with; inside it the second run must be there.
  if (busybox) expect(readdirSync(busybox)).toContain('sh')
  expect(shells).toHaveLength(busybox ? 2 : 1)
})

describe.each(shells)('with $shell', ({ path, database }) => {
  const restoredUrl = (() => {
    const url = new URL(sourceUrl)
    url.pathname = `/${database}`
    return url.toString()
  })()

  const environment = (env: Record<string, string>) => ({ ...process.env, ...env, PATH: path })

  function script(name: string, args: string[], env: Record<string, string>) {
    const result = spawnSync('sh', [join(scripts, name), ...args], { encoding: 'utf8', env: environment(env) })
    return { status: result.status, output: `${result.stdout}${result.stderr}` }
  }

  let dir: string

  beforeAll(async () => {
    dir = tempDir()
    await rows(sourceUrl, `drop database if exists ${database}`)
    await rows(sourceUrl, `create database ${database}`)
  })

  afterAll(async () => {
    await rows(sourceUrl, `drop database if exists ${database}`)
  })

  describe('a backup', () => {
    it('is one finished file that only its owner can read', () => {
      const result = script('backup-db.sh', [], { DATABASE_URL: sourceUrl, BACKUP_DIR: dir })
      expect(result.status, result.output).toBe(0)

      const files = readdirSync(dir)
      expect(files).toHaveLength(1)
      expect(files[0]).toMatch(BACKUP_NAME)
      const stat = statSync(join(dir, files[0]!))
      expect(stat.size).toBeGreaterThan(1000)
      expect(stat.mode & 0o077).toBe(0)
    })

    it('comes back into an empty database with every row, migration and trigger', async () => {
      const [file] = readdirSync(dir)
      const result = script('restore-db.sh', [join(dir, file!)], { DATABASE_URL: restoredUrl })
      expect(result.status, result.output).toBe(0)

      expect(await rows(restoredUrl, 'select email from users where id = $1', [person.id])).toEqual([{ email: person.email }])
      expect(await rows(restoredUrl, 'select name from habits where id = $1', [habitId])).toEqual([{ name: 'Kopia zapasowa' }])

      // The same number of rows in every table of both databases.
      const tables = await rows<{ name: string }>(
        sourceUrl,
        `select format('%I.%I', table_schema, table_name) as name from information_schema.tables
         where table_type = 'BASE TABLE' and table_schema in ('public', 'drizzle') order by 1`
      )
      expect(tables.length).toBeGreaterThan(5)
      const count = async (url: string, table: string) => (await rows<{ n: string }>(url, `select count(*) as n from ${table}`))[0]!.n
      for (const { name } of tables) expect(await count(restoredUrl, name), name).toBe(await count(sourceUrl, name))

      // What keeps the data right came back too: triggers, and the constraints with them.
      const structure = (url: string) =>
        rows(
          url,
          `select 'trigger' as kind, event_object_table as on_table, trigger_name as name from information_schema.triggers where trigger_schema = 'public'
           union all
           select 'constraint', table_name, constraint_name from information_schema.table_constraints where table_schema = 'public' and constraint_name !~ '_not_null$'
           order by 1, 2, 3`
        )
      const restored = await structure(restoredUrl)
      expect(restored.length).toBeGreaterThan(10)
      expect(restored).toEqual(await structure(sourceUrl))
    })

    it('is not restored over a database that already has tables', () => {
      const [file] = readdirSync(dir)
      const result = script('restore-db.sh', [join(dir, file!)], { DATABASE_URL: restoredUrl })
      expect(result.status).toBe(1)
      expect(result.output).toContain('only into an empty database')
    })

    it('fails loudly and leaves no file when the database cannot be reached', () => {
      const empty = tempDir()
      const unreachable = new URL(sourceUrl)
      unreachable.port = '1'
      const result = script('backup-db.sh', [], { DATABASE_URL: unreachable.toString(), BACKUP_DIR: empty })
      expect(result.status).not.toBe(0)
      expect(readdirSync(empty)).toEqual([])
    })
  })

  describe('old backups', () => {
    it('are deleted after the limit, except the newest few', () => {
      const many = tempDir()
      // Named once: a name worked out again a moment later could fall into the next second.
      const old = { 10: nameFrom(10), 40: nameFrom(40), 60: nameFrom(60), 100: nameFrom(100) }
      for (const name of Object.values(old)) writeFileSync(join(many, name), '')
      // Not a backup: never touched.
      writeFileSync(join(many, 'notes.txt'), '')

      const result = script('backup-db.sh', [], { DATABASE_URL: sourceUrl, BACKUP_DIR: many, BACKUP_KEEP_DAYS: '30', BACKUP_KEEP_MIN: '3' })
      expect(result.status, result.output).toBe(0)

      const left = readdirSync(many).sort()
      // The new one, the one from 10 days ago, and the one from 40 days ago: too old, but among
      // the newest three.
      expect(left).toHaveLength(4)
      expect(left).toContain('notes.txt')
      expect(left).toContain(old[10])
      expect(left).toContain(old[40])
      expect(left).not.toContain(old[60])
      expect(left).not.toContain(old[100])
    })
  })

  describe('the health check', () => {
    it('passes with a recent backup', () => {
      expect(script('backup-db.sh', ['--check'], { BACKUP_DIR: dir, BACKUP_EVERY_HOURS: '24' }).status).toBe(0)
    })

    it('fails when the newest backup is too old, or there is none', () => {
      const stale = tempDir()
      expect(script('backup-db.sh', ['--check'], { BACKUP_DIR: stale }).status).toBe(1)

      writeFileSync(join(stale, nameFrom(3)), '')
      const result = script('backup-db.sh', ['--check'], { BACKUP_DIR: stale, BACKUP_EVERY_HOURS: '24' })
      expect(result.status).toBe(1)
      expect(result.output).toContain('no backup')

      // Still fine after a day and a half: one missed attempt is not an alarm.
      writeFileSync(join(stale, nameFrom(1.5)), '')
      expect(script('backup-db.sh', ['--check'], { BACKUP_DIR: stale, BACKUP_EVERY_HOURS: '24' }).status).toBe(0)
    })
  })

  describe('the backup service', () => {
    const exited = (child: ChildProcess) => new Promise<number | null>((done) => child.once('exit', (code) => done(code)))
    const backupsIn = (where: string) => readdirSync(where).filter((name) => BACKUP_NAME.test(name))

    async function until(condition: () => boolean, ms: number): Promise<boolean> {
      const end = Date.now() + ms
      while (Date.now() < end) {
        if (condition()) return true
        await new Promise((done) => setTimeout(done, 100))
      }
      return condition()
    }

    it('makes a backup when there is no recent one, makes no second one, and stops when asked', async () => {
      const watched = tempDir()
      const env = environment({ DATABASE_URL: sourceUrl, BACKUP_DIR: watched, BACKUP_EVERY_HOURS: '24' })

      const first = spawn('sh', [join(scripts, 'backup-db.sh'), '--watch'], { env, stdio: 'ignore' })
      expect(await until(() => backupsIn(watched).length === 1, 15_000)).toBe(true)
      const stopped = exited(first)
      const asked = Date.now()
      first.kill('SIGTERM')
      expect(await stopped).toBe(0)
      // At once, not after the ten minutes it would have slept.
      expect(Date.now() - asked).toBeLessThan(5000)

      // Started again, as after a deployment: the backup from a moment ago is recent enough.
      const second = spawn('sh', [join(scripts, 'backup-db.sh'), '--watch'], { env, stdio: 'ignore' })
      await new Promise((done) => setTimeout(done, 1500))
      const secondStopped = exited(second)
      second.kill('SIGTERM')
      expect(await secondStopped).toBe(0)
      expect(backupsIn(watched)).toHaveLength(1)
    }, 30_000)
  })
})
