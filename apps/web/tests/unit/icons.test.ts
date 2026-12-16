/**
 * Icons are built into the app from the names found in the sources (see `icon` in nuxt.config.ts).
 * A name that is misspelled, built at run time, or taken from a collection that is not installed
 * would not fail anything: the icon would just be missing. These tests fail instead.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const lucide = require('@iconify-json/lucide/icons.json') as { icons: Record<string, unknown>, aliases?: Record<string, unknown> }

const appDir = join(import.meta.dirname, '../../app')

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sources(path)
    return /\.(vue|ts)$/.test(entry.name) ? [path] : []
  })
}

const files = sources(appDir).map(path => ({ name: relative(appDir, path), text: readFileSync(path, 'utf8') }))

describe('icons', () => {
  it('are named in full, from the one installed collection, and exist in it', () => {
    const problems: string[] = []
    let found = 0
    for (const file of files) {
      // Anything shaped like an icon class: i-<collection>-<name>.
      for (const match of file.text.matchAll(/(?<![\w-])i-[a-z0-9]+(?:-[a-z0-9]+)+(?![\w-])/g)) {
        const icon = match[0]
        found++
        if (!icon.startsWith('i-lucide-')) {
          problems.push(`${file.name}: ${icon} is not from lucide`)
          continue
        }
        const name = icon.slice('i-lucide-'.length)
        if (!(name in lucide.icons) && !(name in (lucide.aliases ?? {}))) problems.push(`${file.name}: ${icon} does not exist`)
      }
    }
    expect(problems).toEqual([])
    // The pattern still finds something: a change of naming style must not turn this test off.
    expect(found).toBeGreaterThan(20)
  })

  it('are never put together at run time', () => {
    const built = files.filter(file => /i-lucide-\$\{|['"`]i-lucide-['"`]|lucide:/.test(file.text)).map(file => file.name)
    expect(built).toEqual([])
  })
})
