/** Other assistants the person connects to the app themselves: what each may read, add and change. */
import { ASSISTANT_DATA, DEFAULT_ALLOW } from './assistant'

/**
 * The parts of a person's data a connection can be allowed to read, one switch each: those of the
 * assistant of the app, and three it does not read. Whatever a connection reads leaves the server
 * for the assistant the person connected, so nothing is on before they say so.
 *
 * `body` is the part of the assistant: nights and steps of each day, from devices. Body weight and
 * circumferences are `measurements`. Until 2026-12-23 both went by `body`, so one switch opened both.
 */
export const CONNECTION_DATA = [...ASSISTANT_DATA, 'sleep', 'signals', 'measurements'] as const
export type ConnectionData = (typeof CONNECTION_DATA)[number]
export type ConnectionAllow = Record<ConnectionData, boolean>

/** Where the switches stand on the screen that asks: what the assistant of the app does not read waits for a decision of its own. */
export const DEFAULT_CONNECTION_ALLOW: ConnectionAllow = { ...DEFAULT_ALLOW, sleep: false, signals: false, measurements: false }

/** add: something new, or a day ticked off. edit: something that was there is different now, and what it was is kept. */
export const CHANGE_KINDS = ['add', 'edit'] as const
export type ChangeKind = (typeof CHANGE_KINDS)[number]

/** What a connection can change. */
export const CHANGE_TARGETS = ['plan_item', 'program', 'recipe', 'exercise'] as const
export type ChangeTarget = (typeof CHANGE_TARGETS)[number]

/** The beginning of every key of a connection: it says what it is, so that one found in a file or in a log is easy to recognise. */
export const CONNECTION_KEY_PREFIX = 'baseline_mcp_'
