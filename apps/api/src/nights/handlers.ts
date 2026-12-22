import { NightDetailSchema, NightListSchema, NightsSavedSchema, TrackerKeySchema, TrackerListSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import {
  TrackerRemovedSchema,
  type addTrackerRoute,
  type chooseTrackerRoute,
  type exportNightsRoute,
  type getNightRoute,
  type joinTrackerRoute,
  type listNightsRoute,
  type listTrackersRoute,
  type removeTrackerRoute,
  type renewTrackerKeyRoute,
  type syncNightsRoute
} from './contract'
import { getNight } from './detail'
import { listNights, syncNights } from './service'
import { nightsTable } from './spreadsheet'
import { addTracker, chooseTracker, joinTracker, listTrackers, removeTracker, renewKey } from './trackers'

export const listNightsHandler: RouteHandler<typeof listNightsRoute, AppEnv> = async (c) => {
  const { from, to } = c.req.valid('query')
  return ok(c, NightListSchema, { items: await listNights(c.get('user').id, from, to) })
}

export const exportNightsHandler: RouteHandler<typeof exportNightsRoute, AppEnv> = async (c) =>
  c.body(await nightsTable(c.get('user').id), 200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="baseline-noce-${new Date().toISOString().slice(0, 10)}.csv"`,
    'Cache-Control': 'no-store'
  })

export const getNightHandler: RouteHandler<typeof getNightRoute, AppEnv> = async (c) => ok(c, NightDetailSchema, await getNight(c.get('user').id, c.req.valid('param').date))

export const syncNightsHandler: RouteHandler<typeof syncNightsRoute, AppEnv> = async (c) => ok(c, NightsSavedSchema, await syncNights(c.get('sender'), c.req.valid('json')))

export const listTrackersHandler: RouteHandler<typeof listTrackersRoute, AppEnv> = async (c) => ok(c, TrackerListSchema, { items: await listTrackers(c.get('user').id) })

export const addTrackerHandler: RouteHandler<typeof addTrackerRoute, AppEnv> = async (c) => ok(c, TrackerKeySchema, await addTracker(c.get('user').id, c.req.valid('json')))

export const renewTrackerKeyHandler: RouteHandler<typeof renewTrackerKeyRoute, AppEnv> = async (c) =>
  ok(c, TrackerKeySchema, await renewKey(c.get('user').id, c.req.valid('param').id))

export const chooseTrackerHandler: RouteHandler<typeof chooseTrackerRoute, AppEnv> = async (c) => {
  const { id, signal } = c.req.valid('json')
  return ok(c, TrackerListSchema, { items: await chooseTracker(c.get('user').id, id, signal) })
}

export const joinTrackerHandler: RouteHandler<typeof joinTrackerRoute, AppEnv> = async (c) =>
  ok(c, TrackerListSchema, { items: await joinTracker(c.get('user').id, c.req.valid('param').id, c.req.valid('json').to) })

export const removeTrackerHandler: RouteHandler<typeof removeTrackerRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeTracker(c.get('user').id, id)
  return ok(c, TrackerRemovedSchema, { id })
}
