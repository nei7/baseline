/** The translation file must cover what the code can ask for. */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ERROR_CODES, CRISIS_RESOURCES_PL } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import pl from '../../i18n/locales/pl.json'

type Messages = { [key: string]: string | Messages }

function flatten(messages: Messages, prefix = ''): Map<string, string> {
  const flat = new Map<string, string>()
  for (const [key, value] of Object.entries(messages)) {
    if (typeof value === 'string') flat.set(prefix + key, value)
    else for (const [nested, text] of flatten(value, `${prefix}${key}.`)) flat.set(nested, text)
  }
  return flat
}

const messages = flatten(pl)

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sources(path)
    return /\.(vue|ts)$/.test(entry.name) ? [path] : []
  })
}

describe('pl.json', () => {
  it('has no empty messages', () => {
    for (const [key, text] of messages) expect(text.trim(), key).not.toBe('')
  })

  it('has a message for every error code of the API and for the two local ones', () => {
    for (const code of [...ERROR_CODES, 'network', 'unknown']) expect(messages.has(`errors.${code}`), code).toBe(true)
  })

  it('has a name and a description for every crisis line', () => {
    for (const line of CRISIS_RESOURCES_PL.lines) {
      expect(messages.has(`help.lines.${line.key}.name`), line.key).toBe(true)
      expect(messages.has(`help.lines.${line.key}.description`), line.key).toBe(true)
    }
  })

  it('has every key the code names literally', () => {
    const used = new Set<string>()
    for (const file of sources(join(import.meta.dirname, '../../app'))) {
      const text = readFileSync(file, 'utf8')
      // t('some.key') and messageKey strings such as 'auth.login.invalid'
      for (const match of text.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) used.add(match[1]!)
      for (const match of text.matchAll(/'((?:auth|errors)\.[a-zA-Z0-9_.]+)'/g)) used.add(match[1]!)
    }
    const missing = [...used].filter(key => !messages.has(key)).sort()
    expect(missing).toEqual([])
  })

  it('has no message that the code never uses', () => {
    const text = sources(join(import.meta.dirname, '../../app'))
      .map(file => readFileSync(file, 'utf8'))
      .join('\n')
    // Keys built at run time, such as t(`areas.${area}`), are matched by their prefix.
    const dynamicPrefixes = [...text.matchAll(/`([a-zA-Z0-9_.]+\.)\$\{/g)].map(match => match[1]!)
    const unused = [...messages.keys()].filter(key => !text.includes(`'${key}'`) && !dynamicPrefixes.some(prefix => key.startsWith(prefix))).sort()
    expect(unused).toEqual([])
  })
})
