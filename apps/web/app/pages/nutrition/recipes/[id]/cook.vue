<script setup lang="ts">
import type { Recipe } from '@baseline/shared'

/**
 * Cooking with the phone on the counter: the ingredients first, then one step at a time in
 * letters that can be read from above the pot, with a timer where there is something to wait
 * for. Where one is stays in the address, so a reload or a locked phone loses nothing.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useRecipesStore()
const kitchen = useKitchenTimers()
const { timeText } = useKitchenText()

const id = String(route.params.id)
const recipe = ref<Recipe | null>(null)
const errorKey = ref<string | null>(null)
const checked = ref<number[]>([])
const logging = ref(false)

useHead({ title: () => `${recipe.value?.name ?? t('recipes.title')} · ${t('app.name')}` })

onMounted(async () => {
  try {
    recipe.value = await store.open(id)
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  }
})

/** A whole number from the address, kept within what makes sense. */
function fromQuery(key: string, min: number, max: number, otherwise: number): number {
  const value = Number(route.query[key])
  return Number.isInteger(value) && value >= min && value <= max ? value : otherwise
}

const total = computed(() => recipe.value?.steps.length ?? 0)
/** 0: getting the ingredients out. 1 and on: the steps. One past the last: done. */
const at = computed(() => fromQuery('step', 0, total.value + 1, 0))
const portions = computed(() => fromQuery('portions', 1, 50, recipe.value?.servings ?? 1))
const factor = computed(() => portions.value / (recipe.value?.servings ?? 1))
const step = computed(() => recipe.value?.steps[at.value - 1] ?? null)

const addressOf = (number: number) => ({ path: route.path, query: { portions: String(portions.value), step: String(number) } })
const go = (number: number) => void router.replace(addressOf(number))

// ---- the timer of a step ----------------------------------------------------------------------

const timerAddress = computed(() => router.resolve(addressOf(at.value)).fullPath)
const timerRuns = computed(() => kitchen.timers.value.some(timer => timer.to === timerAddress.value))

function startTimer() {
  if (!recipe.value || !step.value?.timerMin) return
  kitchen.start({ label: t('recipes.timers.name', { n: at.value, dish: recipe.value.name }), to: timerAddress.value, seconds: step.value.timerMin * 60 })
}

// ---- a screen that stays on: hands are wet ----------------------------------------------------

const wakeLock = useWakeLock()
onMounted(() => {
  if (wakeLock.isSupported.value) void wakeLock.request('screen').catch(() => undefined)
})
onBeforeUnmount(() => {
  if (wakeLock.isSupported.value) void wakeLock.release().catch(() => undefined)
})
</script>

<template>
  <div>
    <div class="mb-4 flex items-center justify-between gap-3">
      <p class="min-w-0 truncate text-sm text-muted">
        {{ recipe?.name }}
      </p>
      <UButton
        :to="`/nutrition/recipes/${id}`"
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        :aria-label="t('recipes.cook.leave')"
      />
    </div>

    <UAlert
      v-if="errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="t(errorKey)"
    />
    <USkeleton
      v-else-if="!recipe"
      class="h-64 rounded-lg"
    />

    <!-- Getting everything out -->
    <div
      v-else-if="at === 0"
      class="grid gap-4"
    >
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-highlighted">
          {{ t('recipes.cook.prepare') }}
        </h1>
        <p class="mt-1 text-sm text-muted">
          {{ t('recipes.portions', { n: portions }, portions) }}. {{ t('recipes.cook.prepareLead') }}
        </p>
      </div>
      <RecipeIngredients
        v-model:checked="checked"
        :ingredients="recipe.ingredients"
        :factor="factor"
        checkable
      />
      <UButton
        :label="t('recipes.cook.start')"
        trailing-icon="i-lucide-arrow-right"
        :ui="{ trailingIcon: 'ms-0' }"
        size="xl"
        block
        @click="go(1)"
      />
    </div>

    <!-- One step -->
    <div
      v-else-if="step"
      class="grid gap-6"
    >
      <div>
        <h1 class="text-sm font-medium text-muted tabular-nums">
          {{ t('recipes.cook.progress', { n: at, total }) }}
        </h1>
        <div
          class="mt-2 h-1.5 rounded-full bg-primary/20"
          aria-hidden="true"
        >
          <div
            class="h-full rounded-full bg-primary transition-[width]"
            :style="{ width: `${Math.round((at / total) * 100)}%` }"
          />
        </div>
      </div>
      <p
        class="text-2xl leading-relaxed whitespace-pre-line text-highlighted"
        :class="{ 'min-h-40': !step.pictureId }"
        aria-live="polite"
      >
        {{ step.text }}
      </p>
      <PhotoFrame
        v-if="step.pictureId"
        :id="step.pictureId"
        :key="step.pictureId"
        :alt="t('recipes.stepPhotoOf', { n: at })"
        class="max-h-96 w-auto max-w-full"
      />
      <div v-if="step.timerMin">
        <p
          v-if="timerRuns"
          class="text-sm text-muted"
        >
          {{ t('recipes.cook.timerRunning') }}
        </p>
        <UButton
          v-else
          :label="t('recipes.cook.setTimer', { time: timeText(step.timerMin) })"
          icon="i-lucide-timer"
          color="neutral"
          variant="outline"
          size="xl"
          @click="startTimer"
        />
      </div>
      <div class="grid grid-cols-2 gap-3">
        <UButton
          :label="t('recipes.cook.back')"
          icon="i-lucide-arrow-left"
          color="neutral"
          variant="outline"
          size="xl"
          block
          @click="go(at - 1)"
        />
        <UButton
          :label="at === total ? t('recipes.cook.finish') : t('recipes.cook.next')"
          :trailing-icon="at === total ? 'i-lucide-check' : 'i-lucide-arrow-right'"
          :ui="{ trailingIcon: 'ms-0' }"
          size="xl"
          block
          @click="go(at + 1)"
        />
      </div>
      <UCollapsible class="border-t border-default pt-3">
        <UButton
          :label="t('recipes.cook.ingredients')"
          trailing-icon="i-lucide-chevron-down"
          color="neutral"
          variant="ghost"
          block
        />
        <template #content>
          <RecipeIngredients
            :ingredients="recipe.ingredients"
            :factor="factor"
            class="mt-2"
          />
        </template>
      </UCollapsible>
    </div>

    <!-- On the plate -->
    <div
      v-else
      class="grid gap-4 py-8 text-center"
    >
      <h1 class="text-2xl font-semibold tracking-tight text-highlighted">
        {{ t('recipes.cook.done') }}
      </h1>
      <p class="text-muted">
        {{ t('recipes.cook.doneLead') }}
      </p>
      <div class="flex flex-wrap justify-center gap-2">
        <UButton
          :label="t('recipes.toDiary')"
          icon="i-lucide-notebook-pen"
          @click="logging = true"
        />
        <UButton
          :to="`/nutrition/recipes/${id}`"
          :label="t('recipes.cook.backToRecipe')"
          color="neutral"
          variant="outline"
        />
      </div>
      <RecipeLogModal
        v-model:open="logging"
        :recipe="recipe"
      />
    </div>

    <!-- Room for the timers, which lie over the bottom of the screen. -->
    <div
      v-if="kitchen.timers.value.length > 0"
      class="h-28"
      aria-hidden="true"
    />
  </div>
</template>
