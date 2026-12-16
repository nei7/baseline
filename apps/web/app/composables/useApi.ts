import { type ApiClient, createApiClient } from '@baseline/api-client'

let client: ApiClient | undefined

/** The typed client of the API. One instance: it holds no state besides its address. */
export function useApi(): ApiClient {
  return (client ??= createApiClient())
}
