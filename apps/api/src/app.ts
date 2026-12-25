/** HTTP application: middleware, error handling, the endpoint table, and the generated OpenAPI document. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { serveStatic } from '@hono/node-server/serve-static'
import { OpenAPIHono } from '@hono/zod-openapi'
import { Scalar } from '@scalar/hono-api-reference'
import { bodyLimit } from 'hono/body-limit'
import { HTTPException } from 'hono/http-exception'
import { secureHeaders } from 'hono/secure-headers'
import { CLIENT_IP_HEADER, SESSION_TOKEN_HEADER, auth } from './auth/auth'
import { slowDownGuessing } from './auth/guessing'
import { config } from './config'
import { MCP_PATH, serveMcp } from './connections/mcp'
import { LEAFLET_PATH } from './offers/contract'
import { PICTURES_PATH } from './pictures/contract'
import type { AppEnv } from './context'
import { endpoints } from './endpoints'
import { clientIp } from './http/client-ip'
import { ApiError, problemResponse } from './http/errors'
import { isAllowedOrigin } from './http/origins'
import { webHeaders } from './http/web-headers'

/** JSON bodies are small; file uploads get their own, larger limit on their own route. */
const MAX_BODY_BYTES = 1024 * 1024
/** For what comes as a picture: a page of a leaflet, a photograph of an exercise or a dish. */
const MAX_PAGE_BYTES = 4 * MAX_BODY_BYTES

const quiet = process.env.VITEST !== undefined || process.env.NODE_ENV === 'test'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

export function createApp() {
  const app = new OpenAPIHono<AppEnv>({
    defaultHook: (result, c) => {
      if (result.success) return
      return problemResponse(
        c,
        422,
        'validation_error',
        'The request does not match the API contract. See `issues` for the offending fields.',
        result.error.issues.map((issue) => ({ path: issue.path.map(String).join('.'), message: issue.message }))
      )
    }
  })

  app.use('*', async (c, next) => {
    const started = performance.now()
    await next()
    const elapsed = performance.now() - started
    c.header('Server-Timing', `app;dur=${elapsed.toFixed(1)}`)
    if (!quiet) console.log(`${c.req.method} ${c.req.path} ${c.res.status} ${elapsed.toFixed(0)}ms`)
  })

  app.use('/api/*', secureHeaders())

  // The browser reaches the API only through the app's own origin, so no cross-origin access is
  // offered at all. A request that changes something and names another origin is a forgery attempt;
  // one that names none (a script, a test, later the mobile app) carries no browser cookies to abuse.
  app.use('/api/*', async (c, next) => {
    const origin = c.req.header('origin')
    if (!SAFE_METHODS.has(c.req.method) && origin !== undefined && !isAllowedOrigin(origin)) {
      return problemResponse(c, 403, 'forbidden', `Requests from ${origin} are not accepted.`)
    }
    await next()
  })

  const atMost = (maxSize: number) => bodyLimit({ maxSize, onError: (c) => problemResponse(c, 422, 'validation_error', `The request body is larger than ${maxSize / MAX_BODY_BYTES} MB.`) })
  const [usualLimit, pageLimit] = [atMost(MAX_BODY_BYTES), atMost(MAX_PAGE_BYTES)]
  app.use('/api/*', (c, next) => (c.req.path === LEAFLET_PATH || c.req.path.startsWith(PICTURES_PATH) ? pageLimit : usualLimit)(c, next))

  app.use('/api/auth/sign-in/*', slowDownGuessing)

  // Logging in, logging out, the session: Better Auth serves its own routes.
  app.on(['GET', 'POST'], '/api/auth/*', async (c) => {
    // Set here, whatever the caller wrote in it: its limits are counted per address.
    const headers = new Headers(c.req.raw.headers)
    headers.set(CLIENT_IP_HEADER, clientIp(c))
    const response = await auth.handler(new Request(c.req.raw, { headers }))
    // A browser keeps its session in a cookie that no script can read, and must not be handed the
    // same thing in a header that every script can. It always says it is a browser: these two
    // headers are its own, and a script can neither remove nor change them.
    if (!response.headers.has(SESSION_TOKEN_HEADER) || !(headers.has('origin') || headers.has('sec-fetch-site'))) return response
    const kept = new Headers(response.headers)
    kept.delete(SESSION_TOKEN_HEADER)
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: kept })
  })

  // Another assistant the person connected talks to the app here, in JSON-RPC, which is why this is
  // not a route of the contract. The key of a connection is the only thing that opens it.
  app.all(MCP_PATH, serveMcp)

  app.openAPIRegistry.registerComponent('securitySchemes', 'session', {
    type: 'apiKey',
    in: 'cookie',
    name: 'better-auth.session_token',
    description: 'Session cookie set by POST /api/auth/sign-in/email'
  })

  app.openAPIRegistry.registerComponent('securitySchemes', 'bearer', {
    type: 'http',
    scheme: 'bearer',
    description: 'The same session for an app without cookies: the value of the Set-Auth-Token header of the login'
  })

  app.openAPIRegistry.registerComponent('securitySchemes', 'trackerKey', {
    type: 'http',
    scheme: 'bearer',
    description: 'The key of one tracker (`baseline_…`), made in the settings of the app. It sends the nights of that tracker and opens nothing else.'
  })

  for (const endpoint of endpoints) app.openapi(endpoint.route, endpoint.handler)

  app.get('/api/openapi.json', (c) => c.json(buildOpenApiDocument(app)))
  app.get('/api/docs', Scalar({ url: '/api/openapi.json', pageTitle: 'Baseline API' }))

  app.notFound((c) => {
    if (c.req.path.startsWith('/api/') || c.req.path === '/api') {
      return problemResponse(c, 404, 'not_found', `No route for ${c.req.method} ${c.req.path}. The API reference is at /api/docs.`)
    }
    return c.text('Not found', 404)
  })

  app.onError((error, c) => {
    if (error instanceof ApiError) return problemResponse(c, error.status, error.code, error.message, error.issues)
    if (error instanceof HTTPException) {
      // Thrown by Hono itself, for example for a body that is not valid JSON.
      return error.status === 400
        ? problemResponse(c, 400, 'validation_error', error.message || 'Malformed request.')
        : problemResponse(c, 500, 'internal_error', 'Unexpected error.')
    }
    console.error(`[error] ${c.req.method} ${c.req.path}`, error)
    return problemResponse(c, 500, 'internal_error', 'Unexpected error. The details are in the server log.')
  })

  if (config.webDist) serveWebApp(app, config.webDist)

  return app
}

/**
 * The production image carries the built web app; this serves it from the same origin as the API.
 * Any path that is not a file gets index.html, because the app does its own routing in the browser.
 */
function serveWebApp(app: OpenAPIHono<AppEnv>, root: string) {
  const indexFile = join(root, 'index.html')
  if (!existsSync(indexFile)) {
    console.warn(`[web] WEB_DIST is set to ${root}, but there is no index.html in it; the web app is not served`)
    return
  }
  const index = readFileSync(indexFile, 'utf8')
  const headers = webHeaders(root)
  app.use('*', async (c, next) => (c.req.path.startsWith('/api/') ? next() : headers(c, next)))
  app.use('*', async (c, next) => {
    if (c.req.path.startsWith('/api/')) return next()
    return serveStatic({ root })(c, next)
  })
  app.get('*', (c) => {
    if (c.req.path.startsWith('/api/')) return c.notFound()
    // Never cached: it names the hashed files of the current build.
    return c.html(index, 200, { 'Cache-Control': 'no-cache' })
  })
}

/** The contract as an OpenAPI 3.1 document. Deterministic: openapi/openapi.json is a committed copy of this. */
export function buildOpenApiDocument(app: OpenAPIHono<AppEnv>) {
  return app.getOpenAPI31Document({
    openapi: '3.1.0',
    info: {
      title: 'Baseline API',
      version: config.version,
      description: [
        'The backend of Baseline: habits, strength training, nutrition, journal, planner and an AI assistant.',
        '',
        'Everything under `/api/v1` needs a session unless its description says otherwise. Sessions are created by',
        'Better Auth under `/api/auth` (`POST /api/auth/sign-in/email`, `POST /api/auth/sign-out`,',
        '`GET /api/auth/get-session`); those routes are not part of this document.',
        '',
        'Rows are created with ids chosen by the client (UUIDv7), so a request repeated after a lost connection',
        'writes the same row again instead of a second one. Days are `YYYY-MM-DD` in the time zone of the person.',
        'Errors are RFC 9457 problem documents; `code` is the stable, machine-readable reason.',
        '',
        'An assistant the person connected talks to the MCP server at `/api/mcp`, with the key of its connection as',
        '`Authorization: Bearer baseline_mcp_…`. That route speaks JSON-RPC and is not part of this document either.'
      ].join('\n')
    },
    servers: [{ url: '/', description: 'This server' }],
    tags: [
      { name: 'meta', description: 'Liveness' },
      { name: 'account', description: 'The logged-in person, their profile and invitations' },
      { name: 'progress', description: 'Experience points and levels, achievements, weekly challenges and goals' },
      { name: 'reminders', description: 'Reminders and the devices they are sent to' },
      { name: 'today', description: 'The first screen: a day in one answer, and its mode' },
      { name: 'habits', description: 'Habits, their schedule history and daily logs' },
      { name: 'checkins', description: 'The daily check-in: mood, energy, stress, sleep' },
      { name: 'training', description: 'Strength training: exercises, plans, workouts and what is read back from them' },
      { name: 'body', description: 'Body weight and circumferences' },
      { name: 'nights', description: 'Nights measured by straps and watches (sleep, resting heart rate, its variability, breathing), and the trackers that send them' },
      { name: 'signals', description: 'Steps and the pulse through the day and in a workout, put together from all the trackers that measured them' },
      { name: 'scores', description: 'The scores of a day: of its night, of the recovery after it, of the load on a scale of 0 to 21 and of the stress of the body. Worked out when read, by formulas of this app' },
      { name: 'aims', description: 'The aims a person sets for their days and weeks (sleep, steps, workouts, food), and the points of those that are met' },
      { name: 'time', description: 'How a day was spent: the time a phone was in use, coding as WakaTime counts it, and both on one clock with sleep, workouts, the plan and steps' },
      { name: 'mind', description: 'The journal' },
      { name: 'nutrition', description: 'Foods, recipes, the meal diary and daily targets' },
      { name: 'meal plans', description: 'Days of eating under a name: what is in them, how good they are for health, and dishes for the empty meals' },
      { name: 'pictures', description: "Photographs of the person's own exercises, dishes and steps of recipes" },
      { name: 'shopping', description: 'The shopping lists' },
      { name: 'shops', description: 'Shops nearby, from OpenStreetMap, and the ones the person goes to' },
      { name: 'offers', description: 'Offers of shops: typed in, or read from the pages of a leaflet' },
      { name: 'shop products', description: 'What the chains sell, on offer or not, from their own sites and those who deliver from their shops' },
      { name: 'prices', description: 'Prices outside offers: those paid, those on the site of a chain, those before an offer, and a copy of Open Prices' },
      { name: 'planner', description: 'Tasks and events, and what else falls on the days of a calendar' },
      { name: 'assistant', description: 'Conversations with the model, what it proposes, and the summaries it writes' },
      { name: 'connections', description: 'Other assistants the person connected over MCP: what each may read, add and change, its key, and what it did' }
    ]
  })
}
