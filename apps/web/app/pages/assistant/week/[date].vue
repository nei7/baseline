<script setup lang="ts">
import { type LocalDate, type WeekReview, addDays, areasOf, countedTo, startOfIsoWeek, weekAt } from '@baseline/shared'

/**
 * The review of one week. The address holds its Monday; any other day leads to the Monday of its
 * week, and a week that has not begun to the one that is going on.
 *
 * Every number on the page is the app's own count, kept with the review. Only the sentences are
 * the model's, and the page says so. Reading a review sends nothing anywhere: only writing one does,
 * and that needs the consent.
 */
definePageMeta({
  middleware: (to) => {
    const monday = weekAt(to.params.date, useTodayStore().currentDate())
    if (to.params.date !== monday) return navigateTo(`/assistant/week/${monday}`, { replace: true })
  }
})

const { t, d } = useI18n()
const toast = useToast()
const route = useRoute()
const store = useAssistantStore()
const today = useTodayStore()

const monday = computed<LocalDate>(() => String(route.params.date))
const current = computed(() => startOfIsoWeek(today.currentDate()))
const dates = computed(() => weekText(monday.value, today.currentDate()))

useHead({ title: () => `${t('assistant.week.title')}, ${dates.value} · ${t('app.name')}` })

const review = ref<WeekReview | null>(null)
const loaded = ref(false)
const errorKey = ref<string | null>(null)

async function load() {
  const week = monday.value
  errorKey.value = null
  try {
    const [found] = await Promise.all([store.loadWeek(week), store.loadWeeks(), store.loadState()])
    // Another week was opened meanwhile: this answer belongs to the one before.
    if (week !== monday.value) return
    if (!store.state) throw new ApiProblem('network', 0)
    review.value = found
    loaded.value = true
  } catch (error) {
    if (week === monday.value) errorKey.value = problemMessageKey(error)
  }
}

watch(
  monday,
  () => {
    review.value = null
    loaded.value = false
    void load()
  },
  { immediate: true }
)

// ---- writing ------------------------------------------------------------------------------------

const writing = ref(false)
/** The week is over for the person: its Sunday is behind them. */
const over = computed(() => addDays(monday.value, 6) < today.currentDate())

async function write() {
  const week = monday.value
  writing.value = true
  try {
    const written = await store.writeWeek(countedTo(week, today.currentDate()))
    if (week === monday.value) review.value = written
  } catch (error) {
    // Nothing recorded in a week is not an error of anybody's.
    const nothing = error instanceof ApiProblem && error.code === 'conflict'
    toast.add(nothing ? { title: t(over.value ? 'assistant.week.nothing' : 'assistant.summary.nothing'), icon: 'i-lucide-info', color: 'neutral' } : { title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    writing.value = false
  }
}

// ---- what is shown ------------------------------------------------------------------------------

const noon = (date: LocalDate) => new Date(`${date}T12:00:00Z`)
const dayLabel = (date: LocalDate) => d(noon(date), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const when = (instant: string) => d(new Date(instant), { day: 'numeric', month: 'long' })

const areas = computed(() => (review.value ? areasOf(review.value.facts) : []))
const paragraph = (area: string) => review.value?.sections.find(section => section.area === area)?.text ?? null

const groups = ['good', 'noticed', 'suggestions'] as const
const lists = computed(() => groups.filter(group => (review.value?.[group].length ?? 0) > 0))
</script>

<template>
  <div>
    <UButton
      to="/assistant"
      :label="t('assistant.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader
      :title="t('assistant.week.title')"
      :description="dates"
    >
      <UButton
        :to="`/assistant/week/${addDays(monday, -7)}`"
        icon="i-lucide-chevron-left"
        color="neutral"
        variant="ghost"
        :aria-label="t('assistant.week.previous')"
      />
      <UButton
        :to="monday < current ? `/assistant/week/${addDays(monday, 7)}` : undefined"
        icon="i-lucide-chevron-right"
        color="neutral"
        variant="ghost"
        :aria-label="t('assistant.week.next')"
        :disabled="monday >= current"
      />
    </PageHeader>

    <UAlert
      v-if="errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void load() }]"
    />
    <div
      v-else-if="!loaded || !store.state"
      class="grid gap-6"
    >
      <USkeleton class="h-40 rounded-lg" />
      <USkeleton class="h-64 rounded-lg" />
    </div>

    <div
      v-else
      class="grid gap-6"
    >
      <UAlert
        v-if="!store.state.available"
        color="neutral"
        variant="subtle"
        icon="i-lucide-plug-zap"
        :title="t('assistant.off.title')"
        :description="t('assistant.off.body')"
      />
      <!-- What was written stays readable. Writing anew sends the week to the model, and waits for a yes. -->
      <UAlert
        v-else-if="!store.state.enabled"
        color="neutral"
        variant="subtle"
        icon="i-lucide-sparkles"
        :title="t('assistant.week.consent.title')"
        :description="t('assistant.week.consent.body')"
        :actions="[{ label: t('assistant.settings.title'), to: '/assistant/settings', color: 'neutral', variant: 'outline' }]"
      />

      <UCard v-if="!review">
        <h2 class="font-medium text-highlighted">
          {{ t('assistant.week.none.title') }}
        </h2>
        <template v-if="store.ready">
          <p class="mt-1 text-sm text-muted">
            {{ over ? t('assistant.week.none.past') : t('assistant.summary.lead.week') }}
          </p>
          <UButton
            :label="t('assistant.summary.write')"
            icon="i-lucide-sparkles"
            :loading="writing"
            class="mt-4"
            @click="write"
          />
        </template>
      </UCard>

      <template v-else>
        <UCard
          as="section"
          :aria-label="t('assistant.week.overview')"
        >
          <h2 class="text-lg font-medium text-highlighted">
            {{ review.headline }}
          </h2>
          <p
            v-if="review.overview"
            class="mt-2 whitespace-pre-line text-default"
          >
            {{ review.overview }}
          </p>
          <p class="mt-3 text-sm text-muted">
            {{ t('assistant.week.written', { when: when(review.createdAt) }) }}
            <template v-if="!review.facts.over">
              {{ t('assistant.week.partial', { day: dayLabel(review.facts.to) }) }}
              <template v-if="over && store.ready">
                {{ t('assistant.week.partialOver') }}
              </template>
            </template>
          </p>
          <UButton
            v-if="store.ready"
            :label="t('assistant.summary.again')"
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="outline"
            size="sm"
            :loading="writing"
            class="mt-4"
            @click="write"
          />
        </UCard>

        <!-- Shown by the app itself, whatever the model wrote: the words of the week decide, not its answer. -->
        <section
          v-if="review.crisis"
          :aria-label="t('assistant.crisis.title')"
        >
          <h2 class="text-lg font-medium text-highlighted">
            {{ t('assistant.crisis.title') }}
          </h2>
          <p class="mt-1 mb-4 text-default">
            {{ t('assistant.crisis.body') }}
          </p>
          <CrisisLines />
        </section>

        <WeekAreaCard
          v-for="area in areas"
          :key="area"
          :area="area"
          :facts="review.facts"
          :text="paragraph(area)"
        />
        <!-- The phone and coding are a part of the page and no area of a review: those are a closed list an older app reads. -->
        <WeekAreaCard
          v-if="review.facts.time"
          area="time"
          :facts="review.facts"
          :text="review.time ?? null"
        />

        <UCard v-if="lists.length > 0">
          <div class="grid gap-4">
            <div
              v-for="group in lists"
              :key="group"
            >
              <h2 class="font-medium text-highlighted">
                {{ t(`assistant.summary.groups.${group}`) }}
              </h2>
              <ul class="mt-1 grid list-disc gap-1 pl-5 text-default">
                <li
                  v-for="line in review[group]"
                  :key="line"
                >
                  {{ line }}
                </li>
              </ul>
            </div>
          </div>
        </UCard>

        <p class="text-xs text-muted">
          {{ t('assistant.summary.note') }}
        </p>
      </template>

      <p
        v-if="writing"
        class="flex items-center gap-2 text-sm text-muted"
        role="status"
      >
        <UIcon
          name="i-lucide-loader-circle"
          class="size-4 animate-spin motion-reduce:animate-none"
        />
        {{ t('assistant.week.writing') }}
      </p>

      <section
        v-if="store.weeks.length > 0"
        :aria-label="t('assistant.week.weeks')"
      >
        <h2 class="font-medium text-highlighted">
          {{ t('assistant.week.weeks') }}
        </h2>
        <ul class="mt-2 divide-y divide-default">
          <li
            v-for="week in store.weeks"
            :key="week.monday"
          >
            <NuxtLink
              :to="`/assistant/week/${week.monday}`"
              :aria-current="week.monday === monday ? 'page' : undefined"
              class="block py-3 focus-visible:outline-3 focus-visible:outline-primary/40"
            >
              <span
                class="block text-default"
                :class="{ 'font-medium text-highlighted': week.monday === monday }"
              >{{ weekText(week.monday, today.currentDate()) }}</span>
              <span class="block truncate text-sm text-muted">{{ week.headline }}</span>
            </NuxtLink>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
