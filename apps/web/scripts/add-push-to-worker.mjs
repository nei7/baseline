/**
 * Lets the generated service worker show notifications. The PWA plugin writes the worker from
 * options that have no place for code of one's own, so the one line that loads
 * public/push-sw.js is put in front of it after the build. Part of `pnpm build`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const dist = resolve(import.meta.dirname, '../.output/public')
const worker = resolve(dist, 'sw.js')
const LINE = `importScripts('/push-sw.js');\n`

for (const file of [worker, resolve(dist, 'push-sw.js')]) {
  if (!existsSync(file)) throw new Error(`${file} is missing: the build has changed where it puts the service worker`)
}
const code = readFileSync(worker, 'utf8')
if (/^\s*import\s/m.test(code.slice(0, 2000))) throw new Error('the worker is a module now: importScripts does not work there')
if (!code.startsWith(LINE)) writeFileSync(worker, LINE + code)
console.log('sw.js: notifications added')
