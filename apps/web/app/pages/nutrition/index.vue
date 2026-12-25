<script setup lang="ts">
import { type DiaryEntry, FOOD_DATA_SOURCE, MEAL_SLOTS, type MealSlot, addDays, sumMacros } from '@baseline/shared'

/** A day of eating: the meals, what they add up to, and how that sits against the day's targets. */
const { t, d } = useI18n()
const toast = useToast()
const store = useNutritionStore()
const today = useTodayStore()
const outbox = useOutbox()

useHead({ title: () => `${t('nutrition.title')} · ${t('app.name')}` })

const date = ref(today.currentDate())
const isToday = computed(() => date.value === today.currentDate())

onMounted(() => {
  outbox.listen()
  void store.load(date.value)
  void store.loadRecent()
})

watch(date, value => void store.load(value))

useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void store.load(date.value)
})

watch(
  () => store.failed,
  () => toast.add({ title: t('sync.failed'), description: t('sync.failedBody'), color: 'error', icon: 'i-lucide-triangle-alert' })
)

const dateLabel = computed(() => d(new Date(`${date.value}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }))

const meals = computed(() =>
  MEAL_SLOTS.map((meal) => {
    const entries = store.day?.entries.filter(entry => entry.meal === meal) ?? []
    return { meal, entries, kcal: sumMacros(entries).kcal }
  })
)

// ---- adding -----------------------------------------------------------------------------------

const adding = ref(false)
const addingTo = ref<MealSlot>('breakfast')

function add(meal: MealSlot) {
  addingTo.value = meal
  adding.value = true
}

const copying = ref<MealSlot | null>(null)

async function copyMeal(meal: MealSlot) {
  copying.value = meal
  try {
    if ((await store.copyFromDayBefore(meal)) === 0) toast.add({ title: t('nutrition.copyNothing'), icon: 'i-lucide-info' })
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    copying.value = null
  }
}

// ---- changing an entry ------------------------------------------------------------------------

const editing = ref<DiaryEntry | null>(null)
const editGrams = ref<number | null>(null)
const editOpen = computed({
  get: () => editing.value !== null,
  set: (open) => {
    if (!open) editing.value = null
  }
})

function edit(entry: DiaryEntry) {
  editing.value = entry
  editGrams.value = entry.grams
}

async function saveEdit() {
  const entry = editing.value
  const grams = editGrams.value
  if (!entry || !grams || grams <= 0) return
  editing.value = null
  await store.changeGrams(entry.id, grams)
}

async function removeEditing() {
  const entry = editing.value
  editing.value = null
  if (entry) await store.removeEntry(entry.id)
}
</script>

<template>
  <div>
    <header class="mb-5 flex items-center justify-between gap-2">
      <div class="min-w-0">
        <h1 class="text-2xl font-semibold tracking-tight text-highlighted">
          {{ t('nutrition.title') }}
        </h1>
        <p class="mt-1 text-sm text-muted first-letter:uppercase">
          {{ dateLabel }}
        </p>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <UButton
          icon="i-lucide-chevron-left"
          color="neutral"
          variant="ghost"
          :aria-label="t('nutrition.previousDay')"
          @click="date = addDays(date, -1)"
        />
        <UButton
          v-if="!isToday"
          :label="t('nutrition.today')"
          color="neutral"
          variant="outline"
          size="sm"
          @click="date = today.currentDate()"
        />
        <UButton
          icon="i-lucide-chevron-right"
          color="neutral"
          variant="ghost"
          :disabled="isToday"
          :aria-label="t('nutrition.nextDay')"
          @click="date = addDays(date, 1)"
        />
      </div>
    </header>

    <div class="grid gap-6">
      <UAlert
        v-if="outbox.pending.value > 0"
        color="neutral"
        variant="subtle"
        icon="i-lucide-cloud-upload"
        :title="t('sync.pending', { n: outbox.pending.value }, outbox.pending.value)"
        :description="t('sync.pendingBody')"
      />
      <UAlert
        v-if="store.errorKey"
        color="error"
        variant="subtle"
        icon="i-lucide-wifi-off"
        :title="t(store.errorKey)"
        :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void store.load(date) }]"
      />
      <USkeleton
        v-else-if="!store.day"
        class="h-48 rounded-lg"
      />

      <template v-else>
        <UCard>
          <MacroMeters
            :totals="store.day.totals"
            :targets="store.day.targets"
          />
          <div class="mt-5 flex flex-wrap items-center justify-between gap-2">
            <p class="text-sm text-muted">
              {{ store.day.targets ? t('nutrition.targetsNote') : isToday ? t('nutrition.noTargets') : t('nutrition.noTargetsThen') }}
            </p>
            <!-- Targets count from the day they are set, so an earlier day has nothing to set. -->
            <UButton
              v-if="store.day.targets || isToday"
              to="/nutrition/targets"
              :label="store.day.targets ? t('nutrition.changeTargets') : t('nutrition.setTargets')"
              color="neutral"
              :variant="store.day.targets ? 'link' : 'outline'"
              size="sm"
            />
          </div>
        </UCard>

        <UCard
          v-for="group in meals"
          :key="group.meal"
          as="section"
          :aria-label="t(`meals.${group.meal}`)"
        >
          <div class="flex items-center justify-between gap-3">
            <h2 class="font-medium text-highlighted">
              {{ t(`meals.${group.meal}`) }}
            </h2>
            <p
              v-if="group.entries.length > 0"
              class="text-sm text-muted tabular-nums"
            >
              {{ formatDecimal(group.kcal, 0) }} kcal
            </p>
          </div>

          <ul
            v-if="group.entries.length > 0"
            class="mt-2 divide-y divide-default"
          >
            <li
              v-for="entry in group.entries"
              :key="entry.id"
            >
              <button
                type="button"
                class="flex w-full items-center gap-3 py-2.5 text-left focus-visible:outline-3 focus-visible:outline-primary/40"
                :aria-label="t('nutrition.entry.open', { name: entry.name })"
                @click="edit(entry)"
              >
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-default">{{ entry.name }}</span>
                  <span class="block text-sm text-muted tabular-nums">
                    <template v-if="entry.grams !== null">{{ formatDecimal(entry.grams, 0) }} g · </template>{{ t('nutrition.entry.macros', { protein: formatDecimal(entry.proteinG, 0), fat: formatDecimal(entry.fatG, 0), carbs: formatDecimal(entry.carbsG, 0) }) }}
                  </span>
                </span>
                <span class="shrink-0 font-medium text-highlighted tabular-nums">{{ formatDecimal(entry.kcal, 0) }} kcal</span>
              </button>
            </li>
          </ul>

          <div class="mt-2 flex flex-wrap gap-1">
            <UButton
              :label="t(`nutrition.addTo.${group.meal}`)"
              icon="i-lucide-plus"
              color="neutral"
              variant="ghost"
              size="sm"
              @click="add(group.meal)"
            />
            <UButton
              v-if="group.entries.length === 0"
              :label="t('nutrition.copyDayBefore')"
              icon="i-lucide-copy"
              color="neutral"
              variant="ghost"
              size="sm"
              :loading="copying === group.meal"
              :aria-label="t('nutrition.copyNamed', { meal: t(`meals.${group.meal}`) })"
              @click="copyMeal(group.meal)"
            />
          </div>
        </UCard>

        <div class="flex flex-wrap gap-2">
          <UButton
            to="/nutrition/nutrients"
            :label="t('nutrients.title')"
            icon="i-lucide-citrus"
            color="neutral"
            variant="outline"
          />
          <UButton
            to="/nutrition/recipes"
            :label="t('recipes.title')"
            icon="i-lucide-cooking-pot"
            color="neutral"
            variant="outline"
          />
          <UButton
            to="/nutrition/plans"
            :label="t('mealPlans.title')"
            icon="i-lucide-calendar-range"
            color="neutral"
            variant="outline"
          />
          <UButton
            to="/nutrition/shopping"
            :label="t('shopping.title')"
            icon="i-lucide-shopping-basket"
            color="neutral"
            variant="outline"
          />
          <UButton
            to="/nutrition/products"
            :label="t('products.title')"
            icon="i-lucide-tag"
            color="neutral"
            variant="outline"
          />
          <UButton
            to="/nutrition/shops"
            :label="t('shops.title')"
            icon="i-lucide-store"
            color="neutral"
            variant="outline"
          />
        </div>

        <p class="text-xs text-muted">
          {{ t('nutrition.dataSource') }}
          <a
            :href="FOOD_DATA_SOURCE.url"
            target="_blank"
            rel="noopener noreferrer"
            class="underline decoration-1 underline-offset-2"
          >{{ FOOD_DATA_SOURCE.citation }}</a>
        </p>
      </template>
    </div>

    <FoodAddModal
      v-model:open="adding"
      :meal="addingTo"
    />

    <UModal
      v-model:open="editOpen"
      :title="editing?.name ?? ''"
      :description="t('nutrition.entry.lead')"
    >
      <template #body>
        <form
          v-if="editing"
          class="grid gap-4"
          novalidate
          @submit.prevent="saveEdit"
        >
          <UFormField
            v-if="editing.kind === 'food' && editing.grams !== null"
            :label="t('nutrition.add.grams')"
            class="w-32"
          >
            <NumberField
              v-model="editGrams"
              live
              :max="5000"
              :label="t('nutrition.add.grams')"
            />
          </UFormField>
          <p
            v-else
            class="text-default tabular-nums"
          >
            {{ formatDecimal(editing.kcal, 0) }} kcal · {{ t('nutrition.entry.macros', { protein: formatDecimal(editing.proteinG, 0), fat: formatDecimal(editing.fatG, 0), carbs: formatDecimal(editing.carbsG, 0) }) }}
          </p>
          <div class="flex flex-wrap justify-between gap-2">
            <UButton
              :label="t('nutrition.entry.remove')"
              icon="i-lucide-trash-2"
              color="error"
              variant="ghost"
              @click="removeEditing"
            />
            <UButton
              v-if="editing.kind === 'food' && editing.grams !== null"
              type="submit"
              :label="t('common.save')"
              :disabled="!editGrams || editGrams <= 0"
            />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
