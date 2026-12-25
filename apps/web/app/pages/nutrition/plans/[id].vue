<script setup lang="ts">
import { MAX_PLAN_DAYS, MEAL_SLOTS, type MealPlanDay, type MealPlanItem, type MealPlanRating, type MealSlot } from '@baseline/shared'

/**
 * A meal plan: its days, and next to them how good they are for health and how they stand to the
 * person's targets. The days can be changed without a connection; the score, a proposal and what to
 * buy come from the server.
 */
const { t } = useI18n()
const route = useRoute()
const toast = useToast()
const store = useMealPlansStore()
const outbox = useOutbox()

const id = String(route.params.id)
const plan = computed(() => store.find(id) ?? null)
/** Asked of the server too: a plan begun on another device is not here until it answers. */
const answered = ref(false)

useHead({ title: () => `${plan.value?.name ?? t('mealPlans.title')} · ${t('app.name')}` })

onMounted(async () => {
  outbox.listen()
  await store.load()
  answered.value = true
})

useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void store.load()
})

watch(
  () => store.failed,
  () => toast.add({ title: t('sync.failed'), description: t('sync.failedBody'), color: 'error', icon: 'i-lucide-triangle-alert' })
)

const days = computed(() => plan.value?.days ?? [])
const isEmpty = computed(() => days.value.every(({ items }) => items.length === 0))
const average = computed(() => averageDay(days.value))
/** Something is still missing from a day. */
const hasRoom = computed(() => days.value.some(day => MEAL_SLOTS.some(meal => !day.items.some(item => item.meal === meal))))

// ---- how good it is -----------------------------------------------------------------------------

const rating = ref<MealPlanRating | null>(null)
const ratingFailed = ref(false)

let asked = 0
async function rate() {
  const mine = ++asked
  if (isEmpty.value) {
    rating.value = null
    ratingFailed.value = false
    return
  }
  try {
    const answer = await store.rate(days.value)
    if (mine !== asked) return
    rating.value = answer
    ratingFailed.value = false
  } catch {
    if (mine !== asked) return
    // What was said of the days before is not true of these.
    rating.value = null
    ratingFailed.value = true
  }
}
const rateSoon = useDebounceFn(rate, 400)
/** Only what is in the days matters: an answer of the server that brings the same days asks for nothing. */
watch(() => JSON.stringify(planDaysOf(days.value)), () => void rateSoon(), { immediate: true })
useEventListener(window, 'online', () => void rateSoon())

const scoreOf = (day: MealPlanDay) => rating.value?.days.find(other => other.id === day.id)?.score
const targets = computed(() => rating.value?.targets ?? null)

// ---- changing the days --------------------------------------------------------------------------

const setDays = (changed: MealPlanDay[]) => store.change(id, { days: changed })
const setItems = (dayId: string, change: (items: MealPlanItem[]) => MealPlanItem[]) => setDays(days.value.map(day => (day.id === dayId ? { ...day, items: change(day.items) } : day)))

const adding = ref(false)
const addingTo = ref<{ day: string, meal: MealSlot }>({ day: '', meal: 'breakfast' })
function add(day: string, meal: MealSlot) {
  addingTo.value = { day, meal }
  adding.value = true
}

const editing = ref<MealPlanItem | null>(null)
const dayOf = (itemId: string) => days.value.find(({ items }) => items.some(item => item.id === itemId))?.id ?? ''

/** Right after the day it is a copy of. */
const copyDay = (day: MealPlanDay) => setDays(days.value.flatMap(other => (other.id === day.id ? [other, copyOfDay(other)] : [other])))

const proposing = ref(false)
const takeProposal = (added: MealPlanDay[]) => setDays(days.value.map(day => ({ ...day, items: [...day.items, ...(added.find(({ id }) => id === day.id)?.items ?? [])] })))

// ---- the plan itself ----------------------------------------------------------------------------

const naming = ref(false)
const removing = ref(false)
const buying = ref(false)
const logging = ref<MealPlanDay | null>(null)

async function duplicate() {
  const copy = store.duplicate(id, t('mealPlans.copyName', { name: plan.value?.name ?? '' }))
  if (!copy) return
  toast.add({ title: t('mealPlans.duplicated'), icon: 'i-lucide-check' })
  await navigateTo(`/nutrition/plans/${copy.id}`)
}

async function remove() {
  removing.value = false
  const gone = store.remove(id)
  await navigateTo('/nutrition/plans')
  await gone
}

const actions = computed(() => [
  { label: t('mealPlans.rename'), icon: 'i-lucide-pencil', onSelect: () => void (naming.value = true) },
  { label: t('mealPlans.duplicate'), icon: 'i-lucide-copy', onSelect: () => void duplicate() },
  { label: t('mealPlans.remove'), icon: 'i-lucide-trash-2', onSelect: () => void (removing.value = true) }
])
</script>

<template>
  <div>
    <UButton
      to="/nutrition/plans"
      :label="t('mealPlans.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <template v-if="plan">
      <PageHeader
        :title="plan.name"
        :description="t('mealPlans.days', { n: days.length }, days.length)"
      >
        <UDropdownMenu :items="actions">
          <UButton
            icon="i-lucide-ellipsis"
            color="neutral"
            variant="ghost"
            :aria-label="t('mealPlans.more')"
          />
        </UDropdownMenu>
      </PageHeader>

      <div class="grid gap-5">
        <UAlert
          v-if="outbox.pending.value > 0"
          color="neutral"
          variant="subtle"
          icon="i-lucide-cloud-upload"
          :title="t('sync.pending', { n: outbox.pending.value }, outbox.pending.value)"
          :description="t('sync.pendingBody')"
        />
        <div class="flex flex-wrap gap-2">
          <UButton
            v-if="hasRoom"
            :label="t('mealPlans.propose.open')"
            icon="i-lucide-wand-sparkles"
            :color="isEmpty ? 'primary' : 'neutral'"
            :variant="isEmpty ? 'solid' : 'outline'"
            @click="proposing = true"
          />
          <UButton
            v-if="!isEmpty"
            :label="t('recipes.toShopping')"
            icon="i-lucide-shopping-basket"
            color="neutral"
            variant="outline"
            @click="buying = true"
          />
        </div>

        <p
          v-if="isEmpty"
          class="text-sm text-muted"
        >
          {{ t('mealPlans.emptyPlan') }}
        </p>
        <UCard
          v-else
          as="section"
          :aria-label="t('foodScore.title')"
        >
          <h2 class="font-medium text-highlighted">
            {{ t('foodScore.title') }}
          </h2>
          <p
            v-if="ratingFailed"
            class="mt-1 text-sm text-muted"
          >
            {{ t('mealPlans.ratingOffline') }}
          </p>
          <USkeleton
            v-else-if="!rating"
            class="mt-2 h-16 rounded-lg"
          />
          <PlanScore
            v-else
            :score="rating.score"
            class="mt-2"
          />
        </UCard>

        <UCard
          v-if="average"
          as="section"
          :aria-label="t('mealPlans.averageTitle')"
        >
          <h2 class="mb-3 font-medium text-highlighted">
            {{ t('mealPlans.averageTitle') }}
          </h2>
          <MacroMeters
            :totals="average"
            :targets="targets"
          />
          <div class="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p class="text-sm text-muted">
              {{ t('mealPlans.averageNote') }}
            </p>
            <UButton
              v-if="rating && !targets"
              to="/nutrition/targets"
              :label="t('nutrition.setTargets')"
              color="neutral"
              variant="outline"
              size="sm"
            />
          </div>
          <details
            v-if="rating?.nutrients"
            class="mt-4 border-t border-default pt-3"
          >
            <summary class="cursor-pointer text-default">
              {{ rating.nutrients.low.length > 0 ? t('mealPlans.nutrients.title', { n: rating.nutrients.low.length }, rating.nutrients.low.length) : t('nutrients.title') }}
            </summary>
            <PlanNutrients
              :nutrients="rating.nutrients"
              class="mt-3"
            />
          </details>
        </UCard>

        <PlanDayCard
          v-for="(day, index) in days"
          :key="day.id"
          :day="day"
          :n="index + 1"
          :score="scoreOf(day)"
          :targets="targets"
          :can-copy="days.length < MAX_PLAN_DAYS"
          :can-remove="days.length > 1"
          @add="add(day.id, $event)"
          @open="editing = $event"
          @copy="copyDay(day)"
          @log="logging = day"
          @remove="setDays(days.filter(other => other.id !== day.id))"
        />
        <UButton
          v-if="days.length < MAX_PLAN_DAYS"
          :label="t('mealPlans.addDay')"
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          class="justify-self-start"
          @click="setDays([...days, emptyDay()])"
        />
      </div>

      <PlanFoodModal
        v-model:open="adding"
        :meal="addingTo.meal"
        @add="item => setItems(addingTo.day, items => [...items, item])"
      />
      <PlanItemModal
        v-model:item="editing"
        @change="item => setItems(dayOf(item.id), items => items.map(other => (other.id === item.id ? item : other)))"
        @remove="itemId => setItems(dayOf(itemId), items => items.filter(other => other.id !== itemId))"
      />
      <PlanProposalModal
        v-model:open="proposing"
        :days="days"
        @add="takeProposal"
      />
      <PlanShoppingModal
        v-model:open="buying"
        :days="days"
      />
      <PlanDiaryModal v-model:day="logging" />
      <PlanNameModal
        v-model:open="naming"
        :now="plan.name"
        @save="({ name }) => store.change(id, { name })"
      />
      <UModal
        v-model:open="removing"
        :title="t('mealPlans.removeTitle', { name: plan.name })"
        :description="t('mealPlans.removeLead')"
      >
        <template #footer>
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="outline"
            @click="removing = false"
          />
          <UButton
            :label="t('mealPlans.remove')"
            color="error"
            class="ml-auto"
            @click="remove"
          />
        </template>
      </UModal>
    </template>
    <UAlert
      v-else-if="store.errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(store.errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void store.load() }]"
    />
    <p
      v-else-if="answered"
      class="text-sm text-muted"
    >
      {{ t('mealPlans.gone') }}
    </p>
    <USkeleton
      v-else
      class="h-64 rounded-lg"
    />
  </div>
</template>
