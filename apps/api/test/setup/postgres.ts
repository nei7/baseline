/**
 * A throwaway PostgreSQL cluster for the test run: the real engine, the real driver, no Docker.
 * The binaries come from the dev shell (flake.nix). The cluster lives in .data/test-postgres,
 * listens on 127.0.0.1 only, and is deleted when the run ends.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

const DATA = resolve(import.meta.dirname, '../../../../.data/test-postgres')

/** Set by vitest.config.ts, which also hands the same address to the tests as DATABASE_URL. */
function target(): { url: string; port: string; database: string } {
  const url = process.env.BASELINE_TEST_DATABASE_URL
  if (!url) throw new Error('BASELINE_TEST_DATABASE_URL is not set; run the tests through vitest.config.ts')
  const parsed = new URL(url)
  return { url, port: parsed.port, database: parsed.pathname.slice(1) }
}

function run(command: string, args: string[], { check = true } = {}): string {
  const result = spawnSync(command, args, { encoding: 'utf8' })
  if (result.error) {
    throw new Error(`${command} could not be started (${result.error.message}). Run the tests inside the dev shell: nix develop -c pnpm test`)
  }
  if (check && result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed:\n${result.stderr || result.stdout}`)
  return result.stdout
}

function stop() {
  if (existsSync(resolve(DATA, 'postmaster.pid'))) run('pg_ctl', ['-D', DATA, '-m', 'immediate', '-w', 'stop'], { check: false })
}

export async function setup() {
  const { url, port, database } = target()
  // A run that was killed leaves its cluster behind; start from nothing every time.
  stop()
  rmSync(DATA, { recursive: true, force: true })
  mkdirSync(DATA, { recursive: true })

  run('initdb', ['-D', DATA, '-U', 'baseline', '--auth=trust', '--encoding=UTF8', '--locale=C', '--no-sync'])
  run('pg_ctl', [
    '-D',
    DATA,
    '-l',
    resolve(DATA, 'server.log'),
    '-w',
    // fsync off: the data only has to survive the run, and it makes the tests several times faster.
    '-o',
    `-c listen_addresses=127.0.0.1 -c port=${port} -c unix_socket_directories='' -c fsync=off -c synchronous_commit=off -c full_page_writes=off`,
    'start'
  ])
  run('createdb', ['-h', '127.0.0.1', '-p', port, '-U', 'baseline', database])

  // Imported only now: the connection pool reads DATABASE_URL when the module loads.
  process.env.DATABASE_URL = url
  const { runMigrations } = await import('../../src/db/migrate')
  const { closeDb } = await import('../../src/db/client')
  await runMigrations()
  await closeDb()
}

export async function teardown() {
  stop()
  rmSync(DATA, { recursive: true, force: true })
}
