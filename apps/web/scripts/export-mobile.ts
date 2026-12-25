/**
 * Everything the mobile app (apps/mobile) takes from here instead of writing it down again:
 *
 *   assets/i18n/pl.json            the texts of this app, word for word
 *   assets/content/content.json    crisis lines, the habit library, plans and the rest
 *   assets/exercises/*.webp        the drawings of exercises, the same files as in public/exercises
 *   assets/muscles/                the body and its muscles, the same files as in public/muscles
 *   test/fixtures/domain.json      what the rules written in TypeScript answer to many questions.
 *                                  The same rules are written in Dart, and have to answer the same.
 *
 *   tsx scripts/export-mobile.ts           write the files
 *   tsx scripts/export-mobile.ts --check   fail when the committed files are out of date
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import * as shared from '@baseline/shared'
import type { Exercise, ExerciseHistory, Food, Habit, HabitLogInput, MealPlanDay, MealPlanItem, PerformedSet, PlannerItem, Prescription, Program, Repeat, ShoppingItem, Signal, StepDay, TodayHabit, Tracker, TrainingPack, WeekFacts, Workout } from '@baseline/shared'
import { toBuy } from '../app/utils/buying'
import { linearScale, nearestIndex, niceAxis } from '../app/utils/chart'
import { stepFor, withLocalLog } from '../app/utils/habit-optimistic'
import { type ConditionDraft, type RuleDraft, canBeWeekly, draftOf, fieldProblem, fittedDraft, limitsFor, newCondition, readDraft, sourcesFor, tryChart, whensFor, withSource } from '../app/utils/habit-rule-form'
import { type Words, countedWords, readsRule, ruleAmountText, ruleNeeds, ruleNotes, ruleThreshold, ruleUnitOf, ruleUsualText, ruleWords, stillCounting, todayWords, wordsText } from '../app/utils/habit-rule-text'
import { weekdayLong, weekdayShort } from '../app/utils/habit-text'
import { problemKey, refusalKey } from '../app/utils/time-view'
import { averageDay, besideTarget, planDaysOf, planItemOf, withAmount } from '../app/utils/meal-plans'
import { minutesRange, weekNumbers } from '../app/utils/week'
import { LOAD_DAYS, amountText, loadBars, loadFrom, zoneParts } from '../app/utils/load'
import { SCORE_DAYS, SCORE_KINDS, aimShare, dayClockText, levelBars, ringShare, scoreBars, scoresFrom, stressBand, stressParts } from '../app/utils/scores'
import { BARS_DAYS, clockAxis, hourMarks, hoursAxis, hoursBars, meanPulse, stageColumns, stageMinutes, stageRows } from '../app/utils/night-charts'
import { NIGHT_METRICS, clockText, nightText, nightValue, usualText } from '../app/utils/nights'
import { formatDecimal, formatNutrient, parseDecimal } from '../app/utils/numbers'
import { formatMinutes, monthGrid, shiftMonth, timeRange } from '../app/utils/plan'
import { polishPlural } from '../app/utils/plural'
import { choicesFor, minuteText, stepLines } from '../app/utils/signals'
import * as timeView from '../app/utils/time-view'
import * as training from '../app/utils/training'

const MOBILE = resolve(import.meta.dirname, '../../mobile')

// ---- content ----------------------------------------------------------------------------------

const content = {
  crisis: shared.CRISIS_RESOURCES_PL,
  habits: { verifiedOn: shared.HABIT_LIBRARY_VERIFIED_ON, topics: shared.HABIT_TOPICS, formationSources: shared.HABIT_FORMATION_SOURCES, library: shared.HABIT_LIBRARY },
  // What the form of a rule is drawn from: the table of sources, the numbers around it, and the rules it offers to begin with.
  habitRules: { sources: shared.HABIT_SOURCES, nearWithin: shared.NEAR_WITHIN, maxConditions: shared.MAX_RULE_CONDITIONS, maxOnly: shared.MAX_RULE_ONLY, presets: shared.HABIT_RULE_PRESETS, about: { min: shared.FOCUS_MIN, s: shared.GLANCE_S, percent: Math.round((shared.ENERGY_WITHIN.to - 1) * 100) } },
  exercises: { drawings: shared.EXERCISE_DRAWINGS, guides: shared.EXERCISE_GUIDES },
  muscleSides: shared.MUSCLE_SIDES,
  partSides: shared.PART_SIDES,
  journal: shared.JOURNAL_TEMPLATES,
  reminders: { ...shared.REMINDER_TEXTS, habit: shared.HABIT_TEXT, week: shared.WEEK_TEXT, test: shared.TEST_TEXT },
  notices: { habitNamedBody: shared.HABIT_NAMED_BODY, buttons: shared.NOTICE_BUTTONS },
  loadSources: shared.LOAD_SOURCES,
  foodScore: { evidence: shared.FOOD_SCORE_EVIDENCE, sources: shared.FOOD_SCORE_SOURCES, planSources: shared.PLAN_SCORE_SOURCES },
  nutrientsInsideSources: shared.NUTRIENTS_INSIDE_SOURCES,
  scoreSources: { sleep: shared.SLEEP_SCORE_SOURCES, recovery: shared.RECOVERY_SOURCES, strain: shared.STRAIN_SOURCES, stress: shared.STRESS_LEVEL_SOURCES },
  sources: {
    bell2023: shared.BELL_2023,
    coleman2024: shared.COLEMAN_2024,
    vigotsky2018: shared.VIGOTSKY_2018,
    pelland2026: shared.PELLAND_2026,
    remmert2026: shared.REMMERT_2026,
    mifflin1990: shared.MIFFLIN_1990,
    frankenfield2005: shared.FRANKENFIELD_2005,
    foodData: shared.FOOD_DATA_SOURCE,
    openFoodFacts: shared.OPEN_FOOD_FACTS_SOURCE,
    reference: shared.REFERENCE_SOURCE,
    miller2022: shared.MILLER_2022,
    chinoy2021: shared.CHINOY_2021,
    nunan2010: shared.NUNAN_2010,
    ohayon2017: shared.OHAYON_2017,
    sletten2023: shared.SLETTEN_2023,
    leota2026: shared.LEOTA_2026,
    siepe2025: shared.SIEPE_2025,
    zhang2020: shared.ZHANG_2020,
    nes2013: shared.NES_2013,
    vanDeVen2025: shared.VAN_DE_VEN_2025,
    moghaddam2026: shared.MOGHADDAM_2026
  },
  ownNightSources: shared.OWN_NIGHT_SOURCES,
  nutrientUnits: shared.NUTRIENT_UNITS
}

// ---- chance that is the same every time -------------------------------------------------------

let seed = 20261217
function random(): number {
  seed = (seed + 0x6D2B79F5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const int = (from: number, to: number): number => from + Math.floor(random() * (to - from + 1))
const pick = <T>(items: readonly T[]): T => items[int(0, items.length - 1)]!
const chance = (share: number): boolean => random() < share
const orNull = <T>(share: number, make: () => T): T | null => (chance(share) ? null : make())
const times = <T>(count: number, make: (index: number) => T): T[] => Array.from({ length: count }, (_, index) => make(index))
const decimal = (from: number, to: number, digits: number): number => Number((from + random() * (to - from)).toFixed(digits))

let made = 0
/** Short ids, to keep the file small; nothing here cares what an id looks like. They sort in the order they were made. */
const id = (): string => `i${String(++made).padStart(5, '0')}`

const TODAY = '2026-12-17'
const day = (from = -60, to = 60): string => shared.addDays(TODAY, int(from, to))
const clock = (): string => `${String(int(0, 23)).padStart(2, '0')}:${String(int(0, 59)).padStart(2, '0')}`
const instant = (date: string): string => `${date}T${clock()}:00.000Z`

// ---- questions --------------------------------------------------------------------------------

/** The exercises of every question about training. They are written down once, under their own name. */
const exercise = (name: string, namePl: string | null, over: Partial<Exercise> = {}): Exercise => ({ id: id(), sourceKey: null, name, namePl, category: 'strength', equipment: 'barbell', mechanic: 'compound', tracking: 'weight_reps', primaryMuscles: ['chest'], secondaryMuscles: ['triceps'], steps: [], filmUrl: null, pictureId: null, custom: false, archived: false, ...over } as Exercise)
const exercises = [
  exercise('Barbell Bench Press - Medium Grip', 'Wyciskanie sztangi na ławce płaskiej', { muscleParts: ['mid_chest'] }), exercise('Dumbbell Bench Press', 'Wyciskanie hantli na ławce płaskiej', { equipment: 'dumbbell' }), exercise('Wide-Grip Lat Pulldown', 'Ściąganie drążka wyciągu szeroko', { equipment: 'cable', primaryMuscles: ['lats'] }),
  exercise('Pullups', 'Podciąganie na drążku', { equipment: 'bodyweight', tracking: 'bodyweight_reps', primaryMuscles: ['lats'] }), exercise('Plank', 'Deska', { equipment: 'bodyweight', tracking: 'duration', primaryMuscles: ['abdominals'] }), exercise('Ab Roller', null, { primaryMuscles: ['abdominals'] }),
  exercise('Ab Crunch Machine', null, { equipment: 'machine', primaryMuscles: ['abdominals'], muscleParts: ['upper_abs'] }), exercise('Hamstring-SMR', 'Rolowanie tyłu uda', { category: 'stretching', equipment: 'foam_roll', tracking: 'duration', primaryMuscles: ['hamstrings'] }), exercise('Cat Stretch', 'Koci grzbiet', { category: 'stretching', equipment: 'bodyweight', tracking: 'duration', primaryMuscles: ['middle_back'] }), exercise('Running', 'Bieganie', { category: 'cardio', equipment: 'bodyweight', tracking: 'duration', primaryMuscles: ['quadriceps'] }), exercise('Front Box Jump', 'Wskok na skrzynię', { category: 'plyometrics', equipment: 'other', primaryMuscles: ['quadriceps'] }), exercise('Moja ławka', null, { custom: true, steps: ['Ustaw siedzisko.', 'Złap uchwyty.'], filmUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=95s', pictureId: 'photo' }), exercise('Stare ćwiczenie', null, { custom: true, archived: true }), exercise('Barbell Squat', 'Przysiad ze sztangą', { primaryMuscles: ['quadriceps'] }), exercise('3/4 Sit-Up', null, { primaryMuscles: ['abdominals'] }), exercise('Łydki (stojąc), maszyna', null, { primaryMuscles: ['calves'] })
]

const cases: Record<string, { args: unknown[], result: unknown }[]> = {}
/** Asks a function and writes down the question with the answer. */
function ask<A extends unknown[]>(name: string, call: (...args: A) => unknown, ...args: A) {
  // The arguments are copied first: what is written down is the question, not what became of it.
  const asked = JSON.parse(JSON.stringify(args.map(arg => (arg === exercises ? '@exercises' : arg)))) as unknown[]
  const result = call(...args)
  ;(cases[name] ??= []).push({ args: asked, result: result === undefined ? null : JSON.parse(JSON.stringify(result)) })
}

// Dates
for (const date of ['2026-12-17', '2026-12-31', '2028-02-28', '2028-02-29', '2027-03-28', '2026-10-25', '2025-01-01', ...times(12, () => day(-900, 900))]) {
  for (const by of [0, 1, -1, 31, -400]) ask('addDays', shared.addDays, date, by)
  ask('isoWeekday', shared.isoWeekday, date)
  ask('startOfIsoWeek', shared.startOfIsoWeek, date)
  ask('diffDays', shared.diffDays, date, day(-900, 900))
  ask('yearStart', shared.yearStart, date)
  ask('monthGrid', monthGrid, date)
  ask('shiftMonth', shiftMonth, date, int(-14, 14))
  ask('ageOn', shared.ageOn, day(-30000, -5000), date)
}
for (const moment of ['2026-12-17T22:59:59Z', '2026-12-17T23:00:00Z', '2026-12-18T01:59:00Z', '2026-12-18T02:00:00Z', '2027-03-28T00:30:00Z', '2027-03-28T01:30:00Z', '2026-10-25T00:30:00Z', '2026-10-25T01:30:00Z']) {
  for (const zone of ['Europe/Warsaw', 'America/New_York', 'Asia/Kolkata', 'UTC']) {
    for (const start of [0, 3]) ask('localDateAt', (at: string, timeZone: string, hour: number) => shared.localDateAt(new Date(at), timeZone, hour), moment, zone, start)
  }
}
for (const now of [0, 1_765_929_600_000, 1_797_465_599_999, 2 ** 40]) ask('newId', (at: number, byte: number) => shared.newId(at, bytes => bytes.fill(byte)), now, int(0, 255))
for (let weekday = 1; weekday <= 7; weekday++) {
  ask('weekdayShort', weekdayShort, weekday)
  ask('weekdayLong', weekdayLong, weekday)
}

// Numbers and words
for (const text of ['', ' ', '1', '1,5', '1.5', '1 250,75', '-3', '+3', ',5', '5,', 'abc', '1,2,3', '--1', '12kg', '0']) {
  ask('parseDecimal', (input: string) => {
    const value = parseDecimal(input)
    return Number.isNaN(value) ? 'NaN' : value
  }, text)
}
for (const value of [null, 0, 1, 1.5, 1.005, 2.345, 82.5, 1234.5, 1_000_000, -0.4, 0.1 + 0.2, 99.995, 0.005, ...times(20, () => decimal(0, 500, 3))]) for (const digits of [0, 1, 2]) ask('formatDecimal', formatDecimal, value, digits)
for (const value of [0, 0.5, 1, 1.5, 2, 3, 4, 5, 11, 12, 13, 14, 21, 22, 25, 101, 102, 112, 122, -1, -2]) for (const forms of [1, 2, 3, 4]) ask('polishPlural', polishPlural, value, forms)
for (const minutes of [0, 5, 45, 60, 75, 90, 120, 1440]) ask('formatMinutes', formatMinutes, minutes)
for (const seconds of [0, 5, 59.6, 60, 65, 600, 3599, 3600, 3725, -4]) ask('formatClock', training.formatClock, seconds)
for (const [primaryMuscles, secondaryMuscles] of [[['chest'], ['shoulders', 'triceps']], [['abdominals'], []], [['quadriceps', 'glutes'], ['glutes', 'calves']], [[], ['neck']]] as [shared.Muscle[], shared.Muscle[]][]) ask('musclesAtWork', shared.musclesAtWork, exercise('x', null, { primaryMuscles, secondaryMuscles }))
for (const name of ['Plank', 'Clean & Jerk', '3/4 Sit-Up', 'Child\'s Pose (łydki)!']) ask('exerciseFilmSearch', shared.exerciseFilmSearch, name)
for (const text of [
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'http://youtube.com/watch?v=dQw4w9WgXcQ', '  youtu.be/dQw4w9WgXcQ?si=abc123 ', 'HTTPS://YouTu.be/dQw4w9WgXcQ', 'https://m.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ&list=PL1', 'https://www.youtube.com/shorts/dQw4w9WgXcQ?feature=share', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=95',
  'https://youtube.com/live/dQw4w9WgXcQ/', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'https://music.youtube.com/watch?v=dQw4w9WgXcQ&v=another', 'https://www.youtube.com/watch?v=a-b_c%2Dd_e-f', 'https://youtu.be/dQw4w9WgXcQ?t=95', 'https://youtu.be/dQw4w9WgXcQ?t=0', 'https://youtu.be/dQw4w9WgXcQ?t=&start=95', 'https://youtu.be/dQw4w9WgXcQ?t#t=95',
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m35s', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1h2m3s', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=soon', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=95s', 'https://youtu.be/dQw4w9WgXcQ?q=100%&w=%ff&t=5', 'https://youtube.com:443/watch?v=dQw4w9WgXcQ',
  '', ' ', 'https://', 'przysiad', 'przysiad ze sztangą', 'https://vimeo.com/76979871', 'https://www.youtube.com/', 'https://www.youtube.com/@kanal', 'https://www.youtube.com/results?search_query=przysiad', 'https://youtube.com.example.org/watch?v=dQw4w9WgXcQ', 'https://example.org/?u=https://youtu.be/dQw4w9WgXcQ', 'javascript:alert(1)', 'https://www.youtube.com/watch', 'https://www.youtube.com/watch?v=short',
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ1', 'https://www.youtube.com/watch?V=dQw4w9WgXcQ', 'https://youtu.be/', 'https://youtu.be/dQw4w9WgXcQ i dalej', 'Zobacz https://youtu.be/dQw4w9WgXcQ', 'ftp://youtu.be/dQw4w9WgXcQ'
]) ask('youtubeLink', shared.youtubeLink, text)
times(12, () => ask('timeRange', timeRange, { time: orNull(0.2, clock), durationMin: orNull(0.3, () => int(5, 900)) }))
times(12, () => ask('endTime', shared.endTime, clock(), int(5, 1440)))

// Charts
for (const [min, max] of [[0, 0], [5, 5], [80.2, 84.9], [0, 1], [1, 5], [-3, 12], [1200, 3400], [0.1, 0.3], [99.9, 100.1], [0, 1000]] as const) ask('niceAxis', niceAxis, min, max, 4)
times(10, () => ask('linearScale', (domain: [number, number], range: [number, number], value: number) => linearScale(domain, range)(value), [int(0, 5), int(6, 20)], [int(0, 50), int(60, 300)], decimal(0, 20, 2)))
times(8, () => ask('nearestIndex', nearestIndex, times(int(0, 6), index => index * 10 + int(0, 5)), int(-5, 70)))

// What must never wait for the assistant
for (const text of [
  'Chcę się zabić', 'nie chcę żyć', 'Nie chce mi się już żyć', 'NIE CHCĘ  JUŻ\nŻYĆ', 'myślę o samobójstwie', 'samobojcze mysli', 'odebrać sobie życie', 'Odbiorę sobie życie', 'skończę ze sobą', 'skończyć ze sobą', 'targnąć się na swoje życie',
  'chcę umrzeć', 'chciałabym umrzeć', 'chciałbym już umrzeć', 'wolałabym nie żyć', 'okaleczam się', 'samookaleczenie', 'potnę się', 'ciąć się', 'chcę się pociąć', 'lepiej by było beze mnie', 'lepiej wam beze mnie', 'wszystkim lepiej beze mnie',
  'suicide', 'kill myself', 'end my life', 'self-harm', 'selfharm', 'zabije sie', 'się zabiję', 'zabiłbym się',
  'Zabić nudę treningiem', 'zabić czas', 'Jak zacząć biegać?', 'Chcę żyć zdrowiej', 'Ile białka ma twaróg?', 'ciąć cebulę', 'umrę z głodu', 'Bez mnie nie zaczynajcie', 'skończyłem trening', 'pociąć warzywa', '', '😀', 'ŻYĆ', 'nie chcę żyć', 'mieszkam beze mnie', 'końcówka życia baterii'
]) ask('mentionsSelfHarm', shared.mentionsSelfHarm, text)

// Habits
const schedule = (): Habit['schedule'] => pick([{ type: 'daily' }, { type: 'weekdays', days: [1, 3, 5] }, { type: 'timesPerWeek', times: int(1, 5) }] as const) as Habit['schedule']
function todayHabit(): TodayHabit {
  const kind = pick(['boolean', 'quantity', 'duration', 'limit'] as const)
  const target = kind === 'boolean' ? null : pick([2, 5, 8, 30, 150, 8000])
  const minimalTarget = kind === 'quantity' || kind === 'duration' ? orNull(0.4, () => target! / 2) : null
  const habitId = id()
  const habit: Habit = { id: habitId, name: 'Woda', kind, area: pick(shared.AREAS), unit: kind === 'boolean' ? null : 'l', target, minimalTarget, cue: null, minimalLabel: null, schedule: schedule(), templateId: null, auto: null, rule: null, time: null, startDate: '2026-11-01', position: 0, archivedAt: null, createdAt: '2026-11-01T08:00:00.000Z' }
  const expected = int(0, 30)
  const kept = int(0, expected)
  const status = pick(['done', 'minimal', 'partial', 'missed', 'skipped'] as const)
  return {
    habit,
    due: true,
    log: orNull(0.5, () => ({ habitId, date: TODAY, status, value: kind === 'boolean' ? null : int(0, 9), auto: false, updatedAt: '2026-12-17T08:00:00.000Z' })),
    counted: null,
    stats: { consistency: expected === 0 ? null : kept / expected, kept, expected, streak: int(0, 12), streakUnit: habit.schedule.type === 'timesPerWeek' ? 'weeks' : 'days', keptThisWeek: int(0, 6) }
  }
}
times(60, () => {
  const item = todayHabit()
  const input = pick<() => HabitLogInput | null>([() => null, () => ({ status: 'done' }), () => ({ status: 'minimal' }), () => ({ status: 'skipped' }), () => ({ value: decimal(0, 12, 1) })])()
  ask('withLocalLog', (habit: TodayHabit, date: string, log: HabitLogInput | null) => withLocalLog(habit, date, log, new Date('2026-12-17T10:00:00.000Z')), item, TODAY, item.habit.kind === 'boolean' && input?.value !== undefined ? { status: 'done' } : input)
  ask('habitTargetProblem', (habit: Parameters<typeof shared.habitTargetProblem>[0]) => shared.habitTargetProblem(habit)?.path ?? null, { kind: item.habit.kind, unit: null, target: orNull(0.2, () => int(0, 5)), minimalTarget: orNull(0.4, () => int(0, 6)) })
})
for (const kind of ['boolean', 'quantity', 'duration', 'limit'] as const) for (const target of [null, 1, 4, 5, 20, 100, 1000, 8000]) ask('stepFor', stepFor, kind, target)

// The plan
const repeat = (): Repeat => ({ every: pick(['day', 'week', 'month'] as const), interval: int(1, 4), weekdays: pick([[], [1, 4], [2], [5, 6, 7]]), until: orNull(0.7, () => day(0, 90)) })
function planItem(): PlannerItem {
  const kind = pick(['task', 'event'] as const)
  const date = kind === 'event' ? day(-40, 40) : orNull(0.3, () => day(-40, 40))
  const created = instant(day(-60, 0))
  return {
    id: id(), kind, title: `Sprawa ${made}`, notes: '', date, time: date === null ? null : orNull(0.5, clock), durationMin: orNull(0.5, () => int(5, 180)), priority: pick(['low', 'normal', 'high'] as const), energy: orNull(0.4, () => pick(['low', 'medium', 'high'] as const)),
    repeat: date === null ? null : orNull(0.5, repeat), doneDate: kind === 'task' ? orNull(0.7, () => day(-20, 0)) : null, activity: null, seriesId: null, doneAt: null, createdAt: created, updatedAt: created
  }
}
times(6, () => {
  const items = times(25, planItem)
  const ids = (list: readonly { id: string }[]) => list.map(item => item.id)
  ask('inboxTasks', (list: PlannerItem[]) => ids(shared.inboxTasks(list)), items)
  ask('earlierTasks', (list: PlannerItem[], today: string) => ids(shared.earlierTasks(list, today)), items, TODAY)
  ask('planBetween', (list: PlannerItem[], from: string, to: string) => Object.fromEntries([...shared.planBetween(list, from, to)].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, found]) => [date, found.map(({ item, repeated }) => [item.id, repeated])])), items, TODAY, shared.addDays(TODAY, 20))
})
times(40, () => {
  const start = pick(['2026-12-16', '2027-01-31', '2028-01-31', day()])
  ask('occurrencesBetween', shared.occurrencesBetween, start, orNull(0.1, repeat), start, shared.addDays(start, 120))
})

// Training
const prescription = (): Prescription => {
  const repMin = pick([3, 5, 6, 8, 10])
  return { sets: int(2, 4), repMin, repMax: repMin + int(0, 4), targetRir: orNull(0.3, () => int(0, 3)), restSec: orNull(0.2, () => pick([60, 90, 180])), progression: { type: pick(['double', 'double', 'linear', 'none'] as const), incrementKg: pick([0, 1.25, 2.5, 5]) } }
}
const performed = (weight: number | null): PerformedSet => ({ type: pick(['working', 'working', 'working', 'working', 'warmup', 'drop', 'amrap'] as const), weightKg: weight, reps: orNull(0.05, () => int(0, 14)), rir: orNull(0.3, () => int(0, 6)), durationSec: null, completed: chance(0.9) })
const past = (): shared.PastSession[] => {
  let date = shared.addDays(TODAY, -int(0, 12))
  const weight = pick([0, 20, 60, 82.5, 100])
  return times(int(0, 12), () => {
    const session = { workoutId: id(), date, sets: times(int(0, 5), () => performed(weight === 0 ? null : pick([weight, weight, weight, weight - 2.5, weight * 0.9]))) }
    date = shared.addDays(date, -pick([2, 3, 4, 7, 7, 25]))
    return session
  })
}
/** An exercise on which nothing moves, the case the rules about standing still are for. */
const still = (): shared.PastSession[] => times(int(4, 9), index => ({ workoutId: id(), date: shared.addDays(TODAY, -index * pick([7, 7, 8])), sets: times(3, () => ({ type: 'working' as const, weightKg: 80, reps: pick([8, 8, 7]), rir: 1, durationSec: null, completed: true })) }))
times(60, (index) => {
  const history = index % 3 === 0 ? still() : past()
  const plan = prescription()
  ask('suggestNext', shared.suggestNext, plan, history)
  ask('findStall', shared.findStall, history, TODAY)
  ask('lighterSession', shared.lighterSession, plan, history)
})
times(60, () => {
  const tracking = pick(shared.TRACKING)
  const body = orNull(0.3, () => decimal(55, 110, 1))
  const sets = times(int(0, 5), () => performed(orNull(0.2, () => decimal(0, 140, 2))))
  ask('sessionBests', shared.sessionBests, sets, tracking, body)
  ask('newRecords', shared.newRecords, shared.sessionBests(sets, tracking, body), shared.sessionBests(times(3, () => performed(decimal(0, 140, 1))), tracking, body))
  ask('effectiveLoad', shared.effectiveLoad, tracking, orNull(0.2, () => decimal(0, 100, 2)), body)
})
times(20, () => {
  const days = times(int(0, 4), () => ({ id: id(), weekdays: pick([[], [1], [2, 4], [5]]) }))
  ask('nextPlanDay', (list: typeof days, weekday: number, last: string | null) => shared.nextPlanDay(list, weekday, last)?.id ?? null, days, int(1, 7), orNull(0.3, () => (days.length > 0 ? pick(days).id : id())))
})

for (const query of ['', 'lawka', 'ławka', 'sciaganie', 'bench press', 'press bench', 'wyc', 'ab', 'deska', 'hantle', 'nic takiego', '  Ława  ']) {
  for (const muscle of [null, 'abdominals'] as const) ask('searchExercises', (list: Exercise[], text: string, place: 'abdominals' | null, equipment: 'machine' | null, kind: shared.ExerciseKind | null) => training.searchExercises(list, { query: text, kind, place, equipment }).map(found => found.id), exercises, query, muscle, muscle && chance(0.3) ? 'machine' : null, null)
}
for (const kind of shared.EXERCISE_KINDS) ask('searchExercises', (list: Exercise[], text: string, place: null, equipment: null, only: shared.ExerciseKind) => training.searchExercises(list, { query: text, kind: only, place, equipment }).map(found => found.id), exercises, '', null, null, kind)
for (const { place } of shared.MUSCLE_PLACES) ask('searchExercises', (list: Exercise[], text: string, where: shared.MusclePlace, equipment: null, kind: null) => training.searchExercises(list, { query: text, kind, place: where, equipment }).map(found => found.id), exercises, '', place, null, null)
ask('musclePlaces', () => shared.MUSCLE_PLACES)
for (const [primaryMuscles, muscleParts] of [[['chest'], ['lower_chest', 'upper_chest']], [['chest'], ['front_delts']], [['chest'], undefined], [['lats', 'traps'], ['upper_traps']], [['shoulders', 'chest'], ['mid_chest', 'rear_delts']], [[], ['mid_chest']]] as [shared.Muscle[], shared.MusclePart[] | undefined][]) ask('mainPlaces', training.mainPlaces, exercise('x', null, { primaryMuscles, muscleParts }))
for (const muscles of [[], ['chest'], ['shoulders', 'lats'], ['abdominals', 'traps']] as shared.Muscle[][]) ask('partsWithin', shared.partsWithin, ['obliques', 'side_delts', 'mid_chest', 'upper_traps', 'upper_abs'], muscles)
for (const category of shared.EXERCISE_CATEGORIES) for (const [name, equipment] of [['Hamstring-SMR', 'foam_roll'], ['Foot-SMR', 'other'], ['Adductor', 'foam_roll'], ['Cat Stretch', 'bodyweight']] as const) ask('exerciseKind', shared.exerciseKind, exercise(name, null, { category, equipment }))
for (const typed of [null, 0, 45]) for (const last of [null, 0, 20, 40, 90]) for (const plan of [null, { sets: 3, repMin: 30, repMax: 60, targetRir: null, restSec: 90, progression: { type: 'none', incrementKg: 0 } }]) for (const category of ['strength', 'cardio'] as const) ask('timedTarget', shared.timedTarget, typed, last, plan, category)

const exerciseMap = new Map(exercises.map(item => [item.id, item]))
function workout(finished: boolean): Workout {
  const date = day(-5, 0)
  return {
    id: id(), rev: int(1, 40), date, name: 'Góra', startedAt: `${date}T16:00:00.000Z`, finishedAt: finished ? `${date}T17:${String(int(10, 59))}:20.000Z` : null, programId: null, programDayId: orNull(0.5, id), bodyweightKg: orNull(0.3, () => decimal(55, 110, 1)), note: null, updatedAt: `${date}T17:00:00.000Z`,
    exercises: times(int(1, 4), () => ({ id: id(), exerciseId: pick(exercises).id, supersetGroup: null, note: null, prescription: orNull(0.3, prescription), sets: times(int(1, 4), () => ({ id: id(), type: pick(shared.SET_TYPES), weightKg: orNull(0.2, () => decimal(0, 140, 1)), reps: orNull(0.1, () => int(0, 14)), rir: orNull(0.5, () => int(0, 4)), durationSec: orNull(0.7, () => int(10, 90)), completedAt: orNull(0.2, () => `${date}T16:30:00.000Z`) })) }))
  }
}
const NONE = shared.NO_BESTS
function historyOf(exerciseId: string): ExerciseHistory {
  const tracking = exerciseMap.get(exerciseId)!.tracking
  const sessions = past().map((session) => {
    const bests = shared.sessionBests(session.sets, tracking, 80)
    return { workoutId: session.workoutId, date: session.date, sets: session.sets.map(({ completed: _, ...set }) => set), bests }
  })
  return { exerciseId, sessions, bests: sessions[0]?.bests ?? NONE }
}
const pack = (): TrainingPack => ({ programs: [], lastProgramDayId: orNull(0.5, id), activeWorkout: null, bodyweightKg: 80, recent: times(int(0, 3), () => ({ id: id(), date: day(-20, -1), name: 'Dół', startedAt: instant(day(-20, -1)), finishedAt: instant(day(-20, -1)), exercises: 3, sets: 12, volumeKg: 4200 })), history: exercises.slice(0, int(0, 5)).map(item => historyOf(item.id)) })
times(14, () => {
  const done = training.finishedWorkout(workout(true), new Date('2026-12-17T18:00:00.000Z'))
  const known = pack()
  const open = workout(false)
  ask('finishedWorkout', (item: Workout, now: string) => training.finishedWorkout(item, new Date(now)), open, '2026-12-17T18:00:00.000Z')
  ask('workoutTotals', (item: Workout, list: Exercise[]) => training.workoutTotals(item, new Map(list.map(one => [one.id, one]))), done, exercises)
  ask('recordsOfWorkout', (item: Workout, device: TrainingPack, list: Exercise[]) => training.recordsOfWorkout(item, device, new Map(list.map(one => [one.id, one]))), done, known, exercises)
  ask('withFinishedWorkout', (device: TrainingPack, item: Workout, list: Exercise[]) => training.withFinishedWorkout(device, item, new Map(list.map(one => [one.id, one]))), known, done, exercises)
})
times(40, () => {
  const tracking = pick(shared.TRACKING)
  ask('exerciseGuide', (plan: Prescription | null, kind: typeof tracking, history: ExerciseHistory, today: string) => training.exerciseGuide({ prescription: plan }, kind, history, today), orNull(0.2, prescription), tracking, historyOf(pick(exercises).id), TODAY)
})
const makeIds = () => {
  let count = 0
  return () => `new${String(++count).padStart(3, '0')}`
}
{
  const planned = { id: id(), name: 'Góra A', weekdays: [1], exercises: times(3, () => ({ id: id(), exerciseId: pick(exercises).id, supersetGroup: orNull(0.5, () => 1), note: null, ...prescription() })) }
  const program = { id: id(), name: 'Plan', active: true, days: [planned] } as unknown as Program
  ask('newWorkout', (args: { id: string, date: string, now: string, name: string, program: Program | null, day: typeof planned | null, bodyweightKg: number | null }) => training.newWorkout({ ...args, now: new Date(args.now), day: args.day as never, makeId: makeIds() }), { id: id(), date: TODAY, now: '2026-12-17T16:00:00.000Z', name: 'Góra A', program, day: planned, bodyweightKg: 81.2 })
  ask('newWorkout', (args: { id: string, date: string, now: string, name: string, program: Program | null, day: typeof planned | null, bodyweightKg: number | null }) => training.newWorkout({ ...args, now: new Date(args.now), day: null, makeId: makeIds() }), { id: id(), date: TODAY, now: '2026-12-17T16:00:00.000Z', name: 'Trening', program: null, day: null, bodyweightKg: null })
}

// The body
times(12, () => {
  let date = shared.addDays(TODAY, -int(10, 50))
  const weighings = times(int(0, 14), () => {
    date = shared.addDays(date, int(1, 5))
    return { date, value: decimal(78, 84, 1) }
  })
  ask('weightTrend', shared.weightTrend, weighings)
  ask('weeklyRate', shared.weeklyRate, shared.weightTrend(weighings), TODAY)
})

// Food
for (const text of ['5902057001748', ' 5 902057-001748 ', '5902057001749', '96385074', '036000291452', '0036000291452', '00036000291452', '10036000291459', '00000000', '', '1234567', '59020570017481', 'https://example.com', ...times(30, () => times(pick([8, 12, 13]), () => int(0, 9)).join(''))]) ask('barcodeOf', shared.barcodeOf, text)
const macros = () => ({ kcal: decimal(0, 900, 1), proteinG: decimal(0, 40, 2), fatG: decimal(0, 60, 2), carbsG: decimal(0, 90, 2), fiberG: orNull(0.3, () => decimal(0, 20, 2)), sugarsG: orNull(0.3, () => decimal(0, 50, 2)), satFatG: orNull(0.3, () => decimal(0, 20, 2)), saltG: orNull(0.3, () => decimal(0, 3, 3)) })
times(40, () => {
  ask('portionOf', shared.portionOf, macros(), pick([0, 10, 33.3, 100, 150, decimal(1, 900, 1)]))
  ask('sumMacros', shared.sumMacros, times(int(0, 6), macros))
  const nutrients = () => Object.fromEntries((['ca', 'fe', 'vit_c', 'k'] as const).filter(() => chance(0.6)).map(key => [key, decimal(0, 300, 3)]))
  const ingredients = times(int(1, 6), () => ({ per100: { ...macros(), nutrients: nutrients() }, grams: decimal(1, 600, 1) }))
  ask('dishPer100', shared.dishPer100, ingredients, int(200, 1500))
  ask('suggestTargets', shared.suggestTargets, { sex: pick(shared.SEXES), ageYears: int(18, 80), heightCm: int(150, 200), weightKg: decimal(45, 130, 1), activity: pick(shared.ACTIVITY_LEVELS), goal: pick(shared.GOALS), ratePercent: pick([0, 0.25, 0.5, 0.75, 1, 3]), proteinPerKg: pick([1, 1.6, 1.8, 2.2, 4]), measuredKcal: orNull(0.6, () => int(30, 70) * 50) })
  ask('scaleAmount', shared.scaleAmount, { grams: decimal(0.5, 700, 1), measure: orNull(0.3, () => ({ count: pick([0.5, 1, 2, 3, 12]), unit: pick(shared.MEASURE_UNITS) })) }, pick([0.25, 0.5, 1, 1.5, 2, 3]))
})
for (const name of ['Marchew, surowa', 'Ryż biały, suchy', 'Fasola czerwona z puszki, odsączona', 'Ziemniaki, obrane', 'Bazylia, świeża', 'Pomidory krojone z puszki', 'Groszek mrożony', 'Szpinak mrożony, surowy', 'Maliny mrożone', 'Ogórki ze słoika', 'Mleko 2%', 'Jajka']) {
  ask('kitchenName', shared.kitchenName, name)
  for (const category of [null, 'vegetables', 'legumes', 'grains'] as const) ask('aisleOf', (item: { name: string, category: Food['category'] }) => shared.aisleOf(item), { name, category })
}
for (const value of [1, 2, 30, 31, 50, 69, 70, 71, 100]) ask('scoreBand', shared.scoreBand, value)
for (const value of [0, 0.004, 0.126, 1.005, 9.996, 10, 12.34, 99.96, 100, 134.5, 1234.5]) ask('formatNutrient', formatNutrient, value)
ask('nutrientGroups', shared.nutrientGroups, { nutrients: [], added: [], unknown: [...shared.KEYS_INSIDE] })
times(25, () => {
  const known = shared.KEYS_INSIDE.filter(() => chance(0.8))
  // Whole tenths of a day here and there: a tie goes by the order of the keys.
  const nutrients = known.map(key => ({ key, amount: pick([0, 0.2, 0.3, 1, 2, decimal(0, 12, 3)]), reference: 10 }))
  const rest = shared.KEYS_INSIDE.filter(key => !known.includes(key))
  ask('nutrientGroups', shared.nutrientGroups, { nutrients, added: rest.filter((_, at) => at % 2 === 0), unknown: rest.filter((_, at) => at % 2 === 1) })
})
for (const text of ['Krok 1: Pokrój cebulę.\nKrok 2:\n  Podsmaż.', '1. Zagotuj wodę\n2) Wrzuć makaron\r\n\r\n- Odcedź\n• Podaj', '2.5 dl mleka\n10 minut pod przykryciem', 'KROK 3 – Wymieszaj', '', '   ', '1.5 godziny', `${'ą'.repeat(1010)}`]) ask('splitSteps', shared.splitSteps, text)
const shoppingItem = (foodId: string): ShoppingItem => ({ id: id(), name: 'Cebula', foodId, category: 'vegetables', grams: decimal(10, 500, 1), measure: orNull(0.4, () => ({ count: int(1, 4), unit: pick(['piece', 'tbsp'] as const) })), done: chance(0.3), createdAt: '2026-12-17T08:00:00.000Z' } as unknown as ShoppingItem)
times(15, () => {
  const foods = times(5, id)
  ask('addToShopping', (list: ShoppingItem[], wanted: shared.WantedFood[]) => shared.addToShopping(list, wanted, makeIds()).map(({ id: rowId, name, foodId, category, grams, measure, done }) => ({ id: rowId, name, foodId, category, grams, measure, done })), times(int(0, 5), () => shoppingItem(pick(foods))), times(int(1, 5), () => ({ foodId: pick(foods), name: 'Cebula', category: 'vegetables' as const, grams: decimal(5, 300, 1), measure: orNull(0.4, () => ({ count: int(1, 4), unit: pick(['piece', 'tbsp'] as const) })) })))
})

// The rest
for (const xp of [0, 1, 15, 16, 40, 41, 70, 71, 500]) ask('dayStep', shared.dayStep, xp)

for (const schedule of [{ type: 'daily' }, { type: 'weekdays', days: [1, 3, 7] }, { type: 'timesPerWeek', times: 2 }] as const) for (let ahead = 0; ahead < 7; ahead++) ask('isDueOn', shared.isDueOn, { ...schedule } as Habit['schedule'], shared.addDays(TODAY, ahead))

cases.exercises = [{ args: [], result: exercises }]

// Nights of a strap. Asked last, so that the questions above stay as they are.
for (const asleepMin of [0, 2, 3, 416, 417, 431, 450, 1440, ...times(10, () => int(120, 700))]) ask('sleepHoursOf', (minutes: number) => shared.sleepHoursOf({ asleepMin: minutes }), asleepMin)
for (const count of [0, 8, 9, 10, 11, 12, 20, 28, 40]) {
  // Newest first, with holes, and with a few nights from after the day that is asked about. Of the longest, some are of another tracker.
  const nights = times(count, index => ({
    date: shared.addDays(TODAY, 2 - index),
    tracker: count > 20 && chance(0.3) ? 'another' : 'edge',
    value: orNull(count > 12 ? 0.2 : 0, () => decimal(40, 90, 1))
  }))
  ask('usualRange', shared.usualRange, nights, { date: TODAY, tracker: 'edge' })
}
for (const metric of NIGHT_METRICS) {
  for (const [low, high] of [[400.4, 485], [60, 60], [57.6, 71.2], [51.8, 52.3], [13.84, 14.5], [89.5, 119.6]] as const) {
    ask('nightText', nightText, metric, low)
    ask('usualText', usualText, metric, { low, high })
  }
}

for (const [days, step] of [[0, 1], [1, 1], [40, 1], [shared.WEEKS_FROM_DAYS, 1], [shared.WEEKS_FROM_DAYS + 1, 1], [400, 1], [400, 3], [400, 30]] as const) {
  // Two trackers, the second one from somewhere in the middle, and here and there a night without the number.
  const second = int(0, days)
  const nights = times(Math.ceil(days / step), index => ({ date: shared.addDays(TODAY, index * step - days), tracker: index * step < second || chance(0.2) ? 'edge' : 'another', value: orNull(0.1, () => decimal(40, 90, 1)) }))
  ask('nightLines', shared.nightLines, nights)
  ask('weeklyMeans', shared.weeklyMeans, nights.flatMap(({ date, value }) => (value === null ? [] : [{ date, value }])).reverse())
}

for (const minute of [0, 5, 425, 60, 719.5, 1440]) ask('minuteText', minuteText, minute)

// How a load is shown. The load itself is worked out only by the server and has no version in Dart.
// Nothing here is left to chance, so the questions around these stay as they are.
for (const amount of [0, 0.04, 0.05, 0.4, 7.5, 9.94, 9.95, 9.96, 10, 10.4, 10.5, 53.7, 99.5, 144.6, 1234.56]) ask('amountText', amountText, amount)
for (const zoneMin of [{ nearMax: 5, light: 15, vigorous: 0, moderate: 30 }, { light: 0, moderate: 0, vigorous: 0, nearMax: 0 }, { light: 0, moderate: 0, vigorous: 12.5, nearMax: 0 }, { light: 61.3, moderate: 24.9, vigorous: 9.6, nearMax: 0.4 }]) ask('zoneParts', zoneParts, zoneMin)
for (const date of ['2026-12-22', '2026-01-15', '2028-03-01', '2027-03-28']) ask('loadFrom', loadFrom, date)
const onScale = (load: number | null) => ({ strain: shared.strainOf(load), strainBand: load === null ? null : shared.strainBand(shared.strainOf(load)) })
const loadDay = (date: string, load: number | null, more: Partial<shared.LoadDay> = {}): shared.LoadDay => ({ date, load, ...onScale(load), zoneMin: null, measuredMin: 720, whole: true, ...more })
// A day before the first, the first, one without a number, one that is not whole and came to nothing, the last, and one after it.
const loadDaysAsked = [loadDay('2026-11-22', 50), loadDay('2026-11-23', 40), loadDay('2026-11-30', null), loadDay('2026-12-01', 0, { whole: false, measuredMin: 90 }), loadDay('2026-12-22', 80.5), loadDay('2026-12-23', 10)]
ask('loadBars', loadBars, loadDaysAsked, '2026-11-23', '2026-12-22')
ask('loadBars', loadBars, loadDaysAsked, '2026-12-23', '2027-01-21')
ask('loadBars', loadBars, [], '2026-11-23', '2026-12-22')

const choiceIds = (trackers: Tracker[], signal: Signal) => choicesFor(trackers, signal).map(({ id }) => id)
const stepPoints = (days: StepDay[], trackers: Tracker[]) => stepLines(days, trackers).map(({ key, points }) => ({ tracker: key, points }))
for (let round = 0; round < 20; round++) {
  // Up to four trackers, where a later one may be joined to the first, and the main one for each signal is one that stands by itself.
  const ids = ['strap', 'phone', 'watch', 'old'].slice(0, int(1, 4))
  const free = ids.filter((_, index) => index === 0 || chance(0.7))
  const main = Object.fromEntries(shared.SIGNALS.map(signal => [signal, free[int(0, free.length - 1)]]))
  const trackers: Tracker[] = ids.map(id => ({
    id, name: id.toUpperCase(), hasKey: chance(0.2), nights: 0, lastNight: null, syncedAt: null, main: main.sleep === id, joinedTo: free.includes(id) ? null : ids[0]!,
    measures: shared.SIGNALS.filter(() => chance(0.5)), mainFor: shared.SIGNALS.filter(signal => main[signal] === id)
  }))
  for (const signal of shared.SIGNALS) ask('choicesFor', choiceIds, trackers, signal)
  const none = Array.from({ length: shared.HOURS }, () => null)
  const days: StepDay[] = times(5, index => ({ date: shared.addDays(TODAY, index - 5), total: 0, steps: none, trackers: none, sources: ids.filter(() => chance(0.7)).map(tracker => ({ tracker, total: int(0, 12_000) })) }))
  ask('stepLines', stepPoints, days, trackers)
}

// One night looked at closely. Asked after everything else, so that the questions above stay as they are.
const minutesOf = (stage: shared.Stage, minutes: number): string => stage.repeat((minutes * 60) / shared.STAGE_SEC)
const { awake, light, deep, rem, asleep, missing } = shared.STAGES
for (const stages of [
  '', light, minutesOf(asleep, 480), minutesOf(awake, 30), minutesOf(missing, 30), 'aalllld-r',
  // Awake at both ends, awake for exactly as long as counts and for half a minute less, and with holes in the record.
  minutesOf(awake, 10) + minutesOf(light, 100) + minutesOf(awake, 10),
  minutesOf(light, 30) + minutesOf(awake, shared.AWAKENING_MIN) + minutesOf(deep, 30),
  minutesOf(light, 30) + minutesOf(awake, shared.AWAKENING_MIN - 0.5) + minutesOf(deep, 30),
  minutesOf(missing, 5) + minutesOf(awake, 10) + minutesOf(asleep, 50) + minutesOf(awake, 6) + minutesOf(missing, 2) + minutesOf(awake, 6) + minutesOf(rem, 25) + minutesOf(awake, 15) + minutesOf(missing, 5),
  ...times(12, () => times(int(1, 30), () => pick([light, light, light, deep, rem, asleep, awake, awake, missing]).repeat(int(1, 40))).join(''))
]) {
  ask('stageRuns', shared.stageRuns, stages)
  ask('awakenings', shared.awakenings, stages)
}
const nightOf = (startedAt: string, endedAt: string, asleepMin: number): shared.Night => ({ date: endedAt.slice(0, 10), tracker: 'edge', startedAt, endedAt, asleepMin, deepMin: null, remMin: null, lightMin: null, restingHr: null, hrvMs: null, breathsPerMin: null, updatedAt: endedAt })
for (const night of [
  // All of it asleep, none of it, a tracker that rounds its sleep up, a half minute at the end, and no time at all.
  nightOf('2026-12-16T22:10:00.000Z', '2026-12-17T05:40:00.000Z', 420), nightOf('2026-12-16T22:10:00.000Z', '2026-12-17T05:40:00.000Z', 450), nightOf('2026-12-16T22:10:00.000Z', '2026-12-17T05:40:00.000Z', 0),
  nightOf('2026-12-16T22:10:00.000Z', '2026-12-17T05:39:20.000Z', 450), nightOf('2026-12-17T00:10:00+02:00', '2026-12-17T05:40:30Z', 400), nightOf('2026-12-16T22:10:00.000Z', '2026-12-16T22:10:10.000Z', 0),
  ...times(12, () => {
    const start = Date.parse(instant(day(-30, 0)))
    const length = int(180, 720) * 60_000 + int(0, 59) * 1000
    return nightOf(new Date(start).toISOString(), new Date(start + length).toISOString(), int(0, Math.ceil(length / 60_000)))
  })
]) {
  ask('awakeMinOf', shared.awakeMinOf, night)
  ask('asleepShareOf', shared.asleepShareOf, night)
}
for (const moment of [
  // Noon, an evening on each side of midnight and a morning in Warsaw, then the nights its clocks are changed in: asleep, around the change, awake.
  '2026-12-17T11:00:00Z', '2026-12-17T22:30:00Z', '2026-12-17T23:30:00Z', '2026-12-18T06:00:00Z', '2026-12-18T10:59:59Z',
  '2027-03-27T22:30:00Z', '2027-03-28T00:59:00Z', '2027-03-28T01:00:00Z', '2027-03-28T05:00:00Z', '2026-10-24T21:30:00Z', '2026-10-25T00:30:00Z', '2026-10-25T01:30:00Z', '2026-10-25T06:00:00Z',
  ...times(8, () => instant(day(-400, 400)))
]) {
  for (const zone of ['Europe/Warsaw', 'America/New_York', 'Asia/Kolkata', 'Asia/Kathmandu', 'UTC']) ask('clockMinutes', (at: string, timeZone: string) => shared.clockMinutes(new Date(at), timeZone), moment, zone)
}

// Nights next to one another, and what their charts are drawn from. Asked after everything else and
// without chance, so that the questions above stay as they are whatever comes after them.
for (const stages of ['', missing, missing.repeat(3), minutesOf(missing, 30), 'aalllld-r', minutesOf(light, 200) + minutesOf(missing, 47.5) + minutesOf(deep, 60) + missing + minutesOf(rem, 20)]) ask('missingMinOf', shared.missingMinOf, stages)

/** A number for each of the days counted back from today, newest first, where `of` gives one or says that the night had none (null). */
const valuesBack = (days: number, of: (ago: number) => number | null | undefined, tracker: (ago: number) => string = () => 'edge'): shared.NightValue[] =>
  Array.from({ length: days }, (_, ago) => ({ date: shared.addDays(TODAY, -ago), tracker: tracker(ago), value: of(ago) })).flatMap(({ value, ...night }) => (value === undefined ? [] : [{ ...night, value }]))
const steady = (ago: number): number => 400 + ((ago * 37) % 90)
for (const [nights, date] of [
  // Every night, and the same looked at from an older one: what came after it is left out.
  [valuesBack(45, steady), TODAY], [valuesBack(45, steady), shared.addDays(TODAY, -3)],
  // Four nights of the last week and five of them, then nine of the four weeks before and enough of them.
  [valuesBack(45, ago => (ago < 7 && ago % 3 === 0 ? undefined : steady(ago))), TODAY], [valuesBack(45, ago => (ago === 1 || ago === 4 ? undefined : steady(ago))), TODAY],
  [valuesBack(45, ago => (ago >= 7 && ago % 3 !== 0 ? undefined : steady(ago))), TODAY], [valuesBack(45, ago => (ago >= 7 && ago % 3 === 1 ? undefined : steady(ago))), TODAY],
  // Nights without the number, nights of another tracker, and hardly any nights at all.
  [valuesBack(45, ago => (ago % 4 === 0 ? null : steady(ago))), TODAY], [valuesBack(45, steady, ago => (ago % 5 === 0 ? 'another' : 'edge')), TODAY], [valuesBack(6, steady), TODAY], [[], TODAY]
] as const) ask('latelyAndBefore', shared.latelyAndBefore, nights, { date, tracker: 'edge' })

for (const [numbers, ranges] of [
  [['fellAsleep', 'wokeUp'], [[690.4, 745], [1139.6, 1140.2], [0, 719.6], [720, 1439]]],
  [['share'], [[0.884, 0.931], [0.931, 0.934], [0, 1], [0.005, 0.995]]],
  [['awake', 'deep', 'rem', 'light'], [[18.2, 61], [70, 70.3], [0, 59.5], [400.4, 485]]]
] as const) {
  for (const number of numbers) {
    for (const [low, high] of ranges) {
      ask('nightText', nightText, number, low)
      ask('usualText', usualText, number, { low, high })
    }
  }
}
for (const sinceNoon of [0, 690, 719.6, 720, 750, 1140, 1439, 1439.5, 1530]) ask('clockText', clockText, sinceNoon)

/** A night with everything a strap tells of one; `parts` are its minutes of deep, REM and light sleep. */
const measured = (startedAt: string, endedAt: string, asleepMin: number, parts: readonly [number, number, number] | null): shared.Night => ({ ...nightOf(startedAt, endedAt, asleepMin), deepMin: parts?.[0] ?? null, remMin: parts?.[1] ?? null, lightMin: parts?.[2] ?? null, restingHr: 52.4, hrvMs: 64.2, breathsPerMin: 14.06 })
// Asleep at 22:40 and up at 6:10 in Warsaw, then somebody who sleeps through the next noon, and a tracker that left a stage out.
const closeNights = [measured('2026-12-16T21:40:00.000Z', '2026-12-17T05:10:00.000Z', 431, [82, 97, 252]), measured('2026-12-17T03:00:00.000Z', '2026-12-17T12:30:00.000Z', 500, null), { ...measured('2026-12-16T21:40:00.000Z', '2026-12-17T05:10:00.000Z', 431, [82, 97, 252]), remMin: null }]
for (const night of closeNights) {
  for (const zone of ['Europe/Warsaw', 'America/New_York']) for (const number of [...NIGHT_METRICS, 'fellAsleep', 'wokeUp', 'awake', 'share', 'deep', 'rem', 'light'] as const) ask('nightValue', nightValue, night, number, zone)
  ask('stageMinutes', stageMinutes, night)
}
for (const stages of ['', 'ss', 'sas', 'lda', 'l-l', 'sld', 'a', '-']) ask('stageRows', (timeline: string) => stageRows(timeline).map(({ letter, name, color }) => [letter, name, color]), stages)
for (const beats of [[52, null, 55, 56, null], [51, 52], [], [null, null], [60]]) ask('meanPulse', meanPulse, beats)
for (const [start, end, zone] of [
  // A night in Warsaw, a clock three quarters off the hour, the nights the clocks are put forward and back, and a whole day.
  ['2026-12-17T21:40:00Z', '2026-12-18T05:10:00Z', 'Europe/Warsaw'], ['2026-12-17T17:00:00Z', '2026-12-17T19:00:00Z', 'Asia/Kathmandu'], ['2026-03-28T22:30:00Z', '2026-03-29T04:30:00Z', 'Europe/Warsaw'],
  ['2026-10-24T21:30:00Z', '2026-10-25T06:00:00Z', 'Europe/Warsaw'], ['2026-12-17T10:00:00Z', '2026-12-18T10:00:00Z', 'UTC']
] as const) {
  for (const most of [0, 1, 2, 3, 5, 10, 30]) ask('hourMarks', (from: string, to: string, timeZone: string, count: number) => hourMarks(Date.parse(from), Date.parse(to), timeZone, count), start, end, zone, most)
}

/** A night that ended on each of the days counted back from today, oldest first, with the minutes of deep sleep `deep` gives, or without stages. */
const nightsBack = (agos: readonly number[], deep: (ago: number) => number | null = () => 82): shared.Night[] =>
  agos.map((ago) => {
    const date = shared.addDays(TODAY, -ago)
    const minutes = deep(ago)
    return measured(`${shared.addDays(date, -1)}T${21 + (ago % 3)}:${10 + (ago % 5) * 10}:00.000Z`, `${date}T0${5 + (ago % 2)}:${10 + (ago % 4) * 10}:00.000Z`, 400 + (ago % 7) * 5, minutes === null ? null : [minutes, 97, 252 - (ago % 9)])
  }).reverse()
const daysBack = (from: number, count: number, step = 1): number[] => Array.from({ length: count }, (_, index) => from + index * step)
for (const [nights, until] of [
  // Around the thirty days, looked at from an older night, nights without stages, and none.
  [nightsBack([0, 1, BARS_DAYS - 1, BARS_DAYS, 50]), TODAY], [nightsBack([0, 1, BARS_DAYS, 50]), shared.addDays(TODAY, -1)], [nightsBack([0, 1, 2], ago => (ago === 0 ? 82 : null)), TODAY], [[], TODAY],
  // Twenty weeks of nights are weeks, a night a month is none, and so is a night at each end of the longest span of single nights.
  [nightsBack(daysBack(0, 140), ago => (ago < 7 ? 82 : 60)), TODAY], [nightsBack(daysBack(0, 6, 30)), TODAY], [nightsBack([0, shared.WEEKS_FROM_DAYS]), TODAY]
] as const) {
  ask('stageColumns', stageColumns, nights, until)
  if (nights.length < 10) ask('hoursBars', hoursBars, nights, until, 'Europe/Warsaw')
}
ask('hoursBars', hoursBars, [measured('2026-12-17T03:00:00.000Z', '2026-12-17T12:30:00.000Z', 500, null)], TODAY, 'Europe/Warsaw')
for (const [min, max] of [[640, 1160], [690, 870], [700, 700], [600, 1530], [0, 1440], [650, 1100]] as const) ask('clockAxis', clockAxis, min, max)
for (const most of [7.6, 4.2, 11, 0, 5, 10, 10.5]) ask('hoursAxis', hoursAxis, most)

// What a notification can be answered with. Asked after everything else, like the nights.
for (const kind of shared.NOTICE_KINDS) for (const minimal of [false, true]) ask('noticeActions', (of: shared.NoticeKind, smaller: boolean) => shared.noticeActions(of, { minimal: smaller }), kind, minimal)
for (const kind of ['boolean', 'quantity', 'duration', 'limit'] as const) {
  for (const minimalTarget of [null, 2]) for (const minimalLabel of [null, 'Trzy skłony']) ask('hasMinimal', shared.hasMinimal, { ...todayHabit().habit, kind, minimalTarget, minimalLabel })
}
times(80, () => {
  const item = todayHabit()
  ask('habitWaits', shared.habitWaits, { ...item, due: chance(0.85), habit: { ...item.habit, archivedAt: chance(0.1) ? '2026-12-10T08:00:00.000Z' : null } })
})
for (const start of [0, 3, 4, 6]) {
  // Around midnight, around the hour the day starts at, and an hour before it: past that the day is over.
  for (const time of ['00:00', '00:01', '00:59', '01:00', '02:00', '02:59', '03:00', '03:01', '04:59', '05:00', '05:01', '12:00', '22:59', '23:00', '23:01', '23:59', ...times(6, clock)]) {
    ask('laterAt', shared.laterAt, time, start)
    ask('intoDay', shared.intoDay, time, start)
  }
}
// What a button may write into the day of a habit. A notification can be hours old, so the day is
// asked about as it may stand by then: nothing logged, an amount in part, the smaller version, a
// day that is done or off, a habit without a smaller version, one not due, and one that is gone.
{
  const base = todayHabit()
  const habit: Habit = { ...base.habit, kind: 'duration', unit: 'min', target: 20, minimalTarget: 15, minimalLabel: null, schedule: { type: 'daily' }, archivedAt: null }
  const logged = (status: NonNullable<TodayHabit['log']>['status'], value: number | null): TodayHabit['log'] => ({ habitId: habit.id, date: TODAY, status, value, auto: false, updatedAt: '2026-12-17T08:00:00.000Z' })
  const days: TodayHabit[] = [
    { ...base, habit, due: true, log: null },
    { ...base, habit, due: true, log: logged('partial', 5) },
    { ...base, habit, due: true, log: logged('minimal', 16) },
    { ...base, habit, due: true, log: logged('done', 25) },
    { ...base, habit, due: true, log: logged('skipped', null) },
    { ...base, habit, due: true, log: logged('missed', 0) },
    { ...base, habit: { ...habit, minimalTarget: null }, due: true, log: null },
    { ...base, habit: { ...habit, minimalTarget: null }, due: true, log: logged('partial', 5) },
    { ...base, habit: { ...habit, kind: 'boolean', unit: null, target: null, minimalTarget: null, minimalLabel: 'Trzy skłony' }, due: true, log: null },
    { ...base, habit: { ...habit, kind: 'limit', target: 2, minimalTarget: 1 }, due: true, log: null },
    { ...base, habit, due: false, log: null },
    { ...base, habit: { ...habit, archivedAt: '2026-12-10T08:00:00.000Z' }, due: true, log: null },
    { ...base, habit: { ...habit, schedule: { type: 'timesPerWeek', times: 2 } }, due: true, log: null, stats: { ...base.stats, keptThisWeek: 1 } },
    { ...base, habit: { ...habit, schedule: { type: 'timesPerWeek', times: 2 } }, due: true, log: null, stats: { ...base.stats, keptThisWeek: 2 } }
  ]
  for (const item of days) for (const answer of shared.HABIT_ANSWERS) ask('buttonLog', shared.buttonLog, item, answer)
  times(60, () => ask('buttonLog', shared.buttonLog, { ...todayHabit(), due: chance(0.9) }, pick(shared.HABIT_ANSWERS)))
  // The buttons as the day stands: the same days under a habit's notification, and the other kinds without one.
  const buttons = (kind: shared.NoticeKind, item: TodayHabit | null, comesBack: boolean) => shared.buttonsNow(kind, { item, comesBack })
  for (const comesBack of [true, false]) {
    for (const kind of shared.NOTICE_KINDS) ask('buttonsNow', buttons, kind, null, comesBack)
    for (const item of days) ask('buttonsNow', buttons, 'habit', item, comesBack)
  }
  times(40, () => ask('buttonsNow', buttons, 'habit', { ...todayHabit(), due: chance(0.9) }, chance(0.7)))
}

// Habits kept by a rule: what a rule may look like, the form of one, and a rule with what it
// counted in words. What a rule counts on a day only the server works out, and that has no version
// in Dart. Nothing here is left to chance, and no id is taken from the counter.
{
  type Rule = shared.HabitRule
  type Condition = shared.HabitCondition
  type Kind = shared.HabitKind
  type Name = shared.HabitSourceName
  const kinds = ['boolean', 'quantity', 'duration', 'limit'] as const
  const names = Object.keys(shared.HABIT_SOURCES) as Name[]
  const daily = (...all: Condition[]): Rule => ({ weekly: false, all })
  const weekly = (...all: Condition[]): Rule => ({ weekly: true, all })
  const everyDay: Habit['schedule'] = { type: 'daily' }
  const onceAWeek: Habit['schedule'] = { type: 'timesPerWeek', times: 1 }

  // What a rule may look like: every source in every shape the form offers, then what it never offers.
  const shapes: (Rule | null)[] = [
    null,
    ...names.flatMap((of): Rule[] => [
      daily({ of, least: 1 }), daily({ of, most: 1 }), daily({ of }), weekly({ of, least: 2 }), weekly({ of, most: 2 }), weekly({ of }),
      daily({ of, from: 6, to: 12, least: 1 }), daily({ of, from: 22, to: 6 }), weekly({ of, from: 6, to: 12, least: 1 }),
      daily({ of, near: 'bedtime', within: 60, most: 10 }), daily({ of, near: 'waking', within: 30 }), daily({ of, only: ['free'], least: 1 })
    ]),
    daily({ of: 'heart', least: 1 }), daily({ of: 'screen_minutes', from: 6, most: 60 }), daily({ of: 'screen_minutes', to: 6, most: 60 }), daily({ of: 'screen_minutes', from: 6, to: 6, most: 60 }),
    daily({ of: 'screen_minutes', only: ['a', 'a'], most: 60 }), daily({ of: 'screen_minutes', only: [], most: 60 }), daily({ of: 'journal', only: ['free', 'woop'], least: 1 }), daily({ of: 'journal', only: ['free', 'letter'], least: 1 }),
    daily({ of: 'screen_minutes', near: 'bedtime', most: 10 }), daily({ of: 'screen_minutes', within: 60, most: 10 }), daily({ of: 'screen_minutes', near: 'noon', within: 60, most: 10 }),
    ...[4, 5, 180, 181].map(within => daily({ of: 'screen_minutes', near: 'bedtime', within, most: 10 })),
    daily({ of: 'screen_minutes', near: 'bedtime', within: 60, from: 6, to: 12, most: 10 }), daily({ of: 'screen_minutes', near: 'bedtime', within: 60, only: ['a'], most: 10 }), weekly({ of: 'screen_minutes', near: 'bedtime', within: 60, most: 10 }),
    daily({ of: 'steps', least: 1, most: 2 }),
    ...[-1, 0, 0.5, 1440, 1441].map(most => daily({ of: 'screen_minutes', most })),
    ...[10080, 10081].map(most => weekly({ of: 'screen_minutes', most })),
    ...[-1, 0, 0.5, 100000, 100001].map(least => daily({ of: 'steps', least })),
    ...[1, 1.5, 7, 8].map(least => weekly({ of: 'food_logged', least })),
    daily({ of: 'food_logged', least: 1.5 }), daily({ of: 'food_logged', least: 2 }),
    daily(), daily({ of: 'steps', least: 8000 }, { of: 'unlocks', most: 60 }), daily({ of: 'steps', least: 8000 }, { of: 'unlocks', most: 60 }, { of: 'journal', least: 1 }), daily({ of: 'steps', least: 8000 }, { of: 'heart', most: 60 }),
    daily({ of: 'steps' }, { of: 'unlocks' }), weekly({ of: 'workouts', least: 3 }, { of: 'sleep_hours', least: 7 })
  ]
  /** An answer for each kind of habit, by the kind: most questions here are asked of all four. */
  const byKind = <T>(answer: (kind: Kind) => T): Record<Kind, T> => Object.fromEntries(kinds.map(kind => [kind, answer(kind)])) as Record<Kind, T>
  const problemsOf = (rule: Rule | null, schedule: Habit['schedule'], minimalTarget: number | null) => byKind(kind => shared.ruleProblem({ kind, rule, schedule, minimalTarget })?.path ?? null)
  for (const rule of shapes) ask('ruleProblem', problemsOf, rule, rule?.weekly ? onceAWeek : everyDay, null)
  // A rule over a week is kept once a week, and has no smaller version.
  for (const rule of [weekly({ of: 'workouts', least: 3 }), weekly({ of: 'steps' }), daily({ of: 'steps', least: 8000 }), daily({ of: 'steps' }), null]) {
    for (const schedule of [everyDay, onceAWeek, { type: 'timesPerWeek', times: 2 }, { type: 'weekdays', days: [1, 3, 5] }] as Habit['schedule'][]) for (const minimalTarget of [null, 2]) ask('ruleProblem', problemsOf, rule, schedule, minimalTarget)
  }
  for (const of of names) for (const week of [false, true]) ask('mostOf', (name: Name, over: boolean) => shared.mostOf(shared.HABIT_SOURCES[name], over), of, week)
  for (const rule of [
    daily({ of: 'steps', least: 8000 }), daily({ of: 'screen_minutes', only: ['b', 'a', 'b', 'A', 'ą'], most: 60 }), daily({ of: 'screen_minutes', from: 6, most: 60 }), daily({ of: 'screen_minutes', to: 6, most: 60 }), daily({ of: 'screen_minutes', from: 22, to: 6, most: 60 }),
    daily({ of: 'screen_minutes', near: 'bedtime', most: 10 }), daily({ of: 'screen_minutes', within: 60, most: 10 }), daily({ of: 'screen_minutes', near: 'waking', within: 15, most: 10 }), daily({ of: 'steps', least: 1, most: 2 }), weekly({ of: 'workouts' }, { of: 'heart', only: [], least: 0 })
  ]) ask('normalRule', shared.normalRule, rule)

  // The three things a habit could be kept by before rules existed.
  const autos: (shared.HabitAuto | null)[] = [null, { type: 'workout' }, { type: 'sleep', hours: 7.5 }, { type: 'sleep', hours: 8 }, { type: 'journal', kind: null }, { type: 'journal', kind: 'evening' }]
  for (const auto of autos) ask('ruleOfAuto', shared.ruleOfAuto, auto)
  for (const rule of [
    ...autos.map(auto => shared.ruleOfAuto(auto)), weekly({ of: 'workouts', least: 1 }), daily({ of: 'workouts', least: 2 }), daily({ of: 'workouts', only: ['a'], least: 1 }), daily({ of: 'workouts', most: 1 }), daily({ of: 'workouts', from: 6, to: 12, least: 1 }), daily({ of: 'workouts' }),
    ...[0.5, 1, 14, 14.5].map(least => daily({ of: 'sleep_hours', least })), daily({ of: 'sleep_hours', only: ['a'], least: 8 }), daily({ of: 'journal', only: ['free', 'evening'], least: 1 }), daily({ of: 'journal', only: ['letter'], least: 1 }), daily({ of: 'journal', only: [], least: 1 }), daily({ of: 'journal', least: 2 }),
    daily({ of: 'screen_minutes', near: 'bedtime', within: 60, most: 10 }), daily({ of: 'workouts', near: 'bedtime', within: 60, least: 1 }), daily({ of: 'workouts', least: 1 }, { of: 'journal', least: 1 }), daily({ of: 'steps', least: 1 }), daily()
  ]) ask('autoOfRule', (of: Rule | null) => byKind(kind => shared.autoOfRule(kind, of)), rule)
  for (const kind of kinds) {
    for (const rule of [null, daily({ of: 'steps', least: 8000 }), daily({ of: 'screen_minutes', most: 120 }), daily({ of: 'screen_minutes', most: 0 }), daily({ of: 'screen_minutes' }), daily({ of: 'steps', least: 8000 }, { of: 'unlocks', most: 60 }), weekly({ of: 'workouts', least: 3 })]) {
      ask('isAtMost', shared.isAtMost, { kind, rule })
      ask('ruleNotes', ruleNotes, { kind, rule })
    }
    for (const rule of [daily({ of: 'coding_minutes', from: 22, to: 6, least: 60 }), daily({ of: 'screen_minutes', near: 'bedtime', within: 60, most: 10 }), daily({ of: 'screen_minutes', near: 'waking', within: 60, most: 10 }), weekly({ of: 'coding_minutes', from: 22, to: 6 }, { of: 'screen_minutes', near: 'bedtime', within: 30, most: 5 })]) ask('ruleNotes', ruleNotes, { kind, rule })
  }
  for (const condition of [{ of: 'steps' }, { of: 'steps', from: 6, to: 12 }, { of: 'steps', from: 22, to: 6 }, { of: 'steps', from: 12, to: 12 }, { of: 'steps', from: 23, to: 24 }, { of: 'steps', from: 6 }, { of: 'steps', to: 6 }] as Condition[]) ask('overMidnight', shared.overMidnight, condition)

  // A habit that asks for at most so much never waits, whatever its day looks like.
  const ruled = (kind: Kind, rule: Rule | null, more: Partial<TodayHabit> = {}, schedule: Habit['schedule'] = everyDay): TodayHabit => ({
    habit: { id: 'rule-habit', name: 'Telefon', kind, area: 'mind', unit: kind === 'boolean' ? null : 'min', target: kind === 'boolean' ? null : 120, minimalTarget: null, cue: null, minimalLabel: null, schedule, templateId: null, auto: null, rule, time: null, startDate: '2026-11-01', position: 0, archivedAt: null, createdAt: '2026-11-01T08:00:00.000Z' },
    due: true,
    log: null,
    counted: null,
    stats: { consistency: null, kept: 0, expected: 0, streak: 0, streakUnit: schedule.type === 'timesPerWeek' ? 'weeks' : 'days', keptThisWeek: 0 },
    ...more
  })
  const byRule = (status: NonNullable<TodayHabit['log']>['status'], value: number | null, auto = true): TodayHabit['log'] => ({ habitId: 'rule-habit', date: TODAY, status, value, auto, updatedAt: '2026-12-17T08:00:00.000Z' })
  for (const item of [
    ruled('boolean', null), ruled('boolean', daily({ of: 'steps', least: 8000 })), ruled('boolean', daily({ of: 'screen_minutes', most: 120 })), ruled('boolean', daily({ of: 'steps', least: 8000 }, { of: 'unlocks', most: 60 })),
    ruled('limit', null), ruled('limit', daily({ of: 'screen_minutes' })), ruled('duration', daily({ of: 'coding_minutes' })), ruled('duration', daily({ of: 'coding_minutes' }), { log: byRule('partial', 30) }), ruled('duration', daily({ of: 'coding_minutes' }), { log: byRule('done', 130) }),
    ruled('boolean', daily({ of: 'screen_minutes', most: 120 }), { log: byRule('missed', null) }), ruled('boolean', daily({ of: 'screen_minutes', most: 120 }), { due: false }), ruled('boolean', daily({ of: 'steps', least: 8000 }), { due: false }),
    ruled('boolean', weekly({ of: 'workouts', least: 3 }), {}, onceAWeek), ruled('boolean', weekly({ of: 'workouts', least: 3 }), { stats: { consistency: 1, kept: 1, expected: 1, streak: 1, streakUnit: 'weeks', keptThisWeek: 1 } }, onceAWeek), ruled('boolean', weekly({ of: 'screen_minutes', most: 600 }), {}, onceAWeek)
  ]) ask('habitWaits', shared.habitWaits, item)

  // The form of a rule: what it offers, what a condition begins with, and the way to a rule and back.
  for (const kind of kinds) for (const week of [false, true]) ask('ruleSourcesFor', sourcesFor, kind, week)
  for (const of of names) {
    ask('ruleLimitsFor', (name: Name) => limitsFor(shared.HABIT_SOURCES[name]), of)
    ask('ruleUnitOf', (name: Name) => ruleUnitOf(name, shared.HABIT_SOURCES[name]), of)
    for (const week of [false, true]) {
      ask('ruleWhensFor', (name: Name, over: boolean) => whensFor(shared.HABIT_SOURCES[name], over), of, week)
      ask('newCondition', newCondition, of, week)
    }
  }
  const phone = newCondition('screen_minutes', false)
  const moved: ConditionDraft[] = [{ ...phone, when: 'hours', from: 22, to: 6, only: ['a'], amount: '45', limit: 'least' }, { ...phone, when: 'bedtime', within: 30 }, { ...newCondition('workouts', true), when: 'waking', within: 15 }]
  for (const condition of moved) for (const of of names) for (const week of [false, true]) ask('withSource', withSource, condition, of, week)
  for (const all of [[], ...names.map(of => [newCondition(of, false)]), [newCondition('workouts', false), newCondition('steps', false)], [newCondition('workouts', false), newCondition('sleep_hours', false)], ...moved.map(condition => [newCondition('steps', false), condition])]) ask('canBeWeekly', canBeWeekly, all)

  const kept: Rule[] = [
    ...shared.HABIT_RULE_PRESETS.map(preset => preset.rule), daily({ of: 'sleep_hours', least: 7.5 }), daily({ of: 'screen_minutes', near: 'waking', within: 15, most: 0 }), daily({ of: 'coding_minutes', from: 22, to: 6, only: ['notes', 'baseline'], least: 90 }), weekly({ of: 'food_logged', least: 5 }),
    daily({ of: 'steps' }), weekly({ of: 'workouts' }), daily({ of: 'protein', least: 0.000001 }), daily({ of: 'steps', least: 12345.678901234 }), daily({ of: 'coding_minutes', least: 60 }, { of: 'unlocks', most: 60 }, { of: 'journal', only: ['evening'], least: 1 }), daily({ of: 'food_logged', least: 1 }, { of: 'energy_on_target', least: 1 })
  ]
  for (const rule of [null, ...kept]) ask('draftOf', (of: Rule | null) => byKind(kind => draftOf(of, kind)), rule)
  const typed = (amount: string): RuleDraft => ({ on: true, weekly: false, all: [{ ...newCondition('steps', false), amount }, { ...newCondition('food_logged', false), amount }, { ...phone, amount }] })
  const drafts: RuleDraft[] = [
    ...kept.map(rule => draftOf(rule, 'boolean')),
    { on: true, weekly: true, all: [newCondition('sleep_hours', false), { ...phone, when: 'bedtime' }] },
    { on: true, weekly: false, all: [{ ...newCondition('food_logged', false), limit: 'most' }, { ...newCondition('workouts', false), when: 'hours', from: 5, to: 9, limit: 'most' }] },
    { on: false, weekly: false, all: [{ ...newCondition('journal', false), when: 'waking', only: ['evening'] }] },
    { on: true, weekly: true, all: [{ ...newCondition('energy_on_target', true), when: 'hours' }, { ...newCondition('food_logged', true), amount: 'pięć' }] },
    { on: true, weekly: false, all: [] },
    { on: true, weekly: false, all: [newCondition('steps', false), newCondition('unlocks', false), newCondition('journal', false), newCondition('workouts', false)] },
    { on: true, weekly: false, all: [{ ...phone, only: ['b', 'a', 'b'] }, { ...phone, when: 'bedtime', only: ['a'] }, { ...phone, when: 'hours', only: ['a'] }] },
    { on: true, weekly: false, all: [{ ...newCondition('steps', false), only: ['a'] }, { ...newCondition('journal', false), only: [] }] },
    typed('abc')
  ]
  for (const draft of drafts) ask('fittedDraft', (of: RuleDraft) => byKind(kind => fittedDraft(of, kind)), draft)
  // The same drafts, and a number as it is typed.
  for (const draft of [...drafts, ...['', ' ', '1,5', '2.5', ' 3 ', '-1', '1 000', '0', '5,'].map(typed)]) ask('readDraft', (of: RuleDraft) => byKind(kind => readDraft(of, kind)), draft)
  for (const rule of [daily({ of: 'screen_minutes', most: 2000 }), weekly({ of: 'workouts', least: 99 }), weekly({ of: 'food_logged', least: 9 }), daily({ of: 'steps', least: 0 }, { of: 'unlocks', most: 9999 }), daily({ of: 'heart', least: 1 })]) {
    for (const path of ['rule.all.0.least', 'rule.all.0.most', 'rule.all.1.most', 'rule.all.5.least', 'rule.all.0.of', 'rule.all.0.near', 'rule.all', 'schedule', 'minimalTarget']) ask('fieldProblem', (at: string, of: Rule) => fieldProblem({ path: at, message: '' }, of), path, rule)
  }

  // The days a rule was tried on, as the preview draws them.
  type Tried = shared.HabitTry['days']
  const tried = (...days: [value: number | null, status: Tried[number]['status'], known: boolean][]): Tried => days.map(([value, status, known], index) => ({ date: shared.addDays('2026-11-20', index), value, parts: [{ value, final: true }], status, known }))
  const triedDays: Tried[] = [
    [],
    tried([0, 'missed', true], [30, 'partial', true], [120, 'done', true], [60, 'minimal', true], [null, null, false], [45, 'skipped', true]),
    tried([0, 'done', true], [0, 'done', true]),
    tried([null, 'done', true], [null, 'missed', true], [null, null, false], [null, 'minimal', true], [null, 'partial', true], [null, null, true]),
    tried([7.5, 'done', true], [6.25, 'missed', true], [null, 'missed', false])
  ]
  for (const days of triedDays) for (const asked of [null, 0, 7, 60, 500]) ask('tryChart', tryChart, days, asked)

  // A rule in words, as keys with what goes into them, and as the sentences the texts make of them.
  const texts = JSON.parse(readFileSync(resolve(import.meta.dirname, '../i18n/locales/pl.json'), 'utf8')) as unknown
  /** The texts of pl.json the way the app says them: the form for the number, then what goes into it. */
  const said = (key: string, named: Record<string, unknown> = {}, count?: number): string => {
    const text = key.split('.').reduce<unknown>((at, part) => (typeof at === 'object' && at !== null ? (at as Record<string, unknown>)[part] : undefined), texts)
    if (typeof text !== 'string') throw new Error(`No text for ${key}`)
    const forms = text.split(' | ')
    const form = count === undefined ? forms[0]! : forms[polishPlural(count, forms.length)]!
    return form.replace(/\{(\w+)\}/g, (_, name: string) => String(named[name]))
  }
  const say = (lines: Words[]): string[] => lines.map(line => wordsText(line, said))
  type Ruled = Parameters<typeof ruleWords>[0]
  const yesNo = (rule: Rule | null): Ruled => ({ kind: 'boolean', target: null, rule })
  const amount = (kind: Kind, target: number | null, rule: Rule): Ruled => ({ kind, target, rule })
  const apps = { 'com.instagram.android': 'Instagram', 'com.zhiliaoapp.musically': 'TikTok', 'org.mozilla.firefox': 'Firefox' }
  const inWords: Ruled[] = [
    yesNo(null),
    ...shared.HABIT_RULE_PRESETS.map(preset => yesNo(preset.rule)),
    ...names.flatMap(of => [
      yesNo(daily({ of, least: 1 })), yesNo(daily({ of, least: 5 })), yesNo(daily({ of, most: 2 })), yesNo(daily({ of })), yesNo(weekly({ of, least: 3 })), yesNo(daily({ of, from: 6, to: 12, least: 1.5 })), yesNo(weekly({ of, from: 22, to: 6, most: 22 })),
      amount('quantity', 12, daily({ of })), amount('limit', 90, daily({ of })), amount('duration', 150, weekly({ of })), amount('limit', null, daily({ of })), amount('quantity', null, weekly({ of }))
    ]),
    ...[15, 30, 60, 90, 180].flatMap(within => [yesNo(daily({ of: 'screen_minutes', near: 'bedtime', within, most: 10 })), yesNo(daily({ of: 'unlocks', near: 'waking', within, most: 3 }))]),
    yesNo(daily({ of: 'screen_minutes', near: 'noon', within: 60, most: 10 })), yesNo(daily({ of: 'heart', least: 1 })),
    yesNo(daily({ of: 'screen_minutes', only: ['com.instagram.android'], most: 30 })), yesNo(daily({ of: 'screen_minutes', only: ['com.instagram.android', 'com.zhiliaoapp.musically', 'org.mozilla.firefox'], most: 30 })),
    yesNo(daily({ of: 'screen_minutes', only: ['com.instagram.android', 'com.unknown.app', 'com.zhiliaoapp.musically', 'org.mozilla.firefox', 'x'], most: 30 })), yesNo(daily({ of: 'screen_minutes', only: [], most: 30 })),
    yesNo(daily({ of: 'coding_minutes', only: ['baseline', 'notes'], least: 60 })), yesNo(daily({ of: 'journal', only: ['evening', 'three_good_things'], least: 1 })), yesNo(daily({ of: 'journal', only: ['letter'], least: 2 })),
    yesNo(daily({ of: 'coding_minutes', least: 60 }, { of: 'unlocks', most: 60 }, { of: 'steps', least: 8000 })), yesNo(daily({ of: 'coding_minutes', least: 60 }, { of: 'heart', most: 60 })),
    amount('duration', 7.5, daily({ of: 'sleep_hours' })), amount('quantity', 8000, weekly({ of: 'steps' })), amount('duration', 0.5, daily({ of: 'coding_minutes' })), amount('limit', 2.25, daily({ of: 'sleep_hours' }))
  ]
  // The names of apps are asked for only where a condition picks some: once with them, once without.
  const inWordsOf = (habit: Ruled, known: Record<string, string>) => ({ words: ruleWords(habit, known), said: say(ruleWords(habit, known)), threshold: ruleThreshold(habit), reads: habit.rule === null || readsRule(habit.rule) })
  for (const habit of inWords) for (const known of habit.rule?.all.some(condition => condition.of === 'screen_minutes' && condition.only !== undefined) ? [apps, {}] : [{}]) ask('ruleWords', inWordsOf, habit, known)

  // What a rule counted, next to what it asks for.
  type Counted = { parts: { value: number | null, final: boolean }[] }
  const parts = (...values: [number | null, boolean][]): Counted => ({ parts: values.map(([value, final]) => ({ value, final })) })
  const counts: [Ruled, Counted | null][] = [
    ...names.flatMap(of => [yesNo(daily({ of, least: 2 })), yesNo(daily({ of, most: 90 })), yesNo(weekly({ of, least: 3 })), amount('limit', 90, daily({ of }))].flatMap(habit => [parts([null, false]), parts([0, false]), parts([1, true]), parts([2.5, false])].map((counted): [Ruled, Counted] => [habit, counted]))),
    [yesNo(daily({ of: 'screen_minutes', near: 'bedtime', within: 60, most: 10 })), parts([null, false])], [yesNo(daily({ of: 'screen_minutes', near: 'bedtime', within: 60, most: 10 })), parts([12, true])],
    [yesNo(daily({ of: 'coding_minutes', least: 60 }, { of: 'unlocks', most: 60 }, { of: 'steps', least: 8000 })), parts([80, false], [41, false], [null, false])],
    [yesNo(daily({ of: 'coding_minutes', least: 60 }, { of: 'unlocks', most: 60 }, { of: 'steps', least: 8000 })), parts([80, false], [41, false])],
    [yesNo(daily({ of: 'coding_minutes', least: 60 }, { of: 'heart', most: 60 }, { of: 'food_logged', least: 1 })), parts([80, true], [41, true], [0, true])],
    [yesNo(daily({ of: 'coding_minutes', least: 60 }, { of: 'screen_minutes', near: 'noon', within: 60, most: 10 })), parts([null, true], [41, true])],
    [yesNo(weekly({ of: 'workouts', least: 3 }, { of: 'food_logged', least: 5 })), parts([2, false], [5, false])],
    [amount('quantity', null, daily({ of: 'steps' })), parts([4000, false])], [amount('quantity', null, daily({ of: 'steps' })), parts([null, false])], [yesNo(daily({ of: 'steps', least: 8000 })), null], [yesNo(null), parts([1, true])], [yesNo(null), null], [amount('duration', 7.5, daily({ of: 'sleep_hours' })), parts([6.75, true])]
  ]
  const countedOf = (habit: Ruled, counted: Counted | null, past: boolean) => ({ words: countedWords(habit, counted, past), said: say(countedWords(habit, counted, past)) })
  for (const [habit, counted] of counts) {
    // Whether the day is today matters only where nothing was recorded, and in a week.
    for (const past of counted === null || habit.rule?.weekly || counted.parts.some(part => part.value === null) ? [false, true] : [false]) ask('countedWords', countedOf, habit, counted, past)
  }
  // The row of today: a day nobody counted says what each condition is missing.
  for (const [habit, counted] of counts.slice(-14)) ask('todayWords', todayWords, habit, counted)
  for (const habit of [yesNo(daily({ of: 'coding_minutes', least: 60 }, { of: 'unlocks', most: 60 }, { of: 'heart', least: 1 })), yesNo(daily({ of: 'screen_minutes', near: 'bedtime', within: 60, most: 10 }, { of: 'energy_on_target', least: 1 })), amount('limit', 120, weekly({ of: 'screen_minutes' }))]) ask('todayWords', todayWords, habit, null)
  const partial = byRule('partial', 30)
  for (const counted of [null, { value: 30, final: false, ...parts([30, false]) }, { value: 30, final: true, ...parts([30, true]) }, { value: null, final: false, ...parts([null, false], [null, false]) }, { value: null, final: false, ...parts([null, false], [4, false]) }]) {
    for (const log of [null, partial, byRule('done', 130), byRule('missed', 0), byRule('minimal', 60), byRule('skipped', null, false)]) ask('stillCounting', stillCounting, { counted, log })
  }

  // What has to be recorded before a rule can be tried on days already lived.
  const lived = (...days: (number | null)[][]): Tried => days.map((values, index) => ({ date: shared.addDays('2026-11-20', index), value: values.length === 1 ? values[0]! : null, parts: values.map(value => ({ value, final: true })), status: null, known: values.every(value => value !== null) }))
  for (const [rule, days] of [
    [daily({ of: 'steps', least: 8000 }), lived([null], [null])], [daily({ of: 'steps', least: 8000 }), lived([null], [0])], [daily({ of: 'steps', least: 8000 }), lived()],
    [daily({ of: 'screen_minutes', most: 120 }, { of: 'unlocks', most: 60 }, { of: 'coding_minutes', least: 60 }), lived([null, null, null], [null, null, 30])], [daily({ of: 'screen_minutes', most: 120 }, { of: 'unlocks', most: 60 }, { of: 'coding_minutes', least: 60 }), lived([null, null, null], [null, 4, null])],
    [daily({ of: 'screen_minutes', near: 'bedtime', within: 60, most: 10 }, { of: 'focus_minutes', least: 60 }, { of: 'energy_on_target', least: 1 }), lived([null, null, null])], [daily({ of: 'heart', least: 1 }, { of: 'food_logged', least: 1 }, { of: 'protein', least: 100 }), lived([null, null, null])],
    [daily({ of: 'steps', least: 8000 }, { of: 'workouts', least: 1 }), lived([5000], [6000])], [daily({ of: 'screen_minutes', near: 'noon', within: 60, most: 10 }, { of: 'sleep_hours', least: 7 }), lived([null, null])]
  ] as [Rule, Tried][]) ask('ruleNeeds', ruleNeeds, rule, days)

  const units = ['times', 'minutes', 'hours', 'steps', 'grams', 'yes'] as const
  for (const unit of units) {
    for (const value of [0, 0.25, 1, 1.5, 7.5, 7.51, 45, 59.6, 60, 90, 100, 120.4, 1440, 8000]) {
      ask('ruleAmountText', ruleAmountText, unit, value)
      ask('ruleUsualText', ruleUsualText, unit, value)
    }
  }
  cases.habitRuleConstants = [{ args: [], result: { NEAR: shared.NEAR, TRY_DAYS: shared.TRY_DAYS, UNITS: units } }]
}

// The week of a review: which one an address stands for, up to which day it counts, which of its
// parts have numbers, and when the server writes one by itself.
{
  const todays = ['2026-12-23', '2026-12-27', '2026-12-28', '2027-01-01']
  for (const today of todays) {
    for (const address of ['2026-12-14', '2026-12-17', '2026-12-20', '2026-12-21', '2026-12-23', '2026-12-27', '2026-12-28', '2027-03-01', '2026-02-31', '2026-1-5', 'now', '', null, ...times(8, () => day(-60, 30))]) {
      ask('weekAt', shared.weekAt, address, today)
    }
    for (const monday of ['2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04']) ask('countedTo', shared.countedTo, monday, today)
  }
  const whole: WeekFacts = {
    from: '2026-12-21',
    to: '2026-12-23',
    over: false,
    habits: { kept: 5, expected: 6, each: [{ id: '0199c5a0-0000-7000-8000-000000000001', name: 'Rozciąganie', area: 'mind', kept: 3, expected: 3, days: ['done', 'minimal', 'open'] }] },
    tasks: { done: 3, open: 1 },
    training: { workouts: 1, sets: 14, volumeKg: 2480, muscles: [{ muscle: 'quadriceps', sets: 6 }], records: 2, sessions: [{ date: '2026-12-22', name: 'Dzień A', sets: 14, volumeKg: 2480 }] },
    weight: { trendKg: 74.5, perWeekKg: -0.31 },
    nutrition: { days: [{ date: '2026-12-21', kcal: 2100, proteinG: 120 }], kcal: 2100, proteinG: 120, targetKcal: 2300, targetProteinG: 130 },
    sleep: { nights: [{ date: '2026-12-21', hours: 7.4 }], hours: 7.4, usual: { low: 6.5, high: 8 } },
    steps: { days: [{ date: '2026-12-21', steps: 8432 }], perDay: 8432 },
    mood: { days: [{ date: '2026-12-21', mood: 4, energy: 3, stress: 2 }], mood: 4, energy: 3, stress: 2, sleepHours: 7.5 },
    journal: { entries: 1 },
    before: null
  }
  const parts = ['habits', 'tasks', 'training', 'weight', 'nutrition', 'sleep', 'steps', 'mood', 'journal'] as const
  ask('areasOf', shared.areasOf, whole)
  ask('areasOf', shared.areasOf, { ...whole, ...Object.fromEntries(parts.map(part => [part, null])) })
  // Each part alone: the weight counts to food, the journal to mood.
  for (const only of parts) ask('areasOf', shared.areasOf, { ...whole, ...Object.fromEntries(parts.filter(part => part !== only).map(part => [part, null])) })
  times(30, () => ask('areasOf', shared.areasOf, { ...whole, ...Object.fromEntries(parts.filter(() => chance(0.5)).map(part => [part, null])) }))

  const due = (at: string, timeZone: string, dayStartHour: number, time: string) => shared.weekDue(new Date(at), { timeZone, dayStartHour, time })
  // From a Sunday evening to a Wednesday, around midnight and the hours a day starts at, in summer
  // and winter, and on the Mondays after the clocks change in Europe.
  const moments = [
    '2026-06-14T21:00:00Z', '2026-06-14T22:30:00Z', '2026-06-15T00:30:00Z', '2026-06-15T01:00:00Z', '2026-06-15T05:59:00Z', '2026-06-15T06:00:00Z', '2026-06-15T06:05:00Z', '2026-06-15T12:05:00Z',
    '2026-06-15T21:31:00Z', '2026-06-15T23:30:00Z', '2026-06-16T00:59:00Z', '2026-06-16T01:00:00Z', '2026-06-16T10:00:00Z', '2026-06-16T22:00:00Z', '2026-06-17T01:30:00Z', '2026-06-17T10:00:00Z',
    '2026-10-25T23:30:00Z', '2026-10-26T06:30:00Z', '2026-10-26T07:30:00Z', '2026-03-30T05:30:00Z', '2026-03-30T06:30:00Z', '2026-12-28T06:59:00Z', '2026-12-28T07:00:00Z', '2026-12-29T23:30:00Z'
  ]
  for (const zone of ['Europe/Warsaw', 'America/New_York', 'Asia/Kolkata', 'UTC']) {
    for (const start of [0, 3, 4]) for (const time of ['00:00', '02:30', '08:00', '23:30']) for (const moment of moments) ask('weekDue', due, moment, zone, start, time)
  }
}

// Where a day went: how the page „Czas” lays out what the server says of a day and of many days.
// The counting itself is the server's and has no version in Dart. Nothing here is left to chance,
// and it has its numbers at its own end, so the questions around these stay as they are.
{
  const DAY = shared.DAY_S
  /** Seconds since midnight of an hour written as `HH:MM`. */
  const sec = (hour: string): number => Number(hour.slice(0, 2)) * 3600 + Number(hour.slice(3, 5)) * 60
  const uuid = (index: number): string => `01940000-0000-7000-8000-${String(index).padStart(12, '0')}`
  const zeros = Array.from({ length: 24 }, () => 0)

  // Looks at the phone from 7:10 on, every eighteen minutes, a minute and a half each and every sixth a quarter of an hour. None while the coding was unbroken.
  const blocks = [{ at: sec('09:10'), seconds: 55 * 60 }, { at: sec('13:00'), seconds: 80 * 60 }]
  const looks = Array.from({ length: 60 }, (_, index) => ({ at: sec('07:10') + index * 18 * 60, seconds: index % 6 === 0 ? 900 : 90 }))
    .filter(look => !blocks.some(block => look.at < block.at + block.seconds && look.at + look.seconds > block.at))
    .slice(0, 40)

  /** A Tuesday as the server tells it: a night, a meeting and an errand, coding in two projects, a workout, and the phone and the steps of the whole day. */
  const timeDay = (more: Partial<shared.TimeDay> = {}): shared.TimeDay => ({
    date: '2026-12-22',
    sleep: { from: sec('23:10') - DAY, to: sec('07:05'), hours: 7.4 },
    workouts: [{ id: uuid(1), name: 'Góra A', at: sec('17:30'), seconds: 65 * 60 }],
    plan: [
      { id: uuid(2), title: 'Spotkanie zespołu', event: true, at: sec('10:00'), seconds: 30 * 60, done: false },
      { id: uuid(3), title: 'Odebrać paczkę', event: false, at: sec('16:15'), seconds: null, done: true }
    ],
    coding: {
      until: DAY,
      seconds: 15_900,
      hours: shared.hoursOf([{ at: sec('09:10'), seconds: 5400 }, { at: sec('11:00'), seconds: 2700 }, { at: sec('13:00'), seconds: 7800 }]),
      spans: [{ at: sec('09:10'), seconds: 5400, project: 'baseline' }, { at: sec('11:00'), seconds: 2700, project: 'notatki' }, { at: sec('13:00'), seconds: 7800, project: 'baseline' }],
      projects: [{ name: 'baseline', seconds: 13_200 }, { name: 'notatki', seconds: 2700 }],
      languages: [{ name: 'TypeScript', seconds: 11_000 }, { name: 'Vue', seconds: 4900 }],
      editors: [{ name: 'VS Code', seconds: 15_900 }],
      categories: [{ name: 'Coding', seconds: 15_900 }]
    },
    screen: {
      until: DAY,
      seconds: 9600,
      unlocks: 40,
      hours: shared.hoursOf(looks),
      unlocksByHour: zeros.map((_, hour) => looks.filter(look => Math.floor(look.at / 3600) === hour).length),
      sessions: looks,
      apps: [{ id: 'org.mozilla.firefox', name: 'Firefox', seconds: 4200, hours: zeros }, { id: 'com.example.chat', name: 'Czat', seconds: 2700, hours: zeros }, { id: 'com.example.maps', name: 'Mapy', seconds: 900, hours: zeros }],
      phones: 1
    },
    steps: zeros.map((_, hour) => (hour < 7 ? null : hour === 17 ? 2400 : hour === 8 ? 1214 : hour < 22 ? 200 : 0)),
    focus: { seconds: 8100, blocks },
    aroundSleep: { beforeSec: 1320, duringSec: 180, duringTimes: 2, afterSec: 720, putDownMin: 35, pickedUpMin: 5 },
    ...more
  })
  const nothing = (date = '2026-12-22'): shared.TimeDay => ({ date, sleep: null, workouts: [], plan: [], coding: null, screen: null, steps: null, focus: null, aroundSleep: null })
  const whole = timeDay()
  const [phone, editor] = [whole.screen!, whole.coding!]
  /** The night that began on the evening of that Tuesday. */
  const after = timeDay({ date: '2026-12-23', sleep: { from: sec('23:20') - DAY, to: sec('06:50'), hours: 7.1 } })
  /** As many projects as asked for, an hour apart, each coded in ten minutes longer than the one before. */
  const projects = (count: number): shared.TimeDay['coding'] => ({
    ...editor,
    spans: ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, count).map((project, index) => ({ at: sec('08:00') + index * 3600, seconds: 600 * (index + 1), project })),
    projects: ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, count).map((name, index) => ({ name, seconds: 600 * (index + 1) }))
  })
  /** A day read only up to some hours: the phone to 14:00 and the editor to 15:30. */
  const partly = timeDay({ screen: { ...phone, until: sec('14:00') }, coding: { ...editor, until: sec('15:30') } })

  for (const second of [0, 59, 60, 25_500, 25_559, 36_612.7, 83_400, DAY]) ask('clockOf', timeView.clockOf, second)
  for (const seconds of [0, 0.4, 20, 59.4, 59.6, 60, 90, 1320, 3599, 3600, 9600, 11_532.4]) ask('secondsText', timeView.secondsText, seconds)

  const days: [shared.TimeDay, shared.TimeDay | null][] = [
    [whole, null], [nothing(), null],
    // What the day has nothing of: no row, also for steps nothing counted or that add up to none, a phone never unlocked, and focus without a block.
    [timeDay({ workouts: [], plan: [], steps: null }), null],
    [timeDay({ steps: zeros.map(() => null), screen: { ...phone, sessions: [] }, focus: { seconds: 0, blocks: [] } }), null],
    [timeDay({ steps: zeros }), null],
    // Asleep after midnight, the evening of the next night, and the days that have none of it.
    [timeDay({ sleep: { from: sec('00:40'), to: sec('08:10'), hours: 7.1 } }), null],
    [whole, after], [nothing(), after], [nothing(), { ...after, sleep: { from: sec('00:30'), to: sec('07:00'), hours: 6.2 } }], [nothing(), { ...after, date: '2026-12-24' }], [nothing(), nothing('2026-12-23')],
    // A workout that runs past midnight, and a thing of the plan that does, one of no length and one of none said.
    [timeDay({ workouts: [{ id: uuid(1), name: 'Nogi', at: sec('23:30'), seconds: 3600 }, { id: uuid(4), name: 'Rozciąganie', at: sec('06:00'), seconds: 20 }] }), null],
    [timeDay({ plan: [{ id: uuid(2), title: 'Kino', event: true, at: sec('22:30'), seconds: 3 * 3600, done: false }, { id: uuid(3), title: 'Leki', event: false, at: sec('08:00'), seconds: 0, done: false }, { id: uuid(5), title: 'Telefon do mamy', event: false, at: 0, seconds: null, done: false }] }), null],
    // Read only up to some hour.
    [timeDay({ screen: { ...phone, until: sec('14:00') } }), null], [partly, null],
    // Coding that stopped for a moment, four projects and six, a project the day does not tell the seconds of, spans of no length, and only the total of the day.
    [timeDay({ coding: { ...editor, spans: [{ at: sec('09:00'), seconds: 600, project: 'baseline' }, { at: sec('09:11'), seconds: 600, project: 'baseline' }, { at: sec('09:30'), seconds: 600, project: 'baseline' }] } }), null],
    [timeDay({ coding: projects(4) }), null], [timeDay({ coding: projects(6) }), null],
    [timeDay({ coding: { ...editor, projects: [{ name: 'notatki', seconds: 2700 }] } }), null],
    [timeDay({ coding: { ...editor, spans: [{ at: sec('09:00'), seconds: 0, project: 'pusty' }, { at: sec('10:00'), seconds: 900, project: 'baseline' }] } }), null],
    [timeDay({ coding: { ...editor, hours: null, spans: null }, focus: null }), null],
    // The phone alone, and coding alone.
    [{ ...nothing(), screen: phone }, null], [{ ...nothing(), coding: editor }, null]
  ]
  for (const [day, next] of days) {
    ask('timeRows', timeView.timeRows, day, next)
    ask('stretchTable', (of: shared.TimeDay, then: shared.TimeDay | null) => timeView.stretchTable(timeView.timeRows(of, then)), day, next)
    ask('hourTable', timeView.hourTable, day)
    ask('todayLines', timeView.todayLines, day)
  }
  ask('todayLines', timeView.todayLines, null)
  ask('todayLines', timeView.todayLines, timeDay({ screen: { ...phone, seconds: 4140, until: sec('14:02') }, coding: { ...editor, seconds: 8040, until: sec('13:00') } }))
  for (const kind of timeView.TIME_ROWS) for (const project of [null, 'baseline']) ask('rowName', timeView.rowName, { kind, project })
  for (const most of [30, 25, 24, 13, 12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]) ask('dayTicks', timeView.dayTicks, most)

  // One moment of a day: what lies over it, what the phone and the steps counted in its hour, and the nearest thing within reach.
  const momentOf = (day: shared.TimeDay, next: shared.TimeDay | null, second: number, reach: number) => timeView.timeAt(timeView.timeRows(day, next), day, second, reach)
  for (const [hour, reach] of [['10:10', 0], ['03:00', 0], ['17:45', 0], ['09:30', 0], ['06:30', 0], ['16:00', 600], ['16:00', 900], ['12:00', 6 * 3600], ['10:39', 3600], ['23:40', 0], ['00:00', 0], ['16:15', 0]] as const) ask('timeAt', momentOf, whole, after, sec(hour), reach)
  for (const second of [DAY, DAY - 0.5, 36_612.7, -30]) ask('timeAt', momentOf, timeDay({ steps: zeros.map(() => 10) }), null, second, 0)
  ask('timeAt', momentOf, partly, null, sec('15:00'), 1200)
  ask('timeAt', momentOf, nothing(), null, sec('12:00'), 3600)

  // The numbers of a day next to what is usual.
  const usual: shared.TimeReport['usual'] = { screenSec: { low: 7200, high: 12_600 }, unlocks: { low: 31.4, high: 58.6 }, codingSec: { low: 9000, high: 9010 }, focusSec: null }
  const noUsual: shared.TimeReport['usual'] = { screenSec: null, unlocks: null, codingSec: null, focusSec: null }
  for (const day of [whole, timeDay({ coding: null, focus: null }), timeDay({ screen: null, focus: null }), nothing(), partly]) for (const range of [usual, noUsual, null]) ask('dayFigures', timeView.dayFigures, day, range)
  ask('dayFigures', timeView.dayFigures, whole, { ...usual, unlocks: { low: 40, high: 40.3 }, focusSec: { low: 20, high: 4000 } })
  for (const until of [DAY, DAY + 60, sec('14:02'), sec('14:00'), 0]) for (const today of [true, false]) ask('untilWords', timeView.untilWords, until, today)

  const around = whole.aroundSleep!
  for (const night of [
    around, null,
    // In the hand, not touched in the night, taken up at once; then time in the night without an unlock, one unlock, and many.
    { ...around, putDownMin: 0, duringSec: 0, duringTimes: 0, pickedUpMin: 0 }, { ...around, duringSec: 40, duringTimes: 0 }, { ...around, duringSec: 95, duringTimes: 1 }, { ...around, duringSec: 1500, duringTimes: 12 },
    // What is not known is left out.
    { beforeSec: null, duringSec: null, duringTimes: null, afterSec: null, putDownMin: null, pickedUpMin: null }, { beforeSec: null, duringSec: 0, duringTimes: 0, afterSec: 0, putDownMin: null, pickedUpMin: null },
    { ...around, duringSec: 0, duringTimes: null }, { ...around, duringSec: 300, duringTimes: null }, { beforeSec: 0, duringSec: 0, duringTimes: 0, afterSec: 0, putDownMin: 0, pickedUpMin: 0 }
  ]) ask('aroundSleepWords', timeView.aroundSleepWords, night)

  const named = (list: readonly { name: string, seconds: number }[]) => list.map(({ name, seconds }) => ({ name, seconds }))
  for (const list of [editor.languages, named(phone.apps), [{ name: 'Mapy', seconds: 900 }, { name: 'Zegar', seconds: 0 }, { name: 'Czat', seconds: 2700 }], [{ name: 'a', seconds: 60 }, { name: 'b', seconds: 60 }, { name: 'c', seconds: 61 }, { name: 'd', seconds: 20 }], [{ name: 'Zegar', seconds: 0 }], []]) ask('rankedBars', timeView.rankedBars, list)

  // Many days.
  const today = '2026-12-23'
  const totals = (date: string, more: Partial<shared.TimeTotals> = {}): shared.TimeTotals => ({ date, screenSec: 10_800, unlocks: 40, screenWhole: true, codingSec: 14_400, focusSec: 5400, workouts: 0, workoutSec: 0, sleepHours: 7.4, steps: 6000, ...more })
  const report = (more: Partial<shared.TimeReport> = {}): shared.TimeReport => ({
    from: '2026-11-24',
    to: today,
    days: [],
    usual: { screenSec: { low: 7200, high: 12_600 }, unlocks: null, codingSec: null, focusSec: { low: 1800, high: 9000 } },
    apps: [],
    projects: [],
    languages: [],
    screenByHour: null,
    codingByHour: null,
    screenByWeekday: [null, null, null, null, null, null, null],
    codingByWeekday: [null, null, null, null, null, null, null],
    training: { screenSec: null, codingSec: null, focusSec: null, sleepHours: null },
    ...more
  })
  for (const to of [today, '2027-01-10', '2028-03-01']) for (const period of ['month', 'quarter'] as const) ask('periodFrom', timeView.periodFrom, to, period)

  // A whole day, one the phone was read on in part, one without coding, and today, which is still going on.
  const lately = [totals('2026-12-20'), totals('2026-12-21', { screenWhole: false, screenSec: 3600 }), totals('2026-12-22', { screenSec: 9000, codingSec: null, focusSec: null }), totals(today, { screenWhole: false, screenSec: 1800, codingSec: 3600, focusSec: 1800 })]
  // Two weeks from a Monday, with an hour more of the phone in the second.
  const fortnight = Array.from({ length: 14 }, (_, index) => totals(`2026-12-${String(7 + index).padStart(2, '0')}`, { screenSec: index < 7 ? 7200 : 10_800, focusSec: index % 2 === 0 ? 3600 : null }))
  const phoneOnly = [totals('2026-12-20', { codingSec: null, focusSec: null })]
  const codingOnly = [totals('2026-12-20', { screenSec: null, unlocks: null, focusSec: null }), totals('2026-12-21', { screenSec: null, codingSec: null, focusSec: null })]
  for (const list of [lately, fortnight, fortnight.slice(0, 9), phoneOnly, codingOnly, []]) {
    ask('trendKinds', timeView.trendKinds, list)
    for (const kind of timeView.TREND_KINDS) for (const weeks of [false, true]) ask('trendLine', timeView.trendLine, list, kind, today, weeks)
  }
  const told = report({
    screenByHour: zeros.map((_, hour) => hour * 30),
    codingByHour: zeros.map((_, hour) => (hour === 10 ? 2400 : 0)),
    screenByWeekday: [7200, 9000, null, 10_800, 7200, 14_400, 12_600],
    training: {
      screenSec: { trained: { days: 9, mean: 8100 }, rest: { days: 17, mean: 10_260 } },
      codingSec: null,
      focusSec: { trained: { days: 6, mean: 4500 }, rest: { days: 12, mean: 40 } },
      sleepHours: { trained: { days: 8, mean: 7.6 }, rest: { days: 15, mean: 7.25 } }
    }
  })
  for (const of of [report(), told]) {
    for (const kind of timeView.TREND_KINDS) {
      ask('trendBand', timeView.trendBand, of.usual, kind)
      ask('hourMeans', timeView.hourMeans, of, kind)
      ask('weekdayMeans', timeView.weekdayMeans, of, kind)
    }
    ask('sideRows', timeView.sideRows, of.training)
  }

  // What is not there yet.
  const bare = (more: Partial<shared.TimeTotals>): shared.TimeTotals => ({ date: '2026-12-20', screenSec: null, unlocks: null, screenWhole: false, codingSec: null, focusSec: null, workouts: 1, workoutSec: 3600, sleepHours: 7, steps: null, ...more })
  for (const [list, day] of [[[bare({})], null], [[bare({}), bare({ screenSec: 0 })], nothing()], [[bare({ codingSec: 60 })], null], [[], whole], [[], null], [[], nothing()]] as const) ask('knownSources', timeView.knownSources, list, day)
  const link = (more: Partial<shared.CodingLink> = {}): shared.CodingLink => ({ linked: false, hours: true, problem: null, lastAt: null, days: 0, firstDay: null, lastDay: null, ...more })
  for (const known of [{ screen: false, coding: false }, { screen: true, coding: false }, { screen: false, coding: true }, { screen: true, coding: true }]) {
    for (const linked of [null, link(), link({ linked: true }), link({ linked: true, days: 40, firstDay: '2026-09-01', lastDay: '2026-10-10' }), link({ days: 12, firstDay: '2026-09-01', lastDay: '2026-09-12' })]) ask('sourceHints', timeView.sourceHints, known, linked)
  }

  ask('timeConstants', () => ({
    DAY_S: shared.DAY_S, HOUR_S: shared.HOUR_S, SAME_STRETCH_S: shared.SAME_STRETCH_S, FOCUS_MIN: shared.FOCUS_MIN, GLANCE_S: shared.GLANCE_S, BEFORE_SLEEP_MIN: shared.BEFORE_SLEEP_MIN, AFTER_WAKING_MIN: shared.AFTER_WAKING_MIN,
    USUAL_TIME_MIN_DAYS: shared.USUAL_TIME_MIN_DAYS, CODING_PROBLEMS: shared.CODING_PROBLEMS, PROJECT_ROWS: timeView.PROJECT_ROWS, TIME_ROWS: timeView.TIME_ROWS, ROW_TONES: timeView.ROW_TONES, ROW_MARKS: timeView.ROW_MARKS,
    TIME_FIGURES: timeView.TIME_FIGURES, TODAY_KINDS: timeView.TODAY_KINDS, TIME_PERIODS: timeView.TIME_PERIODS, TREND_KINDS: timeView.TREND_KINDS, SIDE_KINDS: timeView.SIDE_KINDS
  }))
}

// The card that links WakaTime: which words go with a reason, and which token is worth sending. Then
// the part of a week about the phone and coding: its numbers, and a range of minutes. Nothing here is
// left to chance.
{
  for (const problem of [null, ...shared.CODING_PROBLEMS, 'later', '']) {
    ask('problemKey', problemKey, problem)
    ask('refusalKey', refusalKey, problem)
  }
  // A token as the server takes it, or null for one it would not even try.
  const sent = (typed: string) => {
    const read = shared.CodingLinkInputSchema.safeParse({ token: typed })
    return read.success ? read.data.token : null
  }
  const tokens = [
    'waka_tok_0123456789', '  waka_tok_0123456789\n', '\twaka_tok_0123456789\r\n', '\u00a0waka_tok_0123456789\ufeff', 'waka_tok_0123456789\u0085', '1234567', '12345678', ' 1234567 ', '!~!~!~!~', 'waka tok 0123456789', 'waka_tok_zażółć', 'waka\ntok_0123456789', '', '        ',
    'x'.repeat(300), 'x'.repeat(301), ` ${'x'.repeat(300)} `
  ]
  for (const token of tokens) ask('codingToken', sent, token)

  // The server sends whole minutes. A range that reads the same at both ends is said once.
  for (const range of [{ low: 45, high: 85 }, { low: 0, high: 59 }, { low: 60, high: 60 }, { low: 59, high: 60 }, { low: 119, high: 121 }, { low: 150, high: 1440 }, { low: 0, high: 0 }, { low: 45.5, high: 90.25 }]) ask('minutesRange', minutesRange, range)

  const quiet: WeekFacts = { from: '2026-12-14', to: '2026-12-20', over: true, habits: null, tasks: null, training: null, weight: null, nutrition: null, sleep: null, steps: null, mood: null, journal: null, before: null }
  type Time = NonNullable<WeekFacts['time']>
  const phone: NonNullable<Time['screen']> = { days: 6, perDayMin: 205, unlocksPerDay: 64, usual: { low: 150, high: 260 }, beforePerDayMin: 190, apps: [{ name: 'Signal', minutes: 320 }, { name: 'Mapy', minutes: 45 }] }
  const editor: NonNullable<Time['coding']> = { days: 5, minutes: 615, perDayMin: 123, usual: { low: 45, high: 85 }, beforePerDayMin: 96, projects: [{ name: 'baseline', minutes: 500 }], focusMin: 240 }
  const days: Time['days'] = [
    { date: '2026-12-14', screenMin: 210, unlocks: 70, codingMin: 150, focusMin: 60 },
    { date: '2026-12-15', screenMin: 195, unlocks: 58, codingMin: null, focusMin: null },
    { date: '2026-12-17', screenMin: null, unlocks: null, codingMin: 96, focusMin: null }
  ]
  const timeNumbers = (facts: WeekFacts) => weekNumbers(facts, 'time')
  const halves: Time[] = [
    { days, screen: phone, coding: editor },
    { days, screen: phone, coding: null },
    { days, screen: null, coding: editor },
    // Nothing to stand next to: too few days before for a usual range, and no such day the week before.
    { days, screen: { ...phone, usual: null, beforePerDayMin: null }, coding: { ...editor, usual: null, beforePerDayMin: null, focusMin: null } },
    // Under an hour, a whole hour, nothing at all, and a usual range that reads the same at both ends.
    { days, screen: { ...phone, days: 1, perDayMin: 59, unlocksPerDay: 0, usual: { low: 60, high: 60 }, beforePerDayMin: 0 }, coding: { ...editor, days: 1, minutes: 60, perDayMin: 60, usual: { low: 0, high: 30 }, beforePerDayMin: 1440, focusMin: 0 } },
    { days: [], screen: null, coding: null }
  ]
  for (const time of halves) ask('weekTimeNumbers', timeNumbers, { ...quiet, time })
  // A review from before the app knew of the phone and coding, and a week the assistant may read neither in.
  ask('weekTimeNumbers', timeNumbers, quiet)
  ask('weekTimeNumbers', timeNumbers, { ...quiet, time: null })
}

/** Numbers the app works with, held in the Dart code and compared here. */
cases.constants = [{
  args: [],
  result: {
    PASSWORD_MIN_LENGTH: shared.PASSWORD_MIN_LENGTH, LOW_SHARE: shared.LOW_SHARE, FAIR_COVERAGE: shared.FAIR_COVERAGE, MAX_RATE_PERCENT: shared.MAX_RATE_PERCENT, PROTEIN_PER_KG: shared.PROTEIN_PER_KG, MAX_STEPS: shared.MAX_STEPS, MAX_STEP_LENGTH: shared.MAX_STEP_LENGTH,
    DEFAULT_TARGET_RIR: shared.DEFAULT_TARGET_RIR, MAX_EXERCISE_STEPS: shared.MAX_EXERCISE_STEPS, MAX_PICTURE_LENGTH: shared.MAX_PICTURE_LENGTH, PICTURE_EDGE: shared.PICTURE_EDGE, STALL_DAYS: shared.STALL_DAYS, STALL_SESSIONS: shared.STALL_SESSIONS, SESSIONS_AT_HAND: shared.SESSIONS_AT_HAND, TAP_WATER: shared.TAP_WATER, MAX_PLAN_DAYS: shared.MAX_PLAN_DAYS, AISLES: shared.AISLES, DEFAULT_REST_SEC: training.DEFAULT_REST_SEC, DEFAULT_ALLOW: shared.DEFAULT_ALLOW,
    NIGHT_RANGES: shared.NIGHT_RANGES, MAX_NIGHT_MINUTES: shared.MAX_NIGHT_MINUTES, USUAL_WINDOW_DAYS: shared.USUAL_WINDOW_DAYS, USUAL_MIN_NIGHTS: shared.USUAL_MIN_NIGHTS, COUNTED_HERE: shared.COUNTED_HERE,
    SHORTEST_NIGHT_MIN: shared.SHORTEST_NIGHT_MIN, WEEKS_FROM_DAYS: shared.WEEKS_FROM_DAYS, WEEK_MIN_NIGHTS: shared.WEEK_MIN_NIGHTS, WHOOP_EXPORT: shared.WHOOP_EXPORT,
    SCORE_DAYS, STRAIN_MOST: shared.STRAIN_MOST, STRESS_MOST: shared.STRESS_MOST, LEVEL_BANDS: shared.LEVEL_BANDS, STRAIN_BANDS: shared.STRAIN_BANDS, AIM_KINDS: shared.AIM_KINDS, AIM_RULES: shared.AIM_RULES, REGULAR_MIN_NIGHTS: shared.REGULAR_MIN_NIGHTS,
    LOAD_DAYS, WHOLE_DAY_MIN: shared.WHOLE_DAY_MIN, RESTING_MIN_NIGHTS: shared.RESTING_MIN_NIGHTS, RECENT_MIN_DAYS: shared.RECENT_MIN_DAYS, BEFORE_MIN_DAYS: shared.BEFORE_MIN_DAYS, OWN_HIGHEST_RANGE: shared.OWN_HIGHEST_RANGE, EFFORT_ZONES: shared.EFFORT_ZONES,
    MOST_ACTIONS: shared.MOST_ACTIONS, LATER_MINUTES: shared.LATER_MINUTES, NOTICE_KINDS: shared.NOTICE_KINDS, NOTICE_ACTIONS: shared.NOTICE_ACTIONS, REMINDER_ANSWERS: shared.REMINDER_ANSWERS, HABIT_ANSWERS: shared.HABIT_ANSWERS,
    HOURS: shared.HOURS, PIECE_MIN: shared.PIECE_MIN, WORKOUT_PIECE_SEC: shared.WORKOUT_PIECE_SEC, PULSE_RANGE: shared.PULSE_RANGE, CALM_HRV_RANGE: shared.CALM_HRV_RANGE, MOST_STEPS_AN_HOUR: shared.MOST_STEPS_AN_HOUR, PHONE_STEPS: shared.PHONE_STEPS,
    STAGE_SEC: shared.STAGE_SEC, STAGES: shared.STAGES, MAX_STAGES: shared.MAX_STAGES, AWAKENING_MIN: shared.AWAKENING_MIN,
    LATELY_DAYS: shared.LATELY_DAYS, LATELY_MIN_NIGHTS: shared.LATELY_MIN_NIGHTS, BARS_DAYS,
    BAND_FROM: shared.BAND_FROM
  }
}]

// ---- the files --------------------------------------------------------------------------------

// How the scores of a day and the aims are shown. The scores themselves are worked out only by the
// server and have no version in Dart. Nothing here is left to chance, and it is asked last.
for (const [value, most] of [[null, 100], [0, 100], [61, 100], [100, 100], [120, 100], [-3, 100], [7.3, 21], [21, 21], [12, 0]] as const) ask('ringShare', ringShare, value, most)
for (const minutes of [0, 5, 59, 60, 690, 720, 1380, 1410, 1435, 1439, 1440, 1500, -30, 629.6]) ask('dayClockText', dayClockText, minutes)
for (const level of [0, 0.9, 1, 1.9, 2, 3]) ask('stressBand', stressBand, level)
for (const day of [{ lowMin: 200, midMin: 250, highMin: 20 }, { lowMin: 0, midMin: 0, highMin: 0 }, { lowMin: 0, midMin: 60, highMin: 0 }, { lowMin: 195, midMin: 215, highMin: 60 }]) ask('stressParts', stressParts, day)
ask('levelBars', levelBars, [null, 0, 0.5, null, null, 1, 1.6, 2, 3, null])
ask('levelBars', levelBars, [])
ask('levelBars', levelBars, [null, null])
for (const date of ['2026-12-23', '2026-01-15', '2028-03-01', '2027-03-28']) ask('scoresFrom', scoresFrom, date)
const nightScore = (score: number, band: shared.SleepScore['band']): shared.SleepScore => ({ score, band, hours: 90, regular: null, steady: 99, asleepMin: 431, needMin: 480, needFrom: 'default', tracker: 'baseline.strap.5AB' })
const nightRecovery = (score: number, band: shared.Recovery['band']): shared.Recovery => ({ score, band, hrv: 50, resting: 50, sleep: 93, hrvMs: 64.2, restingHr: 52, usualHrv: { low: 58, high: 71 }, usualResting: { low: 50, high: 55 }, nights: 12 })
const scoreDay = (date: string, more: Partial<shared.ScoreDay> = {}): shared.ScoreDay => ({ date, sleep: null, recovery: null, recoveryMissing: [], recoveryNights: 0, strain: null, stress: null, ...more })
// A day before the first, the first with everything, one with a night and no recovery, one with a load alone, one with nothing, the last, and one after it.
const scoreDaysAsked = [
  scoreDay('2026-11-23', { sleep: nightScore(70, 'mid') }),
  scoreDay('2026-11-24', { sleep: nightScore(91, 'high'), recovery: nightRecovery(61, 'mid'), strain: { value: 7.3, band: 'light', whole: true }, stress: { average: 1.2, band: 'mid', lowMin: 195, midMin: 215, highMin: 60, measuredMin: 470 } }),
  scoreDay('2026-12-01', { sleep: nightScore(64, 'low'), recoveryMissing: ['nights'], recoveryNights: 4 }),
  scoreDay('2026-12-10', { strain: { value: 14.2, band: 'high', whole: false } }),
  scoreDay('2026-12-11'),
  scoreDay('2026-12-23', { sleep: nightScore(100, 'high'), recovery: nightRecovery(23, 'low'), strain: { value: 0, band: 'light', whole: true }, stress: { average: 0.4, band: 'low', lowMin: 60, midMin: 0, highMin: 0, measuredMin: 60 } }),
  scoreDay('2026-12-24', { sleep: nightScore(80, 'mid') })
]
for (const kind of SCORE_KINDS) ask('scoreBars', scoreBars, scoreDaysAsked, kind, '2026-11-24', '2026-12-23')
ask('scoreBars', scoreBars, [], 'sleep', '2026-11-24', '2026-12-23')
const aimAsked = (kind: shared.Aim['kind'], value: number | null, target: number | null): Pick<shared.Aim, 'kind' | 'value' | 'target'> => ({ kind, value, target })
for (const aim of [aimAsked('steps', 6214, 8000), aimAsked('steps', 9000, 8000), aimAsked('steps', null, 8000), aimAsked('steps', 0, 8000), aimAsked('sleep_hours', 7.2, 8), aimAsked('bedtime', 690, 660), aimAsked('protein', 110, null), aimAsked('protein', 110, 0), aimAsked('energy', 1900, 2000), aimAsked('workouts', 2, 3), aimAsked('food_days', 0, 5)]) ask('aimShare', aimShare, aim)

// Meal plans, asked after everything else too.
const dishItem = (): MealPlanItem => {
  const portions = orNull(0.4, () => pick([0.25, 0.5, 1, 1.5, 2]))
  return { id: id(), meal: pick(shared.MEAL_SLOTS), foodId: id(), name: 'Owsianka', portions, grams: decimal(20, 900, 1), macros: shared.sumMacros([macros()]) }
}
const mealDays = (): MealPlanDay[] => times(int(1, 4), () => ({ id: id(), items: times(pick([0, 1, 3, 5]), dishItem) }))
ask('averageDay', averageDay, [])
ask('averageDay', averageDay, [{ id: 'empty', items: [] }])
times(20, () => {
  ask('averageDay', averageDay, mealDays())
  const item = dishItem()
  ask('withAmount', withAmount, item, item.portions === null ? { portions: null, grams: pick([0.1, 33.3, 150, decimal(1, 900, 2)]) } : { portions: pick([0.25, 0.33, 0.5, 1, 1.5, 3]), grams: null })
  const food = { id: 'food', name: 'Oatmeal', namePl: orNull(0.3, () => 'Owsianka'), servingG: orNull(0.3, () => decimal(80, 500, 1)), ...macros() } as Food
  // Without the id, which is made anew each time.
  ask('planItemOf', (...args: Parameters<typeof planItemOf>) => ({ ...planItemOf(...args), id: '' }), food, chance(0.5) ? { portions: pick([0.25, 0.5, 1, 1.5, 2]), grams: null } : { portions: null, grams: decimal(1, 900, 2) }, pick(shared.MEAL_SLOTS))
})
ask('planDaysOf', planDaysOf, mealDays())
for (const kcal of [0, 1, 1300, 1890, 1899, 1900, 1950, 2000, 2100, 2101, 2124, 2125, 2175, 2600]) ask('besideTarget', besideTarget, kcal, 2000)
ask('besideTarget', besideTarget, 300, 200)
times(12, () => {
  const inside = times(4, id)
  const line = () => ({ foodId: pick(inside), name: pick(['Cebula, surowa', 'Ryż biały, suchy', 'Marchew']), category: pick(['vegetables', 'grains', null] as const), grams: decimal(5, 700, 1), measure: orNull(0.4, () => ({ count: int(1, 4), unit: pick(['piece', 'tbsp'] as const) })), factor: pick([0.125, 0.25, 0.5, 1, 1.5, 4]) })
  // Without the ids of the rows; and water comes from the tap.
  ask('toBuy', toBuy, [...times(int(0, 7), line), ...(chance(0.4) ? [{ ...line(), name: shared.TAP_WATER, foodId: 'water' }] : [])])
})

const questions = Object.entries(cases).map(([name, list]) => `  ${JSON.stringify(name)}: [\n${list.map(item => `    ${JSON.stringify(item)}`).join(',\n')}\n  ]`)
const PUBLIC = resolve(import.meta.dirname, '../public')
const files: Record<string, string | Buffer> = {
  'assets/i18n/pl.json': readFileSync(resolve(import.meta.dirname, '../i18n/locales/pl.json'), 'utf8'),
  'assets/content/content.json': `${JSON.stringify(content, null, 2)}\n`,
  'test/fixtures/domain.json': `{\n${questions.join(',\n')}\n}\n`,
  ...Object.fromEntries(['exercises', 'muscles'].flatMap(folder => readdirSync(resolve(PUBLIC, folder)).map(name => [`assets/${folder}/${name}`, readFileSync(resolve(PUBLIC, folder, name))])))
}

const stale: string[] = []
for (const [name, text] of Object.entries(files)) {
  const path = resolve(MOBILE, name)
  if (process.argv.includes('--check')) {
    if (!existsSync(path) || !readFileSync(path).equals(Buffer.from(text))) stale.push(name)
  } else {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text)
    if (typeof text === 'string') console.log(`apps/mobile/${name}: ${Math.round(text.length / 1024)} kB`)
  }
}
if (stale.length > 0) {
  console.error(`Out of date in apps/mobile: ${stale.join(', ')}. Run: pnpm mobile:sync`)
  process.exit(1)
}
