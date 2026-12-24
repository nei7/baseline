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

/** What the last tool answered. */
const lastResult = (request: SentRequest): string => String(blocksOf(request.messages.at(-1)?.content ?? []).find((block) => block.type === 'tool_result')?.content ?? '')

const task = (title: string, date: string, time: string | null) => ({ kind: 'task', title, notes: null, date, time, durationMin: 20, priority: 'normal', energy: 'low', repeat: null })

/** What is on the pages of the leaflet in offers.spec.ts: an upright one, and one on its side, which is cut off the first time. */
const PAGES = {
  upright: [
    { name: 'Marchew polska luz', product: 'marchew', category: 'vegetables', amount: 1000, unit: 'g', priceGr: 249, regularPriceGr: 399, condition: null, validFrom: null, validTo: null },
    { name: 'Masło ekstra 82% Łąka', product: 'masło', category: 'dairy_eggs', amount: 200, unit: 'g', priceGr: 599, regularPriceGr: null, condition: 'z aplikacją', validFrom: null, validTo: null },
    { name: 'Papryka czerwona', product: 'papryka czerwona', category: 'vegetables', amount: 1000, unit: 'g', priceGr: null, regularPriceGr: null, condition: null, validFrom: null, validTo: null }
  ],
  onItsSide: [{ name: 'Kurczak, pierś bez skóry', product: 'pierś z kurczaka', category: 'poultry', amount: 1000, unit: 'g', priceGr: 1799, regularPriceGr: null, condition: null, validFrom: null, validTo: null }]
}
let cutOff = false

/** On the pages of the leaflet the server loads by itself, which the stand-ins of the shops send as PNG. */
let loaded = 0
/** Where the cheese is on the page drawn in e2e-server.ts. */
const BOX = { left: 95, top: 175, right: 430, bottom: 545 }
const loadedPage = (): Reply => {
  loaded++
  return { content: [text(JSON.stringify({ offers: [{ name: `Twaróg półtłusty strona ${loaded}`, product: 'twaróg', category: 'dairy_eggs', amount: 250, unit: 'g', priceGr: 399, regularPriceGr: null, condition: null, validFrom: null, validTo: null, box: BOX }] }))] }
}

/** The width and height of a JPEG stand in its frame header, after the blocks before it. */
function isUpright(jpeg: Buffer): boolean {
  let at = 2
  while (at < jpeg.length && ![0xc0, 0xc1, 0xc2].includes(jpeg[at + 1]!)) at += 2 + jpeg.readUInt16BE(at + 2)
  return jpeg.readUInt16BE(at + 5) > jpeg.readUInt16BE(at + 7)
}

function leafletPage(image: Block): Reply {
  const upright = isUpright(Buffer.from((image.source as { data: string }).data, 'base64'))
  if (!upright && !cutOff) {
    cutOff = true
    return { content: [text('{"offers":[{"name":"Kur')], stop: 'max_tokens' }
  }
  return { content: [text(JSON.stringify({ offers: upright ? PAGES.upright : PAGES.onItsSide }))] }
}

/** Which product each offer of a loaded leaflet is: always the first that was found. */
function matched(request: SentRequest): Reply {
  const asked = String(blocksOf(request.messages[0]!.content)[0]?.text ?? '')
  const offers = [...asked.matchAll(/^(\d+)\. .*\n {3}a: /gm)].map(([, number]) => ({ offer: Number(number), candidate: 'a' }))
  return { content: [text(JSON.stringify({ matches: offers }))] }
}

/** The numbered lines of a list the model is given. */
const numbered = (list: string) => [...list.matchAll(/^(\d+)\. (.+)$/gm)].map(([, number, name]) => ({ number: Number(number), name: name! }))

/** Two dishes out of the picked products, made of foods under the numbers they were listed with. */
function composed(request: SentRequest): Reply {
  const foods = numbered(String((request.system as Block[])[1]?.text))
  const [products = '', portions] = String(blocksOf(request.messages[0]!.content)[0]?.text).split('\n\n')
  const picked = numbered(products)
  const people = Number(/\d+/.exec(portions ?? '')?.[0])
  const thing = (name: string, grams: number, product: string | null = null, measure: { count: number; unit: string } | null = null) => ({
    food: foods.find((food) => food.name === name)!.number,
    product: (product !== null && picked.find((other) => other.name.startsWith(product))?.number) || null,
    grams: grams * people,
    measure: measure && { ...measure, count: measure.count * people }
  })
  const pasta = () => thing('Makaron spaghetti pełnoziarnisty, suchy', 80, 'Makaron')
  const pepper = (grams: number) => thing('Papryka czerwona, surowa', grams, 'Papryka')
  const step = (words: string, timerMin: number | null = null) => ({ text: words, timerMin })
  const recipes = [
    {
      name: 'Makaron z pieczoną papryką',
      minutes: 35,
      ingredients: [pasta(), pepper(150), thing('Czosnek, surowy', 5, null, { count: 1, unit: 'clove' }), thing('Oliwa z oliwek', 10, null, { count: 1, unit: 'tbsp' })],
      steps: [step('Pokrój paprykę w paski, skrop oliwą i piecz w 200°C, aż zmięknie.', 20), step('Ugotuj makaron.', 10), step('Wymieszaj wszystko z przeciśniętym czosnkiem.')]
    },
    { name: 'Sałatka makaronowa', minutes: 20, ingredients: [pasta(), pepper(75), thing('Ogórek ze skórką, surowy', 60)], steps: [step('Ugotuj i ostudź makaron.', 10), step('Dodaj pokrojone warzywa.')] }
  ]
  return { content: [text(JSON.stringify({ recipes }))] }
}

/** The review of a week: a paragraph for every part, of which the server keeps those that have numbers, and one about the phone and coding when the request holds the model to it. */
function reviewed(request: SentRequest): Reply {
  const heldTo = (request.output_config as { format?: { schema?: { required?: string[] } } } | undefined)?.format?.schema?.required ?? []
  const sections = [
    { area: 'habits', text: 'Nawyki pojawiały się w tym tygodniu regularnie.' },
    { area: 'plan', text: 'Zadania z planu znikały jedno po drugim.' },
    { area: 'training', text: 'Trening odbył się zgodnie z planem.' },
    { area: 'nutrition', text: 'Jedzenie było zapisywane w większość dni.' },
    { area: 'sleep', text: 'Sen mieścił się w tym, co u Ciebie zwykłe.' },
    { area: 'movement', text: 'Kroków było podobnie jak zwykle.' },
    { area: 'mood', text: 'Nastrój trzymał się równo przez cały tydzień.' }
  ]
  return {
    content: [
      text(
        JSON.stringify({
          headline: 'Tydzień z kilkoma zrobionymi rzeczami.',
          overview: 'To był spokojny tydzień. Najwięcej działo się w jego środku.',
          sections,
          good: ['Udało się odhaczyć zadania.', 'Check-in pojawił się w tym tygodniu.'],
          noticed: ['Najwięcej działo się po południu.'],
          suggestions: ['W poniedziałek zacznij od jednej małej rzeczy.'],
          ...(heldTo.includes('time') ? { time: 'Telefon był odblokowany mniej więcej tyle, co zwykle.' } : {})
        })
      )
    ]
  }
}

function reply(request: SentRequest): Reply {
  const image = request.messages.flatMap((message) => blocksOf(message.content)).find((block) => block.type === 'image')
  if (image) return (image.source as { media_type: string }).media_type === 'image/png' ? loadedPage() : leafletPage(image)
  const told = JSON.stringify(request.system ?? '')
  if (told.includes('You match offers')) return matched(request)
  if (told.includes('You compose recipes')) return composed(request)
  if (told.includes('You write the review of a week')) return reviewed(request)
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
  if (question.includes('promocj')) {
    if (lookups === 0) return { content: [call(`toolu_offers_${request.messages.length}`, 'get_offers', { query: 'marchew', category: 'any', claims: [] })] }
    if (lookups === 1) {
      const { count } = JSON.parse(lastResult(request)) as { count: number }
      const items = [{ name: 'Marchew', foodId: '', grams: 1000, pieces: 0 }, { name: 'Imbir', foodId: '', grams: 0, pieces: 1 }]
      return { content: [text(count > 0 ? 'Marchew jest teraz w promocji.' : 'Nie widzę promocji.'), call(`toolu_shop_${request.messages.length}`, 'propose_shopping', { items })] }
    }
    return { content: [text('Na karcie są zakupy na zupę.')] }
  }
  if (question.includes('przepis')) {
    if (lookups === 0) return { content: [call(`toolu_find_${request.messages.length}`, 'search_foods', { name: 'marchew' })] }
    if (lookups === 1) {
      const [carrot] = JSON.parse(lastResult(request)) as { foodId: string }[]
      const recipe = { name: 'Surówka z marchwi', servings: 2, minutes: 10, ingredients: [{ foodId: carrot!.foodId, grams: 300 }], steps: [{ text: 'Zetrzyj marchew.' }, { text: 'Dopraw do smaku.' }] }
      return { content: [call(`toolu_recipe_${request.messages.length}`, 'propose_recipe', recipe)] }
    }
    return { content: [text('Na karcie jest przepis.')] }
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
