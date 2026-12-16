/**
 * Typed client of the Baseline API. The types in ./schema.d.ts are generated from the API's
 * OpenAPI document: after the contract changes run `pnpm contract` at the repository root, which
 * exports the document and regenerates this file. `pnpm check` fails when the two disagree.
 *
 * The generator needs the TypeScript 5 compiler API, which is why this package pins its own
 * TypeScript instead of using the one of the API or of the web app.
 */
import createClient, { type Client } from 'openapi-fetch'
import type { components, operations, paths } from './schema'

export type { components, operations, paths }

/** The named schemas of the contract: `Schemas['Me']`, `Schemas['Problem']`, ... */
export type Schemas = components['schemas']

export type ApiClient = Client<paths>

export interface ApiClientOptions {
  /** Empty for the web app, which lives on the same origin as the API. The mobile app passes the address of the server. */
  baseUrl?: string
  fetch?: typeof globalThis.fetch
  headers?: Record<string, string>
}

export function createApiClient(options: ApiClientOptions = {}): ApiClient {
  return createClient<paths>({
    baseUrl: options.baseUrl ?? '',
    fetch: options.fetch,
    headers: options.headers,
    // The session is a cookie of the app's own origin.
    credentials: 'same-origin'
  })
}

/** True for a body shaped like the API's error document. */
export function isProblem(value: unknown): value is Schemas['Problem'] {
  return typeof value === 'object' && value !== null && typeof (value as { code?: unknown }).code === 'string' && typeof (value as { status?: unknown }).status === 'number'
}
