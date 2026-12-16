/**
 * A throwaway PostgreSQL cluster: the real engine, the real driver, no Docker. The binaries come
 * from the dev shell (flake.nix). Used by the API tests and by the end-to-end server.
 *
 * The server must never outlive the run that started it, however that run ends. So it is not
 * started with `pg_ctl start`, which detaches it: it runs as a child of a small watchdog that
 * stops it as soon as this process is gone, even when this process is killed outright (as
 * Playwright does with its web server).
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, openSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

export interface Cluster {
  /** postgres://baseline@127.0.0.1:<port>/<database> */
  url: string
  stop: () => void
}

function run(command: string, args: string[], { check = true } = {}): string {
  const result = spawnSync(command, args, { encoding: 'utf8' })
  if (result.error) {
    throw new Error(`${command} could not be started (${result.error.message}). Run this inside the dev shell: nix develop`)
  }
  if (check && result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed:\n${result.stderr || result.stdout}`)
  return result.stdout
}

/** Where the cluster for a port keeps its files: .data/test-postgres-<port> at the repository root. */
const dataDir = (port: string) => resolve(import.meta.dirname, `../../../../.data/test-postgres-${port}`)

function stop(data: string) {
  try {
    if (existsSync(resolve(data, 'postmaster.pid'))) spawnSync('pg_ctl', ['-D', data, '-m', 'immediate', '-w', 'stop'])
  } finally {
    rmSync(data, { recursive: true, force: true })
  }
}

/**
 * Runs the server in the foreground and watches the process that asked for it. When that process
 * is gone, or this script is told to stop, the server is shut down.
 */
const WATCHDOG = `
postgres -D "$PGDATA_DIR" -c listen_addresses=127.0.0.1 -c port="$PGPORT_NUMBER" -c unix_socket_directories= \\
  -c fsync=off -c synchronous_commit=off -c full_page_writes=off &
server=$!
cleanup() {
  kill -INT "$server" 2>/dev/null
  wait "$server" 2>/dev/null
  # The watchdog is the last one standing, so it also removes the files.
  [ -n "$PGDATA_DIR" ] && rm -rf "$PGDATA_DIR"
}
trap 'cleanup; exit 0' TERM INT
while kill -0 "$OWNER_PID" 2>/dev/null && kill -0 "$server" 2>/dev/null; do sleep 0.5; done
cleanup
`

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))

/** Starts a fresh, empty cluster at the address in `url` and creates its database. */
export async function startCluster(url: string): Promise<Cluster> {
  const parsed = new URL(url)
  const port = parsed.port
  const database = parsed.pathname.slice(1)
  const data = dataDir(port)

  // A run that was killed may have left files behind; start from nothing every time.
  stop(data)
  mkdirSync(data, { recursive: true })

  // fsync off (see WATCHDOG): the data only has to survive the run, and it makes the tests several times faster.
  run('initdb', ['-D', data, '-U', 'baseline', '--auth=trust', '--encoding=UTF8', '--locale=C', '--no-sync'])

  const log = openSync(resolve(data, 'server.log'), 'a')
  const watchdog = spawn('sh', ['-c', WATCHDOG], {
    env: { ...process.env, PGDATA_DIR: data, PGPORT_NUMBER: port, OWNER_PID: String(process.pid) },
    stdio: ['ignore', log, log]
  })
  // The run must be able to end while the watchdog is still there to clean up after it.
  watchdog.unref()

  const stopCluster = () => {
    watchdog.kill('SIGTERM')
    stop(data)
  }

  for (let attempt = 0; ; attempt++) {
    if (spawnSync('pg_isready', ['-h', '127.0.0.1', '-p', port, '-q']).status === 0) break
    if (attempt >= 100 || watchdog.exitCode !== null) {
      stopCluster()
      throw new Error(`PostgreSQL did not start on 127.0.0.1:${port}. Is the port taken by a cluster from an earlier run?`)
    }
    await sleep(100)
  }
  run('createdb', ['-h', '127.0.0.1', '-p', port, '-U', 'baseline', database])

  return { url, stop: stopCluster }
}
