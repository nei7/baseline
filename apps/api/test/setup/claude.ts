/**
 * A stand-in for the Claude API: answers requests of the real SDK in the real wire format, from a
 * script. The API tests hand it to the SDK as `fetch`; the end-to-end server listens with it.
 */

/** A block of an answer, the way the API sends it. */
export type Block = { type: string, [key: string]: unknown }

export interface Reply {
  content: Block[]
  stop?: string
  /** Break the connection after this many events. */
  cutAfter?: number
  status?: number
  usage?: Record<string, unknown>
}

export interface SentRequest {
  model: string
  system: unknown
  tools?: { name: string, strict?: boolean, input_schema: unknown }[]
  messages: { role: string, content: string | Block[] }[]
  stream?: boolean
  [key: string]: unknown
}

export const text = (words: string): Block => ({ type: 'text', text: words })
export const thinking = (signature: string): Block => ({ type: 'thinking', thinking: '', signature })
export const call = (id: string, name: string, input: unknown = {}): Block => ({ type: 'tool_use', id, name, input })

let count = 0

function messageOf(request: SentRequest, reply: Reply) {
  count++
  return {
    id: `msg_stand_in_${process.pid}_${count}`,
    type: 'message',
    role: 'assistant',
    model: request.model,
    content: reply.content,
    stop_reason: reply.stop ?? (reply.content.some((block) => block.type === 'tool_use') ? 'tool_use' : 'end_turn'),
    stop_sequence: null,
    stop_details: null,
    usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 1000, cache_creation_input_tokens: 200, ...reply.usage }
  }
}

/** The events a streamed answer arrives as. */
function eventsOf(message: ReturnType<typeof messageOf>): { type: string, [key: string]: unknown }[] {
  const events: { type: string, [key: string]: unknown }[] = [{ type: 'message_start', message: { ...message, content: [], stop_reason: null, usage: { ...message.usage, output_tokens: 1 } } }]
  for (const [index, block] of message.content.entries()) {
    if (block.type === 'text') {
      const words = String(block.text)
      const half = Math.ceil(words.length / 2)
      events.push({ type: 'content_block_start', index, content_block: { type: 'text', text: '' } })
      for (const part of [words.slice(0, half), words.slice(half)]) if (part) events.push({ type: 'content_block_delta', index, delta: { type: 'text_delta', text: part } })
    } else if (block.type === 'tool_use') {
      events.push({ type: 'content_block_start', index, content_block: { ...block, input: {} } })
      events.push({ type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } })
    } else if (block.type === 'thinking') {
      events.push({ type: 'content_block_start', index, content_block: { type: 'thinking', thinking: '', signature: '' } })
      events.push({ type: 'content_block_delta', index, delta: { type: 'signature_delta', signature: block.signature } })
    } else {
      events.push({ type: 'content_block_start', index, content_block: block })
    }
    events.push({ type: 'content_block_stop', index })
  }
  events.push({ type: 'message_delta', delta: { stop_reason: message.stop_reason, stop_sequence: null, stop_details: null }, usage: message.usage })
  events.push({ type: 'message_stop' })
  return events
}

/** The response of the API to a request, for one step of a script. */
export function respond(request: SentRequest, reply: Reply, pause: () => Promise<void> = async () => {}): Response {
  if (reply.status) return Response.json({ type: 'error', error: { type: 'api_error', message: 'stand-in' } }, { status: reply.status, headers: { 'x-should-retry': 'false' } })
  const message = messageOf(request, reply)
  if (!request.stream) return Response.json(message)
  const events = eventsOf(message)
  const encoder = new TextEncoder()
  const body = new ReadableStream({
    async start(controller) {
      for (const [index, event] of events.entries()) {
        if (index === reply.cutAfter) return controller.error(new Error('connection lost'))
        controller.enqueue(encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`))
        await pause()
      }
      controller.close()
    }
  })
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } })
}
