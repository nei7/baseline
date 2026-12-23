/**
 * Contract tests: what the clients are promised must be what the server does.
 *
 *  1. openapi/openapi.json (committed, used by the client's codegen) equals what the code generates.
 *  2. Every operation is documented well enough to generate a client from.
 *  3. Every route that needs a session says so, and refuses a request without one.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildOpenApiDocument } from '../src/app'
import { endpointId, endpoints, needsSession } from '../src/endpoints'
import { app, connectionOf, createPerson } from './helpers'

const generated = JSON.parse(JSON.stringify(buildOpenApiDocument(app)))

/** A request that reaches the route with made-up ids, so that only the session decides the answer. */
function concretePath(path: string): string {
  return path.replace(/\{[^}]+\}/g, '0193c1d2-0000-7000-8000-000000000000')
}

describe('openapi document', () => {
  it('matches the committed openapi/openapi.json (run `pnpm contract` after changing a route or a schema)', () => {
    const committed = JSON.parse(readFileSync('openapi/openapi.json', 'utf8'))
    expect(generated).toEqual(committed)
  })

  it('is OpenAPI 3.1 and names the schemas the clients import', () => {
    expect(generated.openapi).toBe('3.1.0')
    for (const name of ['Problem', 'Me', 'Profile', 'Invite', 'CreatedInvite', 'InviteCheck', 'Progress', 'LevelProgress', 'Health']) {
      expect(generated.components.schemas[name], `schema ${name}`).toBeDefined()
    }
    expect(generated.components.securitySchemes.session).toBeDefined()
  })

  it('documents every endpoint with an operationId, a tag, a summary and its responses', () => {
    const seen = new Set<string>()
    for (const endpoint of endpoints) {
      const operation = generated.paths[endpoint.route.path]?.[endpoint.route.method]
      const label = endpointId(endpoint)
      expect(operation, `${label} is missing from the document`).toBeDefined()
      expect(operation.operationId, label).toBeTypeOf('string')
      expect(seen.has(operation.operationId), `duplicate operationId ${operation.operationId}`).toBe(false)
      seen.add(operation.operationId)
      expect(operation.tags?.length, label).toBeGreaterThan(0)
      expect(operation.summary, label).toBeTypeOf('string')
      expect(operation.responses['200'], label).toBeDefined()
      expect(operation.responses['422'], label).toBeDefined()
      expect(operation.responses['500'], label).toBeDefined()
      if (needsSession(endpoint)) expect(operation.responses['401'], `${label} needs a session but does not document 401`).toBeDefined()
    }
    const operations = Object.values(generated.paths).flatMap((path) => Object.keys(path as object))
    expect(operations).toHaveLength(endpoints.length)
  })

  it('uses only tags that the document describes', () => {
    const described = new Set(generated.tags.map((tag: { name: string }) => tag.name))
    for (const endpoint of endpoints) for (const tag of endpoint.route.tags ?? []) expect(described.has(tag), `tag ${tag} of ${endpointId(endpoint)}`).toBe(true)
  })
})

describe('sessions', () => {
  it('lets only the sending of nights in with the key of a tracker', () => {
    const byKey = endpoints.filter((endpoint) => endpoint.route.security?.some((scheme) => 'trackerKey' in scheme)).map(endpointId)
    expect(byKey).toEqual(['syncNights'])
  })

  it('keeps every route under /api/v1 behind a session, except the ones listed here', () => {
    const open = endpoints.filter((endpoint) => endpoint.route.path.startsWith('/api/v1/') && !needsSession(endpoint)).map(endpointId)
    // Adding a route to this list is a decision: it will answer anybody on the internet.
    expect(open).toEqual(['checkInvite'])
  })

  it('lets the key of a connection into no route of the contract: it opens the MCP server and nothing else', async () => {
    const { key } = await connectionOf(await createPerson(), { mayWrite: true, mayEdit: true })
    const guarded = endpoints.filter((endpoint) => needsSession(endpoint) || endpoint.route.security?.some((scheme) => 'trackerKey' in scheme))
    expect(guarded.length).toBeGreaterThan(100)
    for (const endpoint of guarded) {
      const response = await app.request(concretePath(endpoint.route.path), { method: endpoint.route.method.toUpperCase(), headers: { Authorization: `Bearer ${key}` } })
      expect(response.status, endpointId(endpoint)).toBe(401)
    }
  })

  it('answers 401 with a problem document when the session is missing', async () => {
    for (const endpoint of endpoints.filter(needsSession)) {
      const response = await app.request(concretePath(endpoint.route.path), { method: endpoint.route.method.toUpperCase() })
      const label = endpointId(endpoint)
      expect(response.status, label).toBe(401)
      expect(response.headers.get('content-type'), label).toContain('application/problem+json')
      expect(await response.json(), label).toMatchObject({ status: 401, code: 'unauthorized', type: 'urn:baseline:problem:unauthorized' })
    }
  })
})
