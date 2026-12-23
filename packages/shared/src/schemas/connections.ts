/** Connections of other assistants: their switches, their keys, and what they added and changed. */
import { z } from 'zod'
import { CHANGE_KINDS, CONNECTION_DATA } from '../domain/connections'
import { IdSchema, InstantSchema } from './common'

const allowFields = {
  plan: z.boolean(),
  habits: z.boolean(),
  training: z.boolean(),
  nutrition: z.boolean(),
  shopping: z.boolean(),
  mood: z.boolean(),
  journal: z.boolean(),
  sleep: z.boolean(),
  signals: z.boolean(),
  body: z.boolean()
}

export const ConnectionAllowSchema = z
  .object({ ...allowFields, measurements: z.boolean(), screen: z.boolean(), coding: z.boolean() } satisfies Record<(typeof CONNECTION_DATA)[number], z.ZodBoolean>)
  .meta({ id: 'ConnectionAllow' })

/** As it is sent. A page from before a switch existed leaves it out: on a connection that is there the switch stays as it was, and on a new one it is off. */
export const ConnectionAllowInputSchema = z
  .object({ ...allowFields, measurements: z.boolean().optional(), screen: z.boolean().optional(), coding: z.boolean().optional() })
  .meta({ id: 'ConnectionAllowInput' })

const settings = {
  name: z.string().trim().min(1).max(60).describe('What the person calls it, such as "Claude on the phone"'),
  /** The person agreed that what the switches allow is read by the assistant they connect with this key. */
  allow: ConnectionAllowInputSchema,
  mayWrite: z.boolean().describe('It may add new things and tick off habits and tasks, in the parts it may read'),
  mayEdit: z.boolean().describe('It may change tasks and events, training plans, recipes and own exercises, in the parts it may read')
}

export const ConnectionInputSchema = z.object(settings).meta({ id: 'ConnectionInput' })
export type ConnectionInput = z.infer<typeof ConnectionInputSchema>

export const NewConnectionSchema = z.object({ id: IdSchema, ...settings }).meta({ id: 'NewConnection' })
export type NewConnection = z.infer<typeof NewConnectionSchema>

export const ConnectionSchema = z
  .object({
    id: IdSchema,
    ...settings,
    allow: ConnectionAllowSchema,
    usedAt: InstantSchema.nullable().describe('When an assistant last came with its key. null: never'),
    createdAt: InstantSchema
  })
  .meta({ id: 'Connection' })
export type Connection = z.infer<typeof ConnectionSchema>

export const ConnectionListSchema = z.object({ items: z.array(ConnectionSchema) }).meta({ id: 'ConnectionList' })

/** The answer to adding a connection or renewing its key: the only time the key can be read. */
export const ConnectionKeySchema = z
  .object({ connection: ConnectionSchema, key: z.string().describe('Sent as `Authorization: Bearer <key>` to /api/mcp. Shown only now') })
  .meta({ id: 'ConnectionKey' })
export type ConnectionKey = z.infer<typeof ConnectionKeySchema>

/** One thing a connection added or changed. */
export const ConnectionChangeSchema = z
  .object({
    id: IdSchema,
    kind: z.enum(CHANGE_KINDS),
    tool: z.string().describe('The tool the assistant called, such as add_meal'),
    label: z.string().describe('What it was about: the name of the thing, or of the things'),
    createdAt: InstantSchema,
    restoredAt: InstantSchema.nullable().describe('When the person put back what was there before. null: never'),
    canRestore: z.boolean().describe('Whether what was there before can be put back: only the latest change of a thing, and only while the thing is as that change left it')
  })
  .meta({ id: 'ConnectionChange' })
export type ConnectionChange = z.infer<typeof ConnectionChangeSchema>

export const ConnectionChangeListSchema = z.object({ items: z.array(ConnectionChangeSchema) }).meta({ id: 'ConnectionChangeList' })
