<script setup lang="ts">
import { ENERGY_WITHIN, FOCUS_MIN, GLANCE_S, HABIT_RULE_PRESETS, HABIT_SOURCES, type Habit, type HabitKind, type HabitRulePreset, type HabitSourceName, JOURNAL_TEMPLATES, MAX_RULE_CONDITIONS, MAX_RULE_ONLY, sourceOf } from '@baseline/shared'

/**
 * How a habit gets kept: ticked by hand, or by a rule over what the rest of the app records. A
 * yes/no habit has up to three conditions, each with its own number. A habit with an amount has
 * one, and its target is the threshold. Only what the chosen source allows is offered, so the one
 * thing to get wrong here is a number, and the form says that at its field.
 */
const draft = defineModel<RuleDraft>({ required: true })

const props = defineProps<{
  kind: HabitKind
  /** The habit as far as its rule needs it, with the rule these fields stand for: said in words under them. */
  ruled: Pick<Habit, 'kind' | 'target' | 'rule'>
  /** The rule is of a later version of the app: it is said in words and cannot be changed here. */
  foreign?: boolean
}>()

const { t } = useI18n()

/** Every change goes through here, so that the draft never holds what its sources do not allow. */
const set = (change: Partial<RuleDraft>) => (draft.value = fittedDraft({ ...draft.value, ...change }, props.kind))
const setCondition = (index: number, change: Partial<ConditionDraft>) => set({ all: draft.value.all.map((condition, at) => (at === index ? { ...condition, ...change } : condition)) })

const modeItems = computed(() => [
  { label: t('habits.rule.byHand'), description: t('habits.rule.byHandHelp'), value: 'hand' },
  { label: t('habits.rule.byRule'), description: t('habits.rule.byRuleHelp'), value: 'rule' }
])

/** A beginning of a rule replaces what is in the fields: it is there to be changed. */
const usePreset = (preset: HabitRulePreset) => (draft.value = draftOf(preset.rule, props.kind))

/** The sources on offer, under the part of the app each is recorded in. */
const sourceItems = computed(() => {
  const offered = sourcesFor(props.kind, draft.value.weekly)
  return [...new Set(offered.map(name => HABIT_SOURCES[name].part))].map(part => [
    { type: 'label' as const, label: t(`habits.rule.parts.${part}`) },
    ...offered.filter(name => HABIT_SOURCES[name].part === part).map(name => ({ label: t(`habits.rule.sources.${name}`), value: name }))
  ])
})

const setSource = (index: number, name: HabitSourceName) => setCondition(index, withSource(draft.value.all[index]!, name, draft.value.weekly))

function add() {
  const offered = sourcesFor(props.kind, draft.value.weekly)
  // Something the rule does not count yet, as long as there is such a thing.
  const next = offered.find(name => !draft.value.all.some(condition => condition.of === name)) ?? offered[0]!
  set({ all: [...draft.value.all, newCondition(next, draft.value.weekly)] })
}

const remove = (index: number) => set({ all: draft.value.all.filter((_, at) => at !== index) })

// ---- hours ------------------------------------------------------------------------------------

const hourItems = (hours: number[]) => hours.map(hour => ({ label: `${hour}:00`, value: hour }))
const FROM_HOURS = hourItems(Array.from({ length: 24 }, (_, hour) => hour))
/** The hours a window can end at: any but the one it begins at. 24:00 is the end of the day. */
const toHours = (from: number) => hourItems(Array.from({ length: 24 }, (_, hour) => hour + 1).filter(hour => hour !== from))

function setFrom(index: number, from: number) {
  const { to } = draft.value.all[index]!
  // A window does not begin and end at the same hour: the end moves on by one.
  setCondition(index, { from, to: to === from ? from + 1 : to })
}

/** The stretches next to sleep on offer. */
const WITHIN = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180]
/** With the one a rule has, when it is none of them. */
const withinItems = (within: number) => [...new Set([...WITHIN, within])].sort((a, b) => a - b).map(minutes => ({ label: formatMinutes(minutes), value: minutes }))

// ---- apps, projects and kinds of entries ------------------------------------------------------

const picksAmongRecent = (name: string) => {
  const only = sourceOf(name)?.only
  return only === 'apps' || only === 'projects'
}
const choices = useRuleChoices(() => (props.foreign ? (props.ruled.rule?.all ?? []).some(condition => picksAmongRecent(condition.of)) : draft.value.on && draft.value.all.some(condition => picksAmongRecent(condition.of))))

function onlyItems(condition: ConditionDraft, only: 'apps' | 'projects' | 'journal'): { label: string, value: string }[] {
  if (only === 'journal') return JOURNAL_TEMPLATES.map(template => ({ label: template.name.pl, value: template.kind }))
  const recent = only === 'apps' ? choices.apps.value.map(app => ({ label: app.name, value: app.id })) : choices.projects.value.map(name => ({ label: name, value: name }))
  // What the rule already names stays on the list, also when it was not in front lately.
  return [...recent, ...condition.only.filter(id => !recent.some(item => item.value === id)).map(id => ({ label: id, value: id }))]
}

// ---- the conditions as they are shown -----------------------------------------------------------

/** What goes into the words about a source. */
const ABOUT = { min: FOCUS_MIN, s: GLANCE_S, percent: Math.round((ENERGY_WITHIN.to - 1) * 100) }
/** The form of a unit next to a number nobody has typed yet: that of many. */
const MANY = 5

const rows = computed(() =>
  draft.value.all.map((condition, index) => {
    const of = HABIT_SOURCES[condition.of]
    const near = condition.when === 'bedtime' || condition.when === 'waking'
    // Next to sleep the phone is counted as a whole, not app by app.
    const only = near ? null : of.only
    const typed = parseDecimal(condition.amount)
    return {
      index,
      condition,
      about: t(`habits.rule.about.${condition.of}`, ABOUT),
      // A yes/no habit says how much. What is so or is not on a day has no number, and an amount has its target.
      asks: props.kind === 'boolean' && (of.unit !== 'yes' || draft.value.weekly),
      limits: limitsFor(of),
      unit: t(`habits.rule.units.${ruleUnitOf(condition.of, of)}`, typed === null || Number.isNaN(typed) ? MANY : typed),
      whens: whensFor(of, draft.value.weekly).map(when => ({ label: t(`habits.rule.whens.${when}`), value: when })),
      near,
      only,
      onlyItems: only === null ? [] : onlyItems(condition, only)
    }
  })
)

const canAdd = computed(() => props.kind === 'boolean' && draft.value.all.length < MAX_RULE_CONDITIONS)
const weeklyAllowed = computed(() => canBeWeekly(draft.value.all))
</script>

<template>
  <!-- A fieldset is by default as wide as its widest line, and a form on a phone has no room for that. -->
  <fieldset class="grid min-w-0 gap-5 rounded-lg border border-default p-4">
    <legend class="px-1 text-sm font-medium text-highlighted">
      {{ t('habits.rule.title') }}
    </legend>

    <template v-if="foreign">
      <HabitRuleWords
        :habit="ruled"
        :apps="choices.appNames.value"
      />
      <p class="text-sm text-muted">
        {{ t('habits.rule.foreign') }}
      </p>
    </template>

    <template v-else>
      <URadioGroup
        :model-value="draft.on ? 'rule' : 'hand'"
        :items="modeItems"
        :aria-label="t('habits.rule.title')"
        @update:model-value="set({ on: $event === 'rule' })"
      />

      <template v-if="draft.on">
        <div v-if="kind === 'boolean'">
          <p class="text-sm text-muted">
            {{ t('habits.rule.presets') }}
          </p>
          <div class="mt-2 flex flex-wrap gap-2">
            <UButton
              v-for="preset in HABIT_RULE_PRESETS"
              :key="preset.id"
              :label="preset.name.pl"
              color="neutral"
              variant="outline"
              size="sm"
              @click="usePreset(preset)"
            />
          </div>
        </div>
        <p
          v-else
          class="text-sm text-muted"
        >
          {{ t('habits.rule.byTarget') }}
        </p>

        <div
          v-for="row in rows"
          :key="row.index"
          role="group"
          :aria-label="t('habits.rule.condition', { n: row.index + 1 })"
          class="grid gap-4"
          :class="{ 'border-t border-default pt-4': rows.length > 1 }"
        >
          <div
            v-if="rows.length > 1"
            class="flex items-center justify-between gap-3"
          >
            <p class="text-sm font-medium text-highlighted">
              {{ t('habits.rule.condition', { n: row.index + 1 }) }}
            </p>
            <UButton
              icon="i-lucide-trash-2"
              color="neutral"
              variant="ghost"
              size="sm"
              :aria-label="t('habits.rule.remove', { n: row.index + 1 })"
              @click="remove(row.index)"
            />
          </div>

          <UFormField
            :name="`rule.all.${row.index}.of`"
            :label="t('habits.rule.source')"
            :help="row.about"
          >
            <USelect
              :model-value="row.condition.of"
              :items="sourceItems"
              class="w-full"
              @update:model-value="setSource(row.index, $event as HabitSourceName)"
            />
          </UFormField>

          <UFormField
            v-if="row.asks"
            :name="amountField(row.index)"
            :label="t('habits.rule.amount')"
          >
            <div class="flex flex-wrap items-center gap-2">
              <div
                v-if="row.limits.length > 1"
                role="group"
                :aria-label="t('habits.rule.limit')"
                class="flex gap-1"
              >
                <button
                  v-for="limit in row.limits"
                  :key="limit"
                  type="button"
                  :aria-pressed="row.condition.limit === limit"
                  class="h-8 rounded-md border px-2.5 text-sm font-medium transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
                  :class="row.condition.limit === limit ? 'border-primary bg-primary text-inverted' : 'border-default text-default hover:bg-elevated'"
                  @click="setCondition(row.index, { limit })"
                >
                  {{ t(`habits.rule.limits.${limit}`) }}
                </button>
              </div>
              <span
                v-else
                class="text-sm text-muted"
              >{{ t('habits.rule.limits.least') }}</span>
              <!-- The number and its unit stay on one line, also where the row has to break. -->
              <div class="flex items-center gap-2">
                <UInput
                  :model-value="row.condition.amount"
                  inputmode="decimal"
                  autocomplete="off"
                  class="w-24"
                  @update:model-value="setCondition(row.index, { amount: String($event) })"
                />
                <span class="text-sm text-muted">{{ row.unit }}</span>
              </div>
            </div>
          </UFormField>

          <UFormField
            v-if="row.whens.length > 1"
            :name="`rule.all.${row.index}.when`"
            :label="t('habits.rule.time')"
          >
            <USelect
              :model-value="row.condition.when"
              :items="row.whens"
              class="w-full sm:w-64"
              @update:model-value="setCondition(row.index, { when: $event as RuleWhen })"
            />
          </UFormField>

          <div
            v-if="row.condition.when === 'hours'"
            class="grid grid-cols-2 gap-4 sm:w-64"
          >
            <UFormField
              :name="`rule.all.${row.index}.from`"
              :label="t('habits.rule.from')"
            >
              <USelect
                :model-value="row.condition.from"
                :items="FROM_HOURS"
                class="w-full"
                @update:model-value="setFrom(row.index, Number($event))"
              />
            </UFormField>
            <UFormField
              :name="`rule.all.${row.index}.to`"
              :label="t('habits.rule.to')"
            >
              <USelect
                :model-value="row.condition.to"
                :items="toHours(row.condition.from)"
                class="w-full"
                @update:model-value="setCondition(row.index, { to: Number($event) })"
              />
            </UFormField>
          </div>

          <UFormField
            v-if="row.near"
            :name="`rule.all.${row.index}.within`"
            :label="t('habits.rule.within')"
          >
            <USelect
              :model-value="row.condition.within"
              :items="withinItems(row.condition.within)"
              class="w-full sm:w-64"
              @update:model-value="setCondition(row.index, { within: Number($event) })"
            />
          </UFormField>

          <UFormField
            v-if="row.only"
            :name="`rule.all.${row.index}.only`"
            :label="t(`habits.rule.only.${row.only}`)"
            :hint="t('common.optional')"
            :help="row.only !== 'journal' && row.onlyItems.length === 0 ? t(`habits.rule.onlyNone.${row.only}`) : undefined"
          >
            <USelect
              :model-value="row.condition.only"
              :items="row.onlyItems"
              multiple
              :placeholder="t(`habits.rule.onlyAll.${row.only}`)"
              :disabled="row.onlyItems.length === 0"
              class="w-full"
              @update:model-value="setCondition(row.index, { only: ($event as string[]).slice(0, MAX_RULE_ONLY) })"
            />
          </UFormField>
        </div>

        <div v-if="canAdd">
          <UButton
            :label="t('habits.rule.add')"
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            size="sm"
            @click="add"
          />
        </div>

        <USwitch
          :model-value="draft.weekly"
          :disabled="!weeklyAllowed"
          :label="t('habits.rule.weekly')"
          :description="weeklyAllowed ? t('habits.rule.weeklyHelp') : t('habits.rule.weeklyOff')"
          @update:model-value="set({ weekly: $event })"
        />

        <!-- What the rules refuse and no field of its own could say is said here, under the rule in words. -->
        <UFormField name="rule">
          <template v-if="ruled.rule">
            <p class="text-sm font-medium text-highlighted">
              {{ t('habits.rule.inWords') }}
            </p>
            <HabitRuleWords
              :habit="ruled"
              :apps="choices.appNames.value"
              class="my-1.5"
            />
          </template>
          <p class="text-sm text-muted">
            {{ t('habits.rule.notes.byHand') }}
          </p>
        </UFormField>
      </template>
    </template>
  </fieldset>
</template>
