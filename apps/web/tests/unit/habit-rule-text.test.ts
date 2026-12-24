import { HABIT_RULE_PRESETS, HABIT_SOURCES, type HabitCondition, type HabitKind, type HabitLog, type HabitLogStatus, type HabitRule, type HabitSourceName, type HabitTry, NEAR } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import pl from '../../i18n/locales/pl.json'
import { type Words, countedWords, readsRule, ruleAmountText, ruleNeeds, ruleNotes, ruleThreshold, ruleUnitOf, ruleUsualText, ruleWords, stillCounting, todayWords, wordsText } from '~/utils/habit-rule-text'
import { polishPlural } from '~/utils/plural'

type Messages = { [key: string]: string | Messages }

function message(key: string): string | undefined {
  let at: string | Messages | undefined = pl as Messages
  for (const part of key.split('.')) at = typeof at === 'object' ? at[part] : undefined
  return typeof at === 'string' ? at : undefined
}

/** The texts of pl.json the way the app says them: the form for the number, then what goes into it. */
function t(key: string, named: Record<string, unknown> = {}, count?: number): string {
  const text = message(key)
  if (text === undefined) throw new Error(`no text for ${key}`)
  const forms = text.split(' | ')
  const form = count === undefined ? forms[0]! : forms[polishPlural(count, forms.length)]!
  return form.replace(/\{(\w+)\}/g, (_, name: string) => String(named[name]))
}

const say = (words: Words[]): string[] => words.map(line => wordsText(line, t))
const daily = (...all: HabitCondition[]): HabitRule => ({ weekly: false, all })
const weekly = (...all: HabitCondition[]): HabitRule => ({ weekly: true, all })
const yesNo = (rule: HabitRule | null) => ({ kind: 'boolean' as HabitKind, target: null, rule })
const amount = (kind: HabitKind, target: number, rule: HabitRule) => ({ kind, target, rule })
const parts = (...values: [number | null, boolean][]) => ({ parts: values.map(([value, final]) => ({ value, final })) })

describe('a rule in words', () => {
  it('says what is counted, how much of it and when', () => {
    expect(say(ruleWords(yesNo(daily({ of: 'screen_minutes', most: 120 }))))).toEqual(['Telefon: najwyżej 2 h dziennie'])
    expect(say(ruleWords(yesNo(daily({ of: 'coding_minutes', from: 6, to: 12, least: 60 }))))).toEqual(['Kodowanie: co najmniej 1 h między 6:00 a 12:00'])
    expect(say(ruleWords(yesNo(weekly({ of: 'workouts', least: 3 }))))).toEqual(['3 treningi w tygodniu'])
    expect(say(ruleWords(yesNo(daily({ of: 'screen_minutes', near: 'bedtime', within: 60, most: 10 }))))).toEqual(['Telefon: najwyżej 10 min w godzinie przed snem'])
  })

  it('has a sentence for every condition, in their order', () => {
    expect(say(ruleWords(yesNo(daily({ of: 'coding_minutes', least: 60 }, { of: 'unlocks', most: 60 }, { of: 'steps', least: 8000 }))))).toEqual([
      'Kodowanie: co najmniej 1 h dziennie',
      'Odblokowania telefonu: najwyżej 60 razy dziennie',
      'Kroki: co najmniej 8000 dziennie'
    ])
  })

  it('says a number of workouts or entries with what it counts, in the right form', () => {
    expect(say(ruleWords(yesNo(daily({ of: 'workouts', least: 1 }))))).toEqual(['1 trening dziennie'])
    expect(say(ruleWords(yesNo(daily({ of: 'workouts', from: 6, to: 9, least: 1 }))))).toEqual(['1 trening między 6:00 a 9:00'])
    expect(say(ruleWords(yesNo(weekly({ of: 'workouts', least: 5 }))))).toEqual(['5 treningów w tygodniu'])
    expect(say(ruleWords(yesNo(daily({ of: 'journal', least: 2 }))))).toEqual(['Dziennik: co najmniej 2 wpisy dziennie'])
  })

  it('says a night without a day, and everything else of one day as daily', () => {
    expect(say(ruleWords(yesNo(daily({ of: 'sleep_hours', least: 7.5 }))))).toEqual(['Sen: co najmniej 7 h 30 min'])
    expect(say(ruleWords(yesNo(daily({ of: 'protein', least: 100 }))))).toEqual(['Białko: co najmniej 100 g dziennie'])
  })

  it('says next to sleep in minutes when it is not an hour', () => {
    expect(say(ruleWords(yesNo(daily({ of: 'screen_minutes', near: 'waking', within: 30, most: 5 }))))).toEqual(['Telefon: najwyżej 5 min w pierwszych 30 min po przebudzeniu'])
    expect(say(ruleWords(yesNo(daily({ of: 'screen_minutes', near: 'bedtime', within: 90, most: 0 }))))).toEqual(['Telefon: najwyżej 0 min w ostatnich 1 h 30 min przed snem'])
    expect(say(ruleWords(yesNo(daily({ of: 'screen_minutes', near: 'waking', within: 60, most: 5 }))))).toEqual(['Telefon: najwyżej 5 min w godzinie po przebudzeniu'])
  })

  it('says a week, also one with hours', () => {
    expect(say(ruleWords(yesNo(weekly({ of: 'screen_minutes', most: 600 }))))).toEqual(['Telefon: najwyżej 10 h w tygodniu'])
    expect(say(ruleWords(yesNo(weekly({ of: 'coding_minutes', from: 6, to: 12, least: 300 }))))).toEqual(['Kodowanie: co najmniej 5 h w tygodniu, między 6:00 a 12:00'])
  })

  it('says what is so or is not on a day without a number, and over a week as days', () => {
    expect(say(ruleWords(yesNo(daily({ of: 'food_logged', least: 1 }))))).toEqual(['Posiłki zapisane w dzienniku'])
    expect(say(ruleWords(yesNo(daily({ of: 'energy_on_target', least: 1 }))))).toEqual(['Energia w granicach celu'])
    expect(say(ruleWords(yesNo(weekly({ of: 'food_logged', least: 5 }))))).toEqual(['Posiłki zapisane w dzienniku: co najmniej 5 dni w tygodniu'])
    expect(say(ruleWords(yesNo(weekly({ of: 'energy_on_target', least: 1 }))))).toEqual(['Energia w granicach celu: co najmniej 1 dzień w tygodniu'])
  })

  it('names the kinds of entries, the projects and the apps it is narrowed to, and counts those past the third', () => {
    expect(say(ruleWords(yesNo(daily({ of: 'journal', only: ['three_good_things'], least: 1 }))))).toEqual(['Dziennik (Trzy dobre rzeczy): co najmniej 1 wpis dziennie'])
    expect(say(ruleWords(yesNo(daily({ of: 'coding_minutes', only: ['baseline', 'notes'], least: 30 }))))).toEqual(['Kodowanie (baseline, notes): co najmniej 30 min dziennie'])
    const apps = { 'com.instagram.android': 'Instagram', 'org.mozilla.firefox': 'Firefox' }
    expect(say(ruleWords(yesNo(daily({ of: 'screen_minutes', only: ['com.instagram.android', 'com.unknown.app'], most: 30 })), apps))).toEqual(['Telefon (Instagram, com.unknown.app): najwyżej 30 min dziennie'])
    expect(say(ruleWords(yesNo(daily({ of: 'coding_minutes', only: ['a', 'b', 'c', 'd', 'e'], most: 60 }))))).toEqual(['Kodowanie (a, b, c i jeszcze 2): najwyżej 1 h dziennie'])
  })

  it('takes the threshold of a habit with an amount from its target', () => {
    expect(say(ruleWords(amount('limit', 120, daily({ of: 'screen_minutes' }))))).toEqual(['Telefon: najwyżej 2 h dziennie'])
    expect(say(ruleWords(amount('quantity', 8000, daily({ of: 'steps' }))))).toEqual(['Kroki: co najmniej 8000 dziennie'])
    expect(say(ruleWords(amount('duration', 90, daily({ of: 'focus_minutes' }))))).toEqual(['Skupienie: co najmniej 1 h 30 min dziennie'])
    expect(say(ruleWords(amount('quantity', 4, weekly({ of: 'food_logged' }))))).toEqual(['Posiłki zapisane w dzienniku: co najmniej 4 dni w tygodniu'])
  })

  it('says of an amount whose target is not typed yet that it is asked up to the target', () => {
    expect(say(ruleWords({ kind: 'limit', target: null, rule: daily({ of: 'screen_minutes' }) }))).toEqual(['Telefon: najwyżej tyle, ile wynosi cel'])
    expect(say(ruleWords({ kind: 'quantity', target: null, rule: weekly({ of: 'steps' }) }))).toEqual(['Kroki: co najmniej tyle, ile wynosi cel'])
    // A yes/no condition says its own number, and without one only what it counts.
    expect(say(ruleWords(yesNo(daily({ of: 'steps' }))))).toEqual(['Kroki'])
  })

  it('says of a condition from a later version only that it is one', () => {
    const rule = daily({ of: 'workouts', least: 1 }, { of: 'heart_points', least: 30 }, { of: 'screen_minutes', near: 'lunch', within: 30, most: 5 })
    expect(say(ruleWords(yesNo(rule)))).toEqual(['1 trening dziennie', 'Warunek z nowszej wersji aplikacji', 'Warunek z nowszej wersji aplikacji'])
    expect(readsRule(rule)).toBe(false)
    expect(readsRule(daily({ of: 'workouts', least: 1 }))).toBe(true)
  })

  it('has nothing to say without a rule', () => {
    expect(ruleWords(yesNo(null))).toEqual([])
  })
})

describe('what a rule counted, in words', () => {
  it('is the number so far next to what is asked', () => {
    expect(say(countedWords(yesNo(daily({ of: 'screen_minutes', most: 120 })), parts([80, false])))).toEqual(['1 h 20 min z najwyżej 2 h'])
    expect(say(countedWords(yesNo(daily({ of: 'coding_minutes', least: 60 })), parts([45, false])))).toEqual(['45 min z 1 h'])
    expect(say(countedWords(yesNo(daily({ of: 'steps', least: 8000 })), parts([5200, false])))).toEqual(['5200 z 8000 kroków'])
    expect(say(countedWords(yesNo(daily({ of: 'sleep_hours', least: 7 })), parts([6.5, true])))).toEqual(['6 h 30 min z 7 h'])
    expect(say(countedWords(yesNo(daily({ of: 'protein', least: 100 })), parts([64, false])))).toEqual(['64 g z 100 g'])
  })

  it('says a week as this week, and for a day gone by as the days from its Monday', () => {
    const habit = yesNo(weekly({ of: 'workouts', least: 3 }))
    expect(say(countedWords(habit, parts([2, false])))).toEqual(['2 z 3 w tym tygodniu'])
    expect(say(countedWords(habit, parts([2, false]), true))).toEqual(['2 z 3 od poniedziałku'])
    expect(say(countedWords(yesNo(weekly({ of: 'food_logged', least: 5 })), parts([3, false])))).toEqual(['3 z 5 dni w tym tygodniu'])
    expect(say(countedWords(yesNo(weekly({ of: 'food_logged', least: 1 })), parts([0, false])))).toEqual(['0 z 1 dnia w tym tygodniu'])
  })

  it('names what each line counts when there are several conditions', () => {
    const habit = yesNo(daily({ of: 'coding_minutes', least: 60 }, { of: 'unlocks', most: 60 }))
    expect(say(countedWords(habit, parts([45, false], [34, false])))).toEqual(['Kodowanie: 45 min z 1 h', 'Odblokowania telefonu: 34 z najwyżej 60'])
  })

  it('never says a zero for what nothing recorded', () => {
    const phone = say(countedWords(yesNo(daily({ of: 'screen_minutes', most: 120 })), parts([null, false])))
    expect(phone).toEqual(['brak odczytu z telefonu'])
    expect(phone.join(' ')).not.toMatch(/\d/)
    expect(say(countedWords(yesNo(daily({ of: 'coding_minutes', least: 60 }, { of: 'steps', least: 8000 })), parts([null, false], [null, false])))).toEqual(['Kodowanie: brak danych z WakaTime', 'Kroki: brak odczytu kroków'])
    expect(say(countedWords(yesNo(daily({ of: 'focus_minutes', least: 60 })), parts([null, false])))).toEqual(['brak danych z WakaTime albo z telefonu'])
    expect(say(countedWords(yesNo(daily({ of: 'screen_minutes', near: 'bedtime', within: 60, most: 10 })), parts([null, false])))).toEqual(['brak nocy albo odczytu z telefonu'])
    expect(say(countedWords(yesNo(daily({ of: 'protein', least: 100 })), parts([null, false])))).toEqual(['nic w dzienniku posiłków'])
    expect(say(countedWords(yesNo(daily({ of: 'sleep_hours', least: 7 })), parts([null, false])))).toEqual(['brak godzin snu'])
  })

  it('says what is so or is not on a day as yes, not yet or no', () => {
    const habit = yesNo(daily({ of: 'food_logged', least: 1 }))
    expect(say(countedWords(habit, parts([1, false])))).toEqual(['tak'])
    expect(say(countedWords(habit, parts([0, false])))).toEqual(['jeszcze nie'])
    expect(say(countedWords(habit, parts([0, true])))).toEqual(['nie'])
  })

  it('says of the energy of a day that is still going that it will be known later, and of a day gone by what was missing', () => {
    const habit = yesNo(daily({ of: 'energy_on_target', least: 1 }))
    expect(say(countedWords(habit, parts([null, false])))).toEqual(['okaże się po zakończeniu dnia'])
    expect(say(countedWords(habit, parts([null, false]), true))).toEqual(['brak celu żywieniowego'])
  })

  it('takes what is asked of a habit with an amount from its target', () => {
    expect(say(countedWords(amount('limit', 120, daily({ of: 'screen_minutes' })), parts([80, false])))).toEqual(['1 h 20 min z najwyżej 2 h'])
    expect(say(countedWords(amount('quantity', 8000, daily({ of: 'steps' })), parts([5200, false])))).toEqual(['5200 z 8000 kroków'])
  })

  it('has no line for a condition of a later version, and none without a count', () => {
    expect(say(countedWords(yesNo(daily({ of: 'workouts', least: 1 }, { of: 'heart_points', least: 30 })), parts([1, true], [null, false])))).toEqual(['Treningi: 1 z 1'])
    expect(countedWords(yesNo(daily({ of: 'workouts', least: 1 })), null)).toEqual([])
    expect(countedWords(yesNo(null), parts([1, true]))).toEqual([])
  })
})

describe('what the row of today says of a rule', () => {
  it('is what the rule counted', () => {
    expect(say(todayWords(yesNo(daily({ of: 'screen_minutes', most: 120 })), parts([80, false])))).toEqual(['1 h 20 min z najwyżej 2 h'])
  })

  it('is what every condition is missing, when the server kept no count of the day', () => {
    expect(say(todayWords(yesNo(daily({ of: 'screen_minutes', most: 120 })), null))).toEqual(['brak odczytu z telefonu'])
    expect(say(todayWords(yesNo(daily({ of: 'coding_minutes', least: 60 }, { of: 'steps', least: 8000 })), null))).toEqual(['Kodowanie: brak danych z WakaTime', 'Kroki: brak odczytu kroków'])
    expect(say(todayWords(amount('quantity', 100, daily({ of: 'protein' })), null))).toEqual(['nic w dzienniku posiłków'])
    expect(say(todayWords(yesNo(daily({ of: 'energy_on_target', least: 1 })), null))).toEqual(['okaże się po zakończeniu dnia'])
  })

  it('is nothing for a habit without a rule', () => {
    expect(todayWords(yesNo(null), null)).toEqual([])
  })
})

describe('whether a rule is still counting today', () => {
  const counted = (final: boolean) => ({ value: 80, final, parts: [{ value: 80, final }] })
  const log = (status: HabitLogStatus): HabitLog => ({ habitId: '0198a8f0-0000-7000-8000-000000000001', date: '2026-12-24', status, value: null, auto: true, updatedAt: '2026-12-24T10:00:00.000Z' })

  it('is so while the number can change and the day has no verdict', () => {
    expect(stillCounting({ counted: counted(false), log: null })).toBe(true)
    expect(stillCounting({ counted: counted(false), log: log('partial') })).toBe(true)
  })

  it('is not said of a rule that has nothing to go by', () => {
    expect(stillCounting({ counted: { value: null, final: false, parts: [{ value: null, final: false }] }, log: null })).toBe(false)
    // One condition with a number is enough.
    expect(stillCounting({ counted: { value: null, final: false, parts: [{ value: null, final: false }, { value: 3, final: false }] }, log: null })).toBe(true)
  })

  it('is over once the number is final, the habit is kept or the limit is passed', () => {
    expect(stillCounting({ counted: counted(true), log: null })).toBe(false)
    expect(stillCounting({ counted: counted(false), log: log('done') })).toBe(false)
    expect(stillCounting({ counted: counted(false), log: log('minimal') })).toBe(false)
    expect(stillCounting({ counted: counted(false), log: log('missed') })).toBe(false)
    expect(stillCounting({ counted: null, log: null })).toBe(false)
  })
})

describe('a number of a rule', () => {
  it('is written in the unit of its source', () => {
    expect([ruleAmountText('minutes', 45), ruleAmountText('minutes', 120), ruleAmountText('minutes', 12.5), ruleAmountText('hours', 7.25), ruleAmountText('grams', 100), ruleAmountText('steps', 8000), ruleAmountText('times', 3)]).toEqual(['45 min', '2 h', '12,5 min', '7 h 15 min', '100 g', '8000', '3'])
  })

  it('is said whole at the ends of what is usual, which fall between the numbers of two days', () => {
    expect([ruleUsualText('minutes', 71.5), ruleUsualText('minutes', 147), ruleUsualText('hours', 6.875), ruleUsualText('grams', 87.4), ruleUsualText('steps', 7812.5), ruleUsualText('times', 34.2)]).toEqual(['1 h 12 min', '2 h 27 min', '6 h 53 min', '87 g', '7813', '34'])
  })

  it('is where the line of a chart goes, when the rule has one condition with a number', () => {
    expect(ruleThreshold(yesNo(daily({ of: 'screen_minutes', most: 120 })))).toEqual({ limit: 'most', amount: 120, unit: 'minutes' })
    expect(ruleThreshold(amount('quantity', 8000, daily({ of: 'steps' })))).toEqual({ limit: 'least', amount: 8000, unit: 'steps' })
    expect(ruleThreshold(yesNo(weekly({ of: 'food_logged', least: 5 })))).toEqual({ limit: 'least', amount: 5, unit: 'yes' })
    expect(ruleThreshold(yesNo(daily({ of: 'food_logged', least: 1 })))).toBeNull()
    expect(ruleThreshold(yesNo(daily({ of: 'coding_minutes', least: 60 }, { of: 'unlocks', most: 60 })))).toBeNull()
    expect(ruleThreshold(yesNo(daily({ of: 'heart_points', least: 30 })))).toBeNull()
    expect(ruleThreshold(yesNo(null))).toBeNull()
  })
})

describe('what is said next to a rule', () => {
  it('is the week, hours over midnight, the evening before a night and "at most", each where it applies', () => {
    expect(ruleNotes(yesNo(daily({ of: 'workouts', least: 1 })))).toEqual([])
    expect(ruleNotes(yesNo(weekly({ of: 'workouts', least: 3 })))).toEqual(['weekly'])
    expect(ruleNotes(yesNo(daily({ of: 'screen_minutes', from: 22, to: 6, most: 15 })))).toEqual(['overMidnight', 'atMost'])
    expect(ruleNotes(yesNo(daily({ of: 'screen_minutes', near: 'bedtime', within: 60, most: 10 })))).toEqual(['bedtime', 'atMost'])
    expect(ruleNotes(yesNo(daily({ of: 'screen_minutes', near: 'waking', within: 60, most: 10 })))).toEqual(['atMost'])
    expect(ruleNotes(amount('limit', 120, daily({ of: 'screen_minutes' })))).toEqual(['atMost'])
    expect(ruleNotes(yesNo(null))).toEqual([])
  })
})

describe('what a rule needs before it can be tried', () => {
  const day = (...values: (number | null)[]): HabitTry['days'][number] => ({ date: '2026-12-01', value: null, parts: values.map(value => ({ value, final: true })), status: null, known: values.every(value => value !== null) })

  it('is said for the conditions that had nothing to go by on any day, each thing once', () => {
    const rule = daily({ of: 'workouts', least: 1 }, { of: 'screen_minutes', most: 120 }, { of: 'unlocks', most: 60 })
    expect(ruleNeeds(rule, [day(0, null, null), day(1, null, null)])).toEqual(['screen'])
    expect(ruleNeeds(rule, [day(0, null, null), day(1, 90, 40)])).toEqual([])
  })

  it('is more exact than the part of the app where that would not say it', () => {
    expect(ruleNeeds(daily({ of: 'focus_minutes', least: 60 }), [day(null)])).toEqual(['focus'])
    expect(ruleNeeds(daily({ of: 'energy_on_target', least: 1 }), [day(null)])).toEqual(['target'])
    expect(ruleNeeds(daily({ of: 'screen_minutes', near: 'bedtime', within: 60, most: 10 }), [day(null)])).toEqual(['near'])
    expect(ruleNeeds(daily({ of: 'coding_minutes', least: 60 }, { of: 'protein', least: 100 }), [])).toEqual(['coding', 'food'])
  })
})

describe('the texts a rule can ask for', () => {
  const keysOf = (words: Words): string[] => [words.key, ...Object.values(words.named ?? {}).flatMap(value => (typeof value === 'string' ? [] : keysOf(value)))]

  it('are all in pl.json, for every source in every shape it can have', () => {
    const asked = new Set<string>()
    const take = (lines: Words[]) => lines.forEach(line => keysOf(line).forEach(key => asked.add(key)))
    for (const name of Object.keys(HABIT_SOURCES) as HabitSourceName[]) {
      const of = HABIT_SOURCES[name]
      const shapes: HabitCondition[] = [{ of: name, least: 2 }, ...(of.most ? [{ of: name, most: 2 }] : []), ...(of.window ? [{ of: name, from: 22, to: 6, least: 2 }] : []), ...(of.only ? [{ of: name, only: ['a', 'b', 'c', 'd'], least: 2 }] : []), ...(of.near ? NEAR.flatMap(near => [{ of: name, near, within: 60, most: 2 }, { of: name, near, within: 30, most: 2 }]) : [])]
      for (const condition of shapes) {
        for (const rule of [daily(condition), ...(of.weekly && condition.near === undefined ? [weekly(condition)] : []), daily(condition, { of: 'workouts', least: 1 })]) {
          const habit = yesNo(rule)
          take(ruleWords(habit))
          for (const past of [false, true]) {
            for (const [value, final] of [[null, false], [0, false], [0, true], [3, true]] as const) take(countedWords(habit, parts(...rule.all.map((): [number | null, boolean] => [value, final])), past))
          }
          for (const need of ruleNeeds(rule, [])) asked.add(`habits.rule.preview.needs.${need}`)
          for (const note of ruleNotes(habit)) asked.add(`habits.rule.notes.${note}`)
        }
      }
      for (const key of ['sources', 'subjects', 'about']) asked.add(`habits.rule.${key}.${name}`)
      asked.add(`habits.rule.parts.${of.part}`)
      asked.add(`habits.rule.units.${ruleUnitOf(name, of)}`)
      if (of.only) asked.add(`habits.rule.only.${of.only}`).add(`habits.rule.onlyAll.${of.only}`)
    }
    take(ruleWords(yesNo(daily({ of: 'heart_points', least: 30 }))))
    take(ruleWords({ kind: 'limit', target: null, rule: daily({ of: 'screen_minutes' }) }))
    expect(asked.size).toBeGreaterThan(80)
    expect([...asked].filter(key => message(key) === undefined).sort()).toEqual([])
  })

  it('say every beginning of a rule without a gap', () => {
    for (const preset of HABIT_RULE_PRESETS) {
      for (const line of say(ruleWords(yesNo(preset.rule)))) expect(line, preset.id).not.toMatch(/[{}]|undefined/)
    }
  })
})
