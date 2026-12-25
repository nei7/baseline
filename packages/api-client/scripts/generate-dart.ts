/**
 * Writes the types and calls of the API for the mobile app: apps/mobile/lib/api/schema.g.dart,
 * from the same openapi.json the TypeScript types come from.
 *
 *   node scripts/generate-dart.ts           write the file
 *   node scripts/generate-dart.ts --check   fail when the committed file is out of date
 *
 * It reads only the part of OpenAPI that our contract uses, and stops with a message at anything
 * else, so that a new kind of schema is a decision here and never a wrong type on a phone.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const SOURCE = resolve(import.meta.dirname, '../../../apps/api/openapi/openapi.json')
const TARGET = resolve(import.meta.dirname, '../../../apps/mobile/lib/api/schema.g.dart')

interface Schema {
  $ref?: string
  type?: string | string[]
  enum?: (string | null)[]
  properties?: Record<string, Schema>
  required?: string[]
  items?: Schema
  anyOf?: Schema[]
  oneOf?: Schema[]
  additionalProperties?: Schema | boolean
}

interface Operation {
  operationId: string
  summary?: string
  parameters?: { name: string; in: string; required?: boolean; schema: Schema }[]
  requestBody?: { content: Record<string, { schema: Schema }> }
  responses: Record<string, { content?: Record<string, { schema: Schema }> }>
}

interface Contract {
  paths: Record<string, Record<string, Operation>>
  components: { schemas: Record<string, Schema> }
}

const contract = JSON.parse(readFileSync(SOURCE, 'utf8')) as Contract
const schemas = contract.components.schemas

// ---- names the contract does not give ---------------------------------------------------------

/** The contract writes enums in place. Here each set of values gets the one name it has in Dart. */
const ENUM_NAMES: Record<string, string> = {
  'ok|degraded': 'HealthStatus',
  'ok|down': 'DatabaseStatus',
  'validation_error|unauthorized|forbidden|not_found|conflict|rate_limited|budget_exceeded|unavailable|internal_error': 'ErrorCode',
  'pl|en': 'AppLocale',
  'female|male': 'Sex',
  'open|used|expired': 'InviteState',
  'active_days|comeback|workouts|food_days|checkins|journal_days|habit_days|tasks': 'AchievementKey',
  'strength|nutrition|mind|organisation': 'Area',
  'workouts|food_days|checkins|journal_days|habits|tasks': 'ChallengeKey',
  'weight|lift': 'GoalKind',
  'normal|hard': 'DayMode',
  'boolean|quantity|duration|limit': 'HabitKind',
  'free|morning|evening|three_good_things|thought_record|weekly_review|woop': 'JournalKind',
  'done|minimal|partial|missed|skipped': 'HabitLogStatus',
  'days|weeks': 'StreakUnit',
  'done|minimal|skipped': 'HabitLogAction',
  'strength|powerlifting|olympic|strongman|plyometrics|stretching|cardio': 'ExerciseCategory',
  'barbell|dumbbell|machine|cable|bodyweight|kettlebell|ez_bar|bands|medicine_ball|exercise_ball|foam_roll|other': 'Equipment',
  'compound|isolation': 'Mechanic',
  'weight_reps|bodyweight_reps|duration': 'Tracking',
  'chest|shoulders|triceps|lats|middle_back|traps|biceps|forearms|lower_back|abdominals|glutes|quadriceps|hamstrings|adductors|abductors|calves|neck': 'Muscle',
  'upper_chest|mid_chest|lower_chest|front_delts|side_delts|rear_delts|upper_traps|lower_traps|upper_abs|lower_abs|obliques': 'MusclePart',
  'warmup|working|drop|amrap': 'SetType',
  'double|linear|none': 'ProgressionType',
  'weight|e1rm|volume|reps': 'RecordKind',
  'weight|waist|hips|chest|thigh|arm': 'MeasurementMetric',
  'usda_foundation|usda_sr|custom|recipe': 'FoodSource',
  'vegetables|fruits|dairy_eggs|poultry|beef|pork|lamb_game|sausages|fish|legumes|nuts_seeds|grains|baked|fats_oils|sweets|snacks|beverages|soups_sauces|spices|meals': 'FoodCategory',
  'breakfast|lunch|dinner|snack': 'MealSlot',
  'own|found|unknown|unavailable|disabled': 'BarcodeOutcome',
  'food|quick': 'DiaryEntryKind',
  'sedentary|light|moderate|high|very_high': 'ActivityLevel',
  'lose|maintain|gain': 'WeightAim',
  'vit_a|vit_c|vit_d|vit_e|vit_k|b1|b2|b5|b6|folate|b12|ca|fe|mg|p|k|zn|cu|mn|se': 'ReferenceKey',
  'piece|clove|slice|bread_slice|tbsp|tsp|cup|handful|pinch|bunch|can|pack': 'MeasureUnit',
  'task|event': 'PlannerKind',
  'low|normal|high': 'Priority',
  'low|medium|high': 'EnergyLevel',
  'day|week|month': 'RepeatUnit',
  'sleep|steps|heart': 'Signal',
  'own|age': 'HighestPulseFrom',
  'resting|highest': 'LoadMissing',
  'user|assistant': 'MessageRole',
  'refusal|length': 'StoppedReason',
  'pending|accepted|rejected': 'ActionStatus',
  'day|week': 'SummaryKind',
  'done|minimal|partial|missed|skipped|off|open': 'WeekDayMark',
  'habits|plan|training|nutrition|sleep|movement|mood': 'WeekArea',
  'plan|workout|checkin|habit': 'ReminderAnswerKind',
  'done|minimal|skip|later|quiet': 'ReminderAnswer',
  'supermarket|convenience': 'ShopKind',
  'g|ml|piece': 'OfferUnit',
  'Biedronka|Dino|Netto|Stokrotka|Aldi|POLOmarket|Lidl': 'LeafletChain',
  'budget|model': 'LeafletProblem',
  'chain|model|person': 'OfferProductSource',
  'label|maker|elsewhere|barcode|same|table|alike': 'ValuesFrom',
  'label|maker|elsewhere|barcode|same': 'IngredientsFrom',
  'shop|barcode|same': 'PictureFrom',
  'fibre|protein|vitamins|minerals|unsaturated|omega3|fermented|simple|fruit|vegetables|legumes|wholeGrain|nuts|seafood|yoghurt|plantOil|saturated|fewFibre|salt|sugar|refined|meat|nitrites|additives|processed|fried': 'ScoreReason',
  'counted|estimated|alike': 'ScoreBasis',
  'ingredients|table|alike': 'NutrientsFrom',
  'fiberG|sugarsG|satFatG|saltG': 'OptionalMacro',
  'offer|paid|site|glovo|wolt|pyszne|bolt|leaflet|open_prices': 'PastPriceSource',
  'paid|site|glovo|wolt|pyszne|bolt|leaflet|open_prices': 'PriceSource',
  'site|glovo|wolt|pyszne|bolt|brand': 'ListedBy',
  'site|glovo|wolt|pyszne|bolt': 'PricedBy',
  'produce|bakery|dairy|meat|fish|dry|canned|seasoning|sweets|drinks|frozen|other': 'ShopAisle',
  'add|edit': 'ChangeKind',
  'low|mid|high': 'LevelBand',
  'light|moderate|high|veryHigh': 'StrainBand',
  'aim|default': 'SleepNeedFrom',
  'hrv|resting|nights': 'RecoveryMissing',
  'sleep_hours|bedtime|steps|workouts|protein|energy|food_days': 'AimKind'
}

/** Objects written in place, by where they are first met. Equal ones elsewhere share the class. */
const OBJECT_NAMES: Record<string, string> = {
  'Problem.issues[]': 'ProblemIssue',
  'Me.user': 'MeUser',
  'AccountExport.account': 'ExportedAccount',
  'Progress.areas': 'AreaLevels',
  'ProgressOverview.days[]': 'DayXp',
  'Achievement.tiers[]': 'AchievementTier',
  'PushSubscription.keys': 'PushKeys',
  'TrainingWeek.muscles[]': 'MuscleSets',
  'TrainingWeek.muscles[].parts[]': 'PartSets',
  'NutrientReport.nutrients[]': 'NutrientLine',
  'NutrientReport.nutrients[].from[]': 'NutrientFrom',
  'NutrientReport.nutrients[].richIn[]': 'NutrientRichIn',
  'NutrientsInside.nutrients[]': 'NutrientAmount',
  'RecipeInput.ingredients[]': 'RecipeIngredientInput',
  'DishToScore.ingredients[]': 'DishToScoreLine',
  'PlannerLayers.workouts[]': 'PlannedWorkout',
  'PeriodFacts.habits': 'HabitFacts',
  'PeriodFacts.tasks': 'TaskFacts',
  'PeriodFacts.training': 'TrainingFacts',
  'PeriodFacts.weight': 'WeightFacts',
  'PeriodFacts.nutrition': 'NutritionFacts',
  'PeriodFacts.mood': 'MoodFacts',
  'PeriodFacts.journal': 'JournalFacts',
  'PeriodFacts.sleep': 'SleepFacts',
  'PeriodFacts.sleep.usual': 'UsualHours',
  'PeriodFacts.steps': 'StepFacts',
  'WeekFacts.habits': 'WeekHabits',
  'WeekFacts.tasks': 'TaskFacts',
  'WeekFacts.training': 'WeekTraining',
  'WeekFacts.training.muscles[]': 'MuscleSets',
  'WeekFacts.training.muscles[].parts[]': 'PartSets',
  'WeekFacts.training.sessions[]': 'WeekSession',
  'WeekFacts.weight': 'WeightFacts',
  'WeekFacts.nutrition': 'WeekNutrition',
  'WeekFacts.nutrition.days[]': 'WeekFoodDay',
  'WeekFacts.sleep': 'WeekSleep',
  'WeekFacts.sleep.nights[]': 'WeekNight',
  'WeekFacts.sleep.usual': 'UsualHours',
  'WeekFacts.steps': 'WeekSteps',
  'WeekFacts.steps.days[]': 'WeekStepDay',
  'WeekFacts.mood': 'WeekMood',
  'WeekFacts.mood.days[]': 'WeekMoodDay',
  'WeekFacts.journal': 'JournalFacts',
  'WeekReview.sections[]': 'WeekSection',
  'NightsInput.complete': 'DaySpan',
  'ShopChainList.items[]': 'ShopChain',
  'ShopProductsLike.words': 'WordCounts'
}

/** Unions written in place. */
const UNION_NAMES: Record<string, string> = { 'Habit.auto': 'HabitAuto', 'HabitInput.auto': 'HabitAuto' }

/**
 * Parts that several schemas have in common and the rules of the app work on. A class that has
 * all of the properties, with the same types, implements the interface.
 */
const INTERFACES: Record<string, string[]> = {
  SetValues: ['type', 'weightKg', 'reps', 'rir', 'durationSec'],
  MacroValues: ['kcal', 'proteinG', 'fatG', 'carbsG', 'fiberG', 'sugarsG', 'satFatG', 'saltG']
}

// ---- reading ----------------------------------------------------------------------------------

interface DartType {
  name: string
  nullable: boolean
  /** An expression that reads the value from `source`, a non-null dynamic. */
  read: (source: string) => string
  /** An expression that makes JSON out of `value`, which is not null. */
  write: (value: string) => string
}

interface Field {
  json: string
  name: string
  type: DartType
  required: boolean
}

const fail = (path: string, what: string): never => {
  throw new Error(`${path}: ${what}`)
}

const pascal = (text: string): string =>
  text
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join('')
const RESERVED = new Set(['default', 'class', 'enum', 'switch', 'case', 'new', 'in', 'is', 'null', 'true', 'false', 'do', 'for', 'if', 'else', 'return', 'with', 'this', 'super', 'var', 'final', 'const', 'void', 'double', 'int', 'bool', 'num', 'values', 'index', 'name', 'wire'])
const camel = (text: string): string => {
  const name = pascal(text)
  return name[0]!.toLowerCase() + name.slice(1)
}
const enumValue = (text: string): string => (RESERVED.has(camel(text)) ? `${camel(text)}_` : camel(text))

const enums = new Map<string, { name: string; values: string[] }>()
const classes = new Map<string, { fields: Field[]; parent?: { name: string; discriminator: string; value: string } }>()
const unions = new Map<string, { discriminator: string; cases: { value: string; name: string }[] }>()
const inPlace = new Map<string, string>()

const plain = (name: string): DartType => ({ name, nullable: false, read: (source) => `${source} as ${name}`, write: (value) => value })
const classType = (name: string): DartType => ({ name, nullable: false, read: (source) => `${name}.fromJson(${source} as Json)`, write: (value) => `${value}.toJson()` })

const typesOf = (schema: Schema): string[] => (Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [])
const isLiteral = (schema: Schema | undefined): boolean => schema?.enum?.length === 1 && schema.enum[0] !== null

function typeOf(schema: Schema, path: string): DartType {
  if (schema.$ref) {
    return classType(schema.$ref.replace('#/components/schemas/', ''))
  }
  const options = schema.anyOf ?? schema.oneOf
  if (options) {
    const real = options.filter((option) => option.type !== 'null')
    const nullable = real.length < options.length
    if (real.length === 1) return { ...typeOf(real[0]!, path), nullable }
    const name = UNION_NAMES[path] ?? fail(path, 'a union written in place needs a name in UNION_NAMES')
    declareUnion(name, real, path)
    return { ...classType(name), nullable }
  }
  const types = typesOf(schema)
  const nullable = types.includes('null')
  const kinds = types.filter((type) => type !== 'null')
  if (kinds.length === 0) return { name: 'Object', nullable: true, read: (source) => source, write: (value) => value }
  if (kinds.length > 1) fail(path, `more than one type: ${kinds.join(', ')}`)
  const [kind] = kinds
  if (schema.enum) return { ...enumType(schema.enum, path), nullable }
  if (kind === 'string') return { ...plain('String'), nullable }
  if (kind === 'boolean') return { ...plain('bool'), nullable }
  if (kind === 'integer') return { name: 'int', nullable, read: (source) => `(${source} as num).toInt()`, write: (value) => value }
  if (kind === 'number') return { name: 'double', nullable, read: (source) => `(${source} as num).toDouble()`, write: (value) => `_number(${value})` }
  if (kind === 'array') {
    const item = typeOf(schema.items ?? fail(path, 'an array without items'), `${path}[]`)
    const suffix = item.nullable ? '?' : ''
    return {
      name: `List<${item.name}${suffix}>`,
      nullable,
      read: (source) => `[for (final item in ${source} as List) ${item.nullable && item.name !== 'Object' ? `item == null ? null : ${item.read('item')}` : item.read('item')}]`,
      // An item that may be null is written as null, like it is read: a number that is not there has nothing to round.
      write: (value) => (item.write('item') === 'item' ? value : `[for (final item in ${value}) ${item.nullable ? `item == null ? null : ${item.write('item')}` : item.write('item')}]`)
    }
  }
  if (kind === 'object') {
    if (schema.properties) {
      const key = JSON.stringify(schema)
      const known = inPlace.get(key)
      if (known) return { ...classType(known), nullable }
      const name = OBJECT_NAMES[path] ?? fail(path, 'an object written in place needs a name in OBJECT_NAMES')
      inPlace.set(key, name)
      declareClass(name, schema, path)
      return { ...classType(name), nullable }
    }
    const extra = schema.additionalProperties
    const value = typeof extra === 'object' ? typeOf(extra, `${path}{}`) : typeOf({}, path)
    const suffix = value.nullable ? '?' : ''
    return {
      name: `Map<String, ${value.name}${suffix}>`,
      nullable,
      read: (source) => `{for (final entry in (${source} as Json).entries) entry.key: ${value.read('entry.value')}}`,
      write: (map) => (value.write('entry.value') === 'entry.value' ? map : `{for (final entry in ${map}.entries) entry.key: ${value.write('entry.value')}}`)
    }
  }
  return fail(path, `type ${kind}`)
}

function enumType(values: (string | null)[], path: string): DartType {
  const real = values.filter((value) => value !== null)
  const key = real.join('|')
  const name = ENUM_NAMES[key] ?? fail(path, `the values ${key} need a name in ENUM_NAMES`)
  enums.set(key, { name, values: real })
  return { name, nullable: false, read: (source) => `${name}.of(${source})`, write: (value) => `${value}.wire` }
}

function fieldsOf(schema: Schema, path: string, skip?: string): Field[] {
  return Object.entries(schema.properties ?? {})
    .filter(([json]) => json !== skip)
    .map(([json, property]) => ({ json, name: RESERVED.has(json) && !['name', 'index', 'values'].includes(json) ? `${json}_` : json, type: typeOf(property, `${path}.${json}`), required: schema.required?.includes(json) ?? false }))
}

function declareClass(name: string, schema: Schema, path: string) {
  classes.set(name, { fields: [] })
  classes.set(name, { fields: fieldsOf(schema, path) })
}

function declareUnion(name: string, options: Schema[], path: string) {
  if (unions.has(name)) return
  const discriminator = Object.keys(options[0]!.properties ?? {}).find((key) => options.every((option) => isLiteral(option.properties?.[key]))) ?? fail(path, 'a union without a property that tells its members apart')
  const cases = options.map((option) => {
    const value = option.properties![discriminator]!.enum![0]!
    return { value, name: `${name}${pascal(value)}`, option }
  })
  unions.set(name, { discriminator, cases })
  cases.forEach(({ value, name: className, option }, index) => {
    classes.set(className, { fields: fieldsOf(option, `${path}#${index}`, discriminator), parent: { name, discriminator, value } })
  })
}

for (const [name, schema] of Object.entries(schemas)) {
  const options = schema.oneOf ?? schema.anyOf
  if (options) declareUnion(name, options, name)
  else if (schema.properties) declareClass(name, schema, name)
  else fail(name, 'neither an object nor a union')
}

// ---- writing ----------------------------------------------------------------------------------

const typed = (field: Field): string => `${field.type.name}${field.type.nullable || !field.required ? '?' : ''}`
const maybeNull = (field: Field): boolean => field.type.nullable || !field.required

function enumCode({ name, values }: { name: string; values: string[] }): string {
  return [
    `enum ${name} implements Wire {`,
    `${values.map((value) => `  ${enumValue(value)}('${value}')`).join(',\n')};`,
    '',
    `  const ${name}(this.wire);`,
    '  @override',
    '  final String wire;',
    `  static ${name} of(Object? value) => _enumOf(values, value, '${name}');`,
    '}'
  ].join('\n')
}

const interfaceFields = new Map<string, Field[]>()

function interfacesOf(fields: Field[]): string[] {
  return Object.entries(INTERFACES)
    .filter(([name, properties]) => {
      const found = properties.map((property) => fields.find((field) => field.json === property))
      if (found.some((field) => field === undefined)) return false
      const known = interfaceFields.get(name)
      if (!known) interfaceFields.set(name, found as Field[])
      return !known || known.every((field, index) => typed(field) === typed(found[index]!))
    })
    .map(([name]) => name)
}

function classCode(name: string, { fields, parent }: { fields: Field[]; parent?: { name: string; discriminator: string; value: string } }): string {
  const implemented = interfacesOf(fields)
  const shared = new Set(implemented.flatMap((item) => INTERFACES[item]!))
  const lines: string[] = []
  lines.push(`final class ${name}${parent ? ` extends ${parent.name}` : ''}${implemented.length > 0 ? ` implements ${implemented.join(', ')}` : ''} {`)
  lines.push(fields.length === 0 ? `  const ${name}();` : `  const ${name}({${fields.map((field) => `${maybeNull(field) && !field.required ? '' : 'required '}this.${field.name}`).join(', ')}});`)
  const reads = fields.map((field) => {
    const source = `json['${field.json}']`
    const read = field.type.read(source)
    return `${field.name}: ${maybeNull(field) && field.type.name !== 'Object' ? `${source} == null ? null : ${read}` : read}`
  })
  lines.push(`  factory ${name}.fromJson(Json json) => ${fields.length === 0 ? `const ${name}()` : `${name}(${reads.join(', ')})`};`)
  for (const field of fields) {
    if (shared.has(field.json)) lines.push('  @override')
    lines.push(`  final ${typed(field)} ${field.name};`)
  }
  const writes = fields.map((field) => {
    const local = field.name
    const value = maybeNull(field) && field.type.name !== 'Object' && field.type.write(local) !== local ? `${local} == null ? null : ${field.type.write(`${local}!`)}` : field.type.write(local)
    return `${field.required ? '' : `if (${local} != null) `}'${field.json}': ${value}`
  })
  if (parent) writes.unshift(`'${parent.discriminator}': '${parent.value}'`)
  lines.push('  @override')
  lines.push(`  Json toJson() => {${writes.join(', ')}};`)
  if (fields.length > 0) {
    const parameters = fields.map((field) => (maybeNull(field) ? `Object? ${field.name} = _keep` : `${field.type.name}? ${field.name}`))
    const values = fields.map((field) => {
      if (!maybeNull(field)) return `${field.name}: ${field.name} ?? this.${field.name}`
      const given = field.type.name === 'double' ? `(${field.name} as num?)?.toDouble()` : `${field.name} as ${field.type.name}?`
      return `${field.name}: identical(${field.name}, _keep) ? this.${field.name} : ${field.type.name === 'Object' ? field.name : given}`
    })
    lines.push(`  ${name} copyWith({${parameters.join(', ')}}) => ${name}(${values.join(', ')});`)
  }
  lines.push('}')
  // Every class can be sent; only those of a union have something to override.
  return (parent ? lines : lines.map((line, index) => (line === '  @override' && lines[index + 1]?.includes('toJson()') ? null : line)).filter((line) => line !== null)).join('\n')
}

function unionCode(name: string, { discriminator, cases }: { discriminator: string; cases: { value: string; name: string }[] }): string {
  return [
    `sealed class ${name} {`,
    `  const ${name}();`,
    `  factory ${name}.fromJson(Json json) => switch (json['${discriminator}']) {`,
    ...cases.map((item) => `    '${item.value}' => ${item.name}.fromJson(json),`),
    `    final other => throw ContractMismatch('${name}', other),`,
    '  };',
    '  Json toJson();',
    '}'
  ].join('\n')
}

// ---- the calls --------------------------------------------------------------------------------

interface Parameter {
  name: string
  type: DartType
  required: boolean
}

const paths: string[] = []
const calls: string[] = []

for (const [path, methods] of Object.entries(contract.paths)) {
  for (const [method, operation] of Object.entries(methods)) {
    const id = operation.operationId
    const read = (where: string): Parameter[] =>
      (operation.parameters ?? [])
        .filter((parameter) => parameter.in === where)
        .map((parameter) => {
          const literal = parameter.schema.enum !== undefined && !ENUM_NAMES[parameter.schema.enum.join('|')]
          return { name: parameter.name, type: literal ? plain('String') : typeOf(parameter.schema, `${id}.${parameter.name}`), required: parameter.required ?? where === 'path' }
        })
    const inPath = read('path')
    const inQuery = read('query')
    const declare = (items: Parameter[]) => items.map((item) => (item.required ? `required ${item.type.name} ${item.name}` : `${item.type.name}? ${item.name}`))
    const text = (item: Parameter) => (item.type.name === 'String' ? item.name : item.type.name === 'int' ? `'$${item.name}'` : `${item.name}.wire`)

    const all = declare([...inPath, ...inQuery])
    const filled = path.replace(/\{(\w+)\}/g, (_, name: string) => {
      const item = inPath.find((parameter) => parameter.name === name) ?? fail(id, `the path names ${name}, the parameters do not`)
      return item.type.name === 'String' ? `\${_segment(${name})}` : `\${${text(item)}}`
    })
    const query = inQuery.map((item) => `${item.required ? '' : `if (${item.name} != null) `}'${item.name}': ${text(item)}`)
    const address = query.length > 0 ? `_withQuery('${filled}', {${query.join(', ')}})` : `'${filled}'`
    paths.push(`  static String ${id}(${all.length > 0 ? `{${all.join(', ')}}` : ''}) => ${address};`)

    const bodySchema = Object.values(operation.requestBody?.content ?? {})[0]?.schema
    const body = bodySchema ? typeOf(bodySchema, `${id}.body`) : null
    const [mime, answer] = Object.entries(operation.responses['200']?.content ?? {})[0] ?? fail(id, 'no answer described')
    // An answer that comes as a stream is read piece by piece, not by a call that waits for the end.
    if (mime !== 'application/json') continue
    const result = typeOf(answer.schema, `${id}.response`)
    const parameters = [...all, ...(body ? [`required ${body.name} body`] : [])]
    const given = [...inPath, ...inQuery].map((item) => `${item.name}: ${item.name}`).join(', ')
    if (operation.summary) calls.push(`  /// ${operation.summary}.`)
    calls.push(`  Future<${result.name}> ${id}(${parameters.length > 0 ? `{${parameters.join(', ')}}` : ''}) async => ${result.read(`await send('${method.toUpperCase()}', ApiPath.${id}(${given})${body ? ', body.toJson()' : ''})`)};`)
  }
}

// ---- the file ---------------------------------------------------------------------------------

const classCodes = [...classes].map(([name, definition]) => classCode(name, definition))
const interfaceCodes = [...interfaceFields].map(([name, fields]) => [`abstract interface class ${name} {`, ...fields.map((field) => `  ${typed(field)} get ${field.name};`), '}'].join('\n'))

const output = `// GENERATED from apps/api/openapi/openapi.json by packages/api-client/scripts/generate-dart.ts.
// Do not edit. After a change of the contract run \`pnpm contract\`.
// dart format off
// ignore_for_file: type=lint, unused_element, unnecessary_cast

typedef Json = Map<String, dynamic>;

/// A value that is sent under a name of its own.
abstract interface class Wire {
  String get wire;
}

/// The server sent something this version of the app does not know: the app is older than the server.
class ContractMismatch implements Exception {
  const ContractMismatch(this.type, this.value);
  final String type;
  final Object? value;
  @override
  String toString() => 'ContractMismatch: $type has no $value';
}

T _enumOf<T extends Wire>(List<T> values, Object? value, String type) {
  for (final item in values) {
    if (item.wire == value) return item;
  }
  throw ContractMismatch(type, value);
}

/// Marks a field that copyWith leaves as it is, so that null can mean null.
const Object _keep = Object();

/// A whole number is sent without a fraction, the way the web app sends it.
num _number(double value) => value == value.truncateToDouble() && value.abs() < 9007199254740992 ? value.toInt() : value;

String _segment(String value) => Uri.encodeComponent(value);
String _withQuery(String path, Map<String, String> query) => query.isEmpty ? path : '$path?\${Uri(queryParameters: query).query}';

// ---- values ------------------------------------------------------------------------------------

${[...enums.values()].map(enumCode).join('\n\n')}

// ---- what several types have in common ---------------------------------------------------------

${interfaceCodes.join('\n\n')}

// ---- unions ------------------------------------------------------------------------------------

${[...unions].map(([name, definition]) => unionCode(name, definition)).join('\n\n')}

// ---- objects -----------------------------------------------------------------------------------

${classCodes.join('\n\n')}

// ---- the address of every call -----------------------------------------------------------------

abstract final class ApiPath {
${paths.join('\n')}
}

// ---- every call --------------------------------------------------------------------------------

/// What makes the requests is elsewhere; this only knows what to ask and what comes back.
abstract class ApiCalls {
  const ApiCalls();

  /// Sends a request and returns the decoded body of the answer, or throws an ApiProblem.
  Future<dynamic> send(String method, String path, [Json? body]);

${calls.join('\n')}
}
`

if (process.argv.includes('--check')) {
  let committed = ''
  try {
    committed = readFileSync(TARGET, 'utf8')
  } catch {
    // Missing counts as out of date.
  }
  if (committed !== output) {
    console.error('apps/mobile/lib/api/schema.g.dart does not match the contract. Run: pnpm contract')
    process.exit(1)
  }
} else {
  writeFileSync(TARGET, output)
  console.log(`apps/mobile/lib/api/schema.g.dart: ${classes.size} classes, ${enums.size} enums, ${paths.length} calls`)
}
