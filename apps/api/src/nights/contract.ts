/** Routes of nights measured by straps and watches, and of the trackers they come from. No logic here. */
import { LocalDateSchema, NightDetailSchema, NightListSchema, NightsInputSchema, NightsSavedSchema, TrackerChoiceSchema, TrackerIdSchema, TrackerInputSchema, TrackerJoinSchema, TrackerKeySchema, TrackerListSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'
import { requireSender } from './sender'

const guarded = { tags: ['nights'], security: sessionSecurity, middleware: [requireUser] }
const trackerParams = z.object({ id: TrackerIdSchema })

export const listNightsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/nights',
  operationId: 'listNights',
  summary: 'The nights that ended between two days, in order of day',
  description: 'Of a day measured by several trackers the night of the main one counts, and where it has none, that of the next.',
  request: { query: z.object({ from: LocalDateSchema, to: LocalDateSchema }) },
  responses: { 200: json(NightListSchema, 'At most one night a day, by the day the person woke up on'), ...sessionProblems }
})

export const exportNightsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/nights/export',
  operationId: 'exportNights',
  summary: 'Every night as a table for a spreadsheet, as a file',
  description: 'Semicolons between the cells and a comma in a number, the way a spreadsheet set to Polish reads it. Of a day measured by several trackers the nights of all of them are there.',
  responses: { 200: { description: 'The table', content: { 'text/csv': { schema: z.string() } } }, ...sessionProblems }
})

export const getNightRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/nights/{date}',
  operationId: 'getNight',
  summary: 'One night with what was measured through it: its stages by the half minute and the pulse',
  description: 'Of a day measured by several trackers it is the night that counts. Each piece of the pulse is from one tracker, the main one for the pulse or the next where that one measured nothing, whichever of them measured the night.',
  request: { params: z.object({ date: LocalDateSchema.describe('The day the person woke up on') }) },
  responses: { 200: json(NightDetailSchema, 'The night'), 404: problem('No night on this day'), ...sessionProblems }
})

export const syncNightsRoute = createRoute({
  tags: ['nights'],
  security: [{ trackerKey: [] }, ...sessionSecurity],
  middleware: [requireSender],
  method: 'put',
  path: '/api/v1/nights',
  operationId: 'syncNights',
  summary: 'Send the nights a tracker measured',
  description: [
    'The one route a tracker needs. With the key of a tracker the nights are its own; with a session `tracker` says whose they are.',
    '',
    'A night that is known already is replaced, and the same nights sent again change nothing, so it is fine to send the last weeks every time.',
    'A heart rate, its variability or breaths left out do not erase those sent before. The timeline of the stages is not kept that way: a night sent without one has none.'
  ].join('\n'),
  request: { body: jsonBody(NightsInputSchema) },
  responses: { 200: json(NightsSavedSchema, 'How many nights changed'), ...sessionProblems, 401: problem('Not logged in, or the key does not work') }
})

export const listTrackersRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/trackers',
  operationId: 'listTrackers',
  summary: 'What measures the person, the main tracker for sleep first',
  responses: { 200: json(TrackerListSchema, 'The trackers'), ...sessionProblems }
})

export const addTrackerRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/trackers',
  operationId: 'addTracker',
  summary: 'Add a tracker that sends its nights by itself; the key is in this answer only',
  request: { body: jsonBody(TrackerInputSchema) },
  responses: { 200: json(TrackerKeySchema, 'The tracker and its key'), 409: problem('A tracker with this id exists already'), ...sessionProblems }
})

export const renewTrackerKeyRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/trackers/{id}/key',
  operationId: 'renewTrackerKey',
  summary: 'Give a tracker a new key; the one before it stops working, and the nights stay',
  request: { params: trackerParams },
  responses: { 200: json(TrackerKeySchema, 'The tracker and its new key'), 404: problem('No such tracker'), ...sessionProblems }
})

export const chooseTrackerRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/trackers/main',
  operationId: 'chooseTracker',
  summary: 'Say which tracker counts where several measured the same',
  description: 'For sleep, steps and the pulse apart. Where the main one measured nothing, the next one fills in.',
  request: { body: jsonBody(TrackerChoiceSchema) },
  responses: { 200: json(TrackerListSchema, 'The trackers in their new order'), 404: problem('No such tracker'), ...sessionProblems }
})

export const joinTrackerRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/trackers/{id}/joined',
  operationId: 'joinTracker',
  summary: 'Show a tracker as one with another, or take it apart again',
  description: 'For nights of the same person from one strap that came in two ways, or from a strap and the one before it. Every night stays that of the tracker which measured it.',
  request: { params: trackerParams, body: jsonBody(TrackerJoinSchema) },
  responses: { 200: json(TrackerListSchema, 'The trackers in their new order'), 404: problem('No such tracker'), ...sessionProblems }
})

export const TrackerRemovedSchema = trackerParams.meta({ id: 'TrackerRemoved' })

export const removeTrackerRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/trackers/{id}',
  operationId: 'removeTracker',
  summary: 'Remove a tracker with all it measured and its key, and leave those joined to it; answers the same whether or not there was one',
  request: { params: trackerParams },
  responses: { 200: json(TrackerRemovedSchema, 'The tracker is gone'), ...sessionProblems }
})
