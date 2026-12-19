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
  if (question.includes('plan treningowy')) {
    const look = (id: string, name: string, input: unknown) => call(`toolu_${id}_${request.messages.length}`, name, input)
    if (lookups === 0) return { content: [text('Sprawdzę ćwiczenia i produkty.'), look('squat', 'search_exercises', { name: 'przysiad goblet', muscle: 'any', equipment: 'any' }), look('plank', 'search_exercises', { name: 'plank', muscle: 'any', equipment: 'any' }), look('rice', 'search_foods', { name: 'ryż biały gotowany' })] }
    if (lookups === 1) {
      const [squats, planks, foods] = blocksOf(request.messages.at(-1)?.content ?? []).map((block) => JSON.parse(String(block.content)))
      return {
        content: [
          look('program', 'propose_program', { name: 'Dwa dni w domu', note: 'Na początek, około 30 minut.', days: [{ name: 'Dzień A', weekdays: [2, 5], exercises: [{ exerciseId: squats.exercises[0].exerciseId, sets: 3, repMin: 8, repMax: 12, targetRir: 2, restSec: 120 }, { exerciseId: planks.exercises.find((exercise: { tracking: string }) => exercise.tracking === 'duration').exerciseId, sets: 3, repMin: 20, repMax: 40, restSec: 60 }] }] }),
          look('own', 'propose_exercise', { name: 'Przysiad z plecakiem', equipment: 'other', tracking: 'weight_reps', primaryMuscles: ['quadriceps'], secondaryMuscles: ['glutes'] }),
          look('recipe', 'propose_recipe', { name: 'Ryż po treningu', ingredients: [{ foodId: foods[0].foodId, grams: 400, measure: { count: 2, unit: 'cup' } }], steps: [{ text: 'Podgrzej ryż na patelni.', timerMin: 5 }, { text: 'Podawaj od razu.' }], minutes: 10, servings: 2 })
        ]
      }
    }
    return { content: [text('Na kartach są plan, ćwiczenie i przepis.')] }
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
