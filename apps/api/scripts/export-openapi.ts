/** Writes the contract to openapi/openapi.json. Run with `pnpm contract` after any change to a route or a schema. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { buildOpenApiDocument, createApp } from '../src/app'
import { closeDb } from '../src/db/client'

const document = buildOpenApiDocument(createApp())
mkdirSync('openapi', { recursive: true })
writeFileSync('openapi/openapi.json', JSON.stringify(document, null, 2) + '\n')

const operations = Object.values(document.paths ?? {}).flatMap((path) => Object.keys(path ?? {}))
console.log(`openapi/openapi.json written: ${operations.length} operations, ${Object.keys(document.components?.schemas ?? {}).length} schemas`)

// Importing the app creates the connection pool; nothing was queried, but it must be closed for the script to end.
await closeDb()
