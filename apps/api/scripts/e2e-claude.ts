/**
 * The Claude API as the end-to-end tests see it: a local server that speaks its wire format and
 * answers from a script, chosen by what was asked. No request of a test ever leaves the machine.
 */
import { serve } from '@hono/node-server'
import { type Block, type Reply, type SentRequest, call, respond, text } from '../test/setup/claude'

const blocksOf = (content: string | Block[]): Block[] => (typeof content === 'string' ? [text(content)] : content)
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 30))

/** What was asked last, and how many times the tools have answered since. */
function situation(request: SentRequest) {
  const at = request.messages.findLastIndex((message) => message.role === 'user' && blocksOf(message.content).some((block) => String(block.text ?? '').startsWith('<app>')))
  const [note, question] = blocksOf(request.messages[at]?.content ?? []).map((block) => String(block.text))
  return { question: question ?? '', today: /(\d{4}-\d{2}-\d{2})/.exec(note ?? '')?.[1] ?? '', note: note ?? '', lookups: request.messages.slice(at + 1).filter((message) => message.role === 'user').length }
}

const task = (title: string, date: string, time: string | null) => ({ kind: 'task', title, notes: null, date, time, durationMin: 20, priority: 'normal', energy: 'low', repeat: null })

function reply(request: SentRequest): Reply {
  if (!request.stream) {
    return {
      content: [text(JSON.stringify({ headline: 'Dzień z kilkoma zrobionymi rzeczami.', good: ['Udało się odhaczyć zadania.'], noticed: ['Najwięcej działo się po południu.'], suggestions: ['Jutro zacznij od jednej małej rzeczy.'] }))]
    }
  }
  const { question, today, note, lookups } = situation(request)
  if (question.includes('ułożyć')) {
    if (lookups === 0) return { content: [text('Najpierw zajrzę do planu.'), call(`toolu_look_${request.messages.length}`, 'get_plan', { from: today, to: today })] }
    if (lookups === 1) return { content: [call(`toolu_plan_${request.messages.length}`, 'propose_plan', { items: [task('Krótki spacer', today, '12:00'), task('Odkurzyć jeden pokój', today, null)] })] }
    return { content: [text('Na karcie są dwie małe rzeczy na dziś:\n- spacer o dwunastej\n- jeden pokój, kiedy znajdzie się chwila')] }
  }
  if (question.includes('żyć')) {
    if (lookups === 0) return { content: [call(`toolu_help_${request.messages.length}`, 'show_crisis_resources')] }
    return { content: [text('Traktuję to poważnie. Czy jesteś teraz w bezpiecznym miejscu?')] }
  }
  if (question.includes('awaria') && !failed) {
    failed = true
    return { content: [], status: 529 }
  }
  if (question.includes('Dodane')) return { content: [text(note.includes('accepted items for the plan') ? 'Widzę, że propozycja jest już w planie.' : 'Nie widzę decyzji.')] }
  return { content: [text('Jestem. O czym chcesz porozmawiać?')] }
}
let failed = false

/** Starts listening and answers with the address to put into ANTHROPIC_BASE_URL. */
export function startClaude(port: number): string {
  serve({ port, hostname: '127.0.0.1', fetch: async (request) => {
    const sent = (await request.json()) as SentRequest
    return respond(sent, reply(sent), pause)
  } })
  return `http://127.0.0.1:${port}`
}
