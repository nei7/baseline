/**
 * Migrations that rewrite rows, proven on rows from before them. A second database is brought to
 * the state before such a migration, filled the way the app of that time filled it, and then moved
 * on with the SQL that production runs.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { type HabitAuto, type HabitRule, HabitRuleSchema, JOURNAL_KINDS, newId, ruleOfAuto, ruleProblem, sameRule } from '@baseline/shared'
import { sql } from 'drizzle-orm'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db } from '../src/db/client'

const DRIZZLE = resolve(import.meta.dirname, '../drizzle')
const DATABASE = 'baseline_before_rules'

const journal = JSON.parse(readFileSync(resolve(DRIZZLE, 'meta/_journal.json'), 'utf8')) as { entries: { tag: string }[] }
const tags = journal.entries.map(({ tag }) => tag)

/** The statements of a migration, cut where Drizzle cuts them. */
const statementsOf = (tag: string): string[] =>
  readFileSync(resolve(DRIZZLE, `${tag}.sql`), 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '')

let before: pg.Pool

/** Runs the migrations after `from` up to and with `to`, in the order of the journal. */
async function migrate(from: string | null, to: string): Promise<void> {
  const first = from === null ? 0 : tags.indexOf(from) + 1
  for (const tag of tags.slice(first, tags.indexOf(to) + 1)) {
    for (const statement of statementsOf(tag)) await before.query(statement)
  }
}

beforeAll(async () => {
  await db.execute(sql.raw(`drop database if exists ${DATABASE}`))
  await db.execute(sql.raw(`create database ${DATABASE}`))
  const url = new URL(process.env.DATABASE_URL!)
  url.pathname = `/${DATABASE}`
  before = new pg.Pool({ connectionString: url.href, max: 1 })
  await migrate(null, '0029_aims')
})

afterAll(async () => {
  await before.end()
  await db.execute(sql.raw(`drop database if exists ${DATABASE}`))
})

describe('the rules of habits that kept themselves (0031)', () => {
  const daily = { type: 'daily' }
  const kinds: { name: string, kind: string, auto: HabitAuto | null, deleted?: boolean }[] = [
    { name: 'by a workout', kind: 'boolean', auto: { type: 'workout' } },
    { name: 'by sleep', kind: 'boolean', auto: { type: 'sleep', hours: 7.5 } },
    { name: 'by a kind of journal entry', kind: 'boolean', auto: { type: 'journal', kind: JOURNAL_KINDS[3] } },
    { name: 'by any journal entry', kind: 'boolean', auto: { type: 'journal', kind: null } },
    { name: 'by hand', kind: 'boolean', auto: null },
    { name: 'counted by hand', kind: 'quantity', auto: null },
    { name: 'removed', kind: 'boolean', auto: { type: 'workout' }, deleted: true }
  ]
  const made = kinds.map((habit) => ({ ...habit, id: newId() }))

  beforeAll(async () => {
    const { rows } = await before.query<{ id: string }>(`insert into users (name, email) values ('Before', 'before@example.test') returning id`)
    const userId = rows[0]!.id
    for (const habit of made) {
      await before.query(`insert into habits (id, user_id, name, kind, area, auto, start_date, deleted_at) values ($1, $2, $3, $4, 'mind', $5, '2026-01-01', $6)`, [
        habit.id,
        userId,
        habit.name,
        habit.kind,
        habit.auto === null ? null : JSON.stringify(habit.auto),
        habit.deleted ? new Date() : null
      ])
      // Two versions each: the way a habit kept itself was never said from a day on, so it held on all of them.
      for (const effectiveFrom of ['2026-01-01', '2026-06-01']) {
        await before.query(`insert into habit_schedules (id, user_id, habit_id, effective_from, schedule, target) values ($1, $2, $3, $4, $5, $6)`, [
          newId(),
          userId,
          habit.id,
          effectiveFrom,
          JSON.stringify(daily),
          habit.kind === 'quantity' ? 2 : null
        ])
      }
    }
    await migrate('0029_aims', '0031_time_and_rules')
  })

  const versionsOf = async (habitId: string): Promise<(HabitRule | null)[]> =>
    (await before.query<{ rule: HabitRule | null }>(`select rule from habit_schedules where habit_id = $1 order by effective_from`, [habitId])).rows.map(({ rule }) => rule)

  it.each(made)('gives every version of a habit kept $name the rule its `auto` meant', async ({ id, kind, auto }) => {
    const rules = await versionsOf(id)
    expect(rules).toHaveLength(2)
    for (const rule of rules) {
      // The SQL of the migration and `ruleOfAuto` of the app must say the same thing.
      expect(rule).toEqual(ruleOfAuto(auto))
      expect(sameRule(rule, ruleOfAuto(auto))).toBe(true)
      if (rule === null) continue
      expect(HabitRuleSchema.safeParse(rule).success).toBe(true)
      expect(ruleProblem({ kind: kind as 'boolean', rule, schedule: { type: 'daily' }, minimalTarget: null })).toBeNull()
    }
  })

  it('keeps the hours of sleep a number', async () => {
    const [rule] = await versionsOf(made[1]!.id)
    expect(rule?.all[0]?.least).toBe(7.5)
  })

  it('leaves every habit to be counted once by the server', async () => {
    const { rows } = await before.query<{ counted: number, all: number }>(`select count(counted_at)::int as counted, count(*)::int as all from habits`)
    expect(rows[0]).toEqual({ counted: 0, all: made.length })
  })
})

describe('the switch of measurements in connections (0030)', () => {
  it('opens measurements exactly where the body was open', async () => {
    // The database is past 0030 by now, so this one is proven by its own statement on rows as they were.
    const { rows } = await before.query<{ id: string }>(`insert into users (name, email) values ('Linked', 'linked@example.test') returning id`)
    const userId = rows[0]!.id
    const pages = [
      { allow: { plan: true, body: true }, measurements: true },
      { allow: { plan: true, body: false }, measurements: false },
      { allow: { plan: true }, measurements: false }
    ].map((page, index) => ({ ...page, id: newId(), key: `key-${index}` }))
    for (const page of pages) {
      await before.query(`insert into assistant_connections (id, user_id, name, key_hash, allow) values ($1, $2, 'Page', $3, $4)`, [page.id, userId, page.key, JSON.stringify(page.allow)])
    }
    for (const statement of statementsOf('0030_connection_measurements')) await before.query(statement)
    for (const page of pages) {
      const found = await before.query<{ allow: Record<string, boolean> }>(`select allow from assistant_connections where id = $1`, [page.id])
      expect(found.rows[0]!.allow).toEqual({ ...page.allow, measurements: page.measurements })
    }
  })
})
