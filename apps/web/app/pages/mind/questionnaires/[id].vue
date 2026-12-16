<script setup lang="ts">
import { FREQUENCY_ANSWERS_PL, QUESTIONNAIRES, QUESTIONNAIRE_IDS, type QuestionnaireId, type QuestionnaireResponse, isDue } from '@baseline/shared'
import type { ChartSeries } from '~/components/LineChart.vue'

/**
 * One questionnaire: filling it in, what the score means and does not mean, and how it changed
 * over time. The questions keep their official wording. When the answers mention thoughts of
 * death or self-harm, the help lines are shown, whatever the score and without any AI involved.
 */
const { t, d } = useI18n()
const route = useRoute()
const toast = useToast()
const store = useMindStore()
const today = useTodayStore()

const id = computed<QuestionnaireId | null>(() => {
  const asked = String(route.params.id)
  return (QUESTIONNAIRE_IDS as readonly string[]).includes(asked) ? (asked as QuestionnaireId) : null
})
const questionnaire = computed(() => (id.value ? QUESTIONNAIRES[id.value] : null))
const history = computed<QuestionnaireResponse[]>(() => (id.value ? store.responses[id.value] : []))
const latest = computed(() => history.value.at(-1) ?? null)
const due = computed(() => (questionnaire.value ? isDue(questionnaire.value, latest.value?.date ?? null, today.currentDate()) : false))

useHead({ title: () => `${id.value ? t(`questionnaires.names.${id.value}`) : t('questionnaires.title')} · ${t('app.name')}` })

const ready = ref(false)
const filling = ref(false)
const saving = ref(false)
const answers = ref<(number | null)[]>([])
const difficulty = ref<number | null>(null)

function startFilling() {
  const todays = history.value.find(response => response.date === today.currentDate())
  // Today's answers can be corrected; an earlier day starts from nothing.
  answers.value = questionnaire.value?.items.map((_, index) => todays?.answers[index] ?? null) ?? []
  difficulty.value = todays?.difficulty ?? null
  filling.value = true
}

onMounted(async () => {
  if (!store.loaded) await store.load()
  ready.value = true
  if (questionnaire.value && history.value.length === 0) startFilling()
})

const answered = computed(() => answers.value.filter(answer => answer !== null).length)
const complete = computed(() => questionnaire.value !== null && answered.value === questionnaire.value.items.length)

async function submit() {
  if (!id.value || !complete.value) return
  saving.value = true
  try {
    // The points for answering are recorded, but nothing celebrates here: the result may be a
    // hard one to read, and a cheerful "+10 XP" above it would be out of place.
    await store.saveResponse(id.value, { answers: answers.value as number[], difficulty: difficulty.value })
    filling.value = false
    window.scrollTo({ top: 0 })
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}

async function remove(response: QuestionnaireResponse) {
  if (!id.value) return
  try {
    await store.removeResponse(id.value, response.date)
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  }
}

/** What to make of a score, in the words of the authors' manual. Never a diagnosis. */
const guidance = (score: number) => (score >= 15 ? 'high' : score >= 10 ? 'moderate' : score >= 5 ? 'mild' : 'minimal')

const longDate = (date: string) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

const series = computed<ChartSeries[]>(() => [
  { key: 'score', label: t('questionnaires.score'), color: areaColor('mind'), mark: 'line', points: history.value.map(response => ({ date: response.date, value: response.score })) }
])
const newestFirst = computed(() => [...history.value].reverse())
</script>

<template>
  <div>
    <UButton
      to="/mind"
      :label="t('mind.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />

    <UAlert
      v-if="!questionnaire || !id"
      color="neutral"
      variant="subtle"
      :title="t('questionnaires.notFound')"
    />
    <template v-else>
      <PageHeader
        :title="t(`questionnaires.names.${id}`)"
        :description="t('questionnaires.what', { n: questionnaire.items.length })"
      />

      <USkeleton
        v-if="!ready"
        class="h-64 rounded-lg"
      />
      <div
        v-else
        class="grid gap-6"
      >
        <UAlert
          v-if="store.errorKey"
          color="error"
          variant="subtle"
          icon="i-lucide-wifi-off"
          :title="t(store.errorKey)"
        />

        <!-- The latest result -->
        <template v-if="latest && !filling">
          <UCard>
            <p class="text-sm text-muted">
              {{ t('questionnaires.resultOf', { date: longDate(latest.date) }) }}
            </p>
            <p class="mt-1 text-5xl leading-none font-semibold text-highlighted tabular-nums">
              {{ latest.score }} <span class="text-base font-normal text-muted">{{ t('questionnaires.outOf', { max: questionnaire.maxScore }) }}</span>
            </p>
            <p class="mt-3 font-medium text-highlighted">
              {{ t('questionnaires.severityLine', { severity: t(`questionnaires.severity.${latest.severity}`) }) }}
            </p>
            <p class="mt-2 text-default">
              {{ t(`questionnaires.guidance.${guidance(latest.score)}`) }}
            </p>
            <p class="mt-2 text-sm text-muted">
              {{ t('questionnaires.notDiagnosis') }}
            </p>
            <UButton
              :label="latest.date === today.currentDate() ? t('questionnaires.correct') : t('questionnaires.fill')"
              :color="due ? 'primary' : 'neutral'"
              :variant="due ? 'solid' : 'outline'"
              class="mt-4"
              @click="startFilling"
            />
            <p
              v-if="!due"
              class="mt-2 text-sm text-muted"
            >
              {{ t('questionnaires.notDueYet', { days: questionnaire.intervalDays }) }}
            </p>
          </UCard>

          <section
            v-if="latest.selfHarm"
            class="grid gap-4"
            :aria-labelledby="'help-now'"
          >
            <div>
              <h2
                id="help-now"
                class="text-lg font-semibold text-highlighted"
              >
                {{ t('questionnaires.selfHarmTitle') }}
              </h2>
              <p class="mt-1 text-default">
                {{ t('questionnaires.selfHarmBody') }}
              </p>
            </div>
            <CrisisLines />
            <UButton
              to="/mind/safety-plan"
              :label="t('safetyPlan.title')"
              icon="i-lucide-shield"
              color="neutral"
              variant="outline"
              class="justify-self-start"
            />
          </section>
        </template>

        <!-- The form -->
        <UCard v-if="filling">
          <form
            class="grid gap-6"
            novalidate
            @submit.prevent="submit"
          >
            <p class="font-medium text-highlighted">
              {{ questionnaire.lead }}
            </p>

            <fieldset
              v-for="(item, index) in questionnaire.items"
              :key="index"
              class="grid gap-2"
            >
              <legend
                :id="`item-${index}`"
                class="text-default"
              >
                {{ index + 1 }}. {{ item }}
              </legend>
              <div
                role="radiogroup"
                :aria-labelledby="`item-${index}`"
                class="grid gap-1.5 sm:grid-cols-4"
              >
                <button
                  v-for="(label, value) in FREQUENCY_ANSWERS_PL"
                  :key="value"
                  type="button"
                  role="radio"
                  :aria-checked="answers[index] === value"
                  class="min-h-11 rounded-md border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-3 focus-visible:outline-primary/40 sm:text-center"
                  :class="answers[index] === value ? 'border-primary bg-primary text-inverted' : 'border-default text-default hover:bg-elevated'"
                  @click="answers[index] = value"
                >
                  {{ label }}
                </button>
              </div>
            </fieldset>

            <fieldset
              v-if="questionnaire.difficulty"
              class="grid gap-2 border-t border-default pt-5"
            >
              <legend
                id="item-difficulty"
                class="pt-5 text-default"
              >
                {{ questionnaire.difficulty.question }}
              </legend>
              <div
                role="radiogroup"
                aria-labelledby="item-difficulty"
                class="grid gap-1.5 sm:grid-cols-4"
              >
                <button
                  v-for="(label, value) in questionnaire.difficulty.answers"
                  :key="value"
                  type="button"
                  role="radio"
                  :aria-checked="difficulty === value"
                  class="min-h-11 rounded-md border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-3 focus-visible:outline-primary/40 sm:text-center"
                  :class="difficulty === value ? 'border-primary bg-primary text-inverted' : 'border-default text-default hover:bg-elevated'"
                  @click="difficulty = difficulty === value ? null : value"
                >
                  {{ label }}
                </button>
              </div>
            </fieldset>

            <div class="flex flex-wrap items-center gap-3">
              <UButton
                type="submit"
                :label="t('questionnaires.submit')"
                :disabled="!complete"
                :loading="saving"
                size="lg"
              />
              <p class="text-sm text-muted">
                {{ t('questionnaires.answered', { done: answered, all: questionnaire.items.length }) }}
              </p>
              <UButton
                v-if="latest"
                :label="t('common.cancel')"
                color="neutral"
                variant="ghost"
                @click="filling = false"
              />
            </div>
          </form>
        </UCard>

        <!-- Over time -->
        <UCard v-if="history.length > 0 && !filling">
          <h2 class="font-medium text-highlighted">
            {{ t('questionnaires.history') }}
          </h2>
          <LineChart
            v-if="history.length >= 2"
            :series="series"
            :unit="t('questionnaires.points')"
            :label="t('questionnaires.history')"
            :digits="0"
            class="mt-3"
          />
          <ul class="mt-3 divide-y divide-default">
            <li
              v-for="response in newestFirst"
              :key="response.date"
              class="flex items-center gap-3 py-2"
            >
              <span class="min-w-0 flex-1 truncate text-sm text-muted">{{ longDate(response.date) }}</span>
              <span class="text-sm text-default">{{ t(`questionnaires.severity.${response.severity}`) }}</span>
              <span class="w-8 text-right font-medium text-highlighted tabular-nums">{{ response.score }}</span>
              <UButton
                icon="i-lucide-x"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="t('questionnaires.remove', { date: longDate(response.date) })"
                @click="remove(response)"
              />
            </li>
          </ul>
        </UCard>

        <div class="grid gap-2 text-sm text-muted">
          <p>{{ t('questionnaires.wording') }}</p>
          <ul class="grid gap-1">
            <li
              v-for="source in questionnaire.sources"
              :key="source.url"
            >
              <a
                :href="source.url"
                target="_blank"
                rel="noopener noreferrer"
                class="underline decoration-1 underline-offset-2"
              >{{ source.citation }}</a>
            </li>
          </ul>
        </div>
      </div>
    </template>
  </div>
</template>
