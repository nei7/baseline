import { SignalsSavedSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { ScreenForgottenSchema, type forgetScreenRoute, type syncScreenRoute } from './contract'
import { forgetScreen, syncScreen } from './service'

export const syncScreenHandler: RouteHandler<typeof syncScreenRoute, AppEnv> = async (c) => ok(c, SignalsSavedSchema, await syncScreen(c.get('user').id, c.req.valid('json')))

export const forgetScreenHandler: RouteHandler<typeof forgetScreenRoute, AppEnv> = async (c) => ok(c, ScreenForgottenSchema, { days: await forgetScreen(c.get('user').id) })
