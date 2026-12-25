<script setup lang="ts">
import type { MealPlanDay, MealPlanProposal } from '@baseline/shared'

/** Dishes for the empty meals of a plan, to look at first: nothing is added until the person says so. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ days: MealPlanDay[] }>()
const emit = defineEmits<{ add: [days: MealPlanDay[]] }>()

const { t } = useI18n()
const plans = useMealPlansStore()

const meatless = ref(false)
const proposal = ref<MealPlanProposal | null>(null)
const errorKey = ref<string | null>(null)
const asking = ref(false)

let asked = 0
async function ask() {
  const mine = ++asked
  asking.value = true
  errorKey.value = null
  try {
    const answer = await plans.propose(props.days, { meatless: meatless.value, seed: Math.floor(Math.random() * 1_000_000) })
    if (mine === asked) proposal.value = answer
  } catch (error) {
    if (mine !== asked) return
    proposal.value = null
    errorKey.value = problemMessageKey(error)
  } finally {
    if (mine === asked) asking.value = false
  }
}

watch(open, (isOpen) => {
  if (!isOpen) return
  proposal.value = null
  void ask()
})
watch(meatless, () => {
  if (open.value) void ask()
})

/** Each day with what would be new in it, and what the whole day would then have. */
const shown = computed(() =>
  (proposal.value?.days ?? []).flatMap((added) => {
    const at = props.days.findIndex(({ id }) => id === added.id)
    const day = props.days[at]
    return day ? [{ id: added.id, n: at + 1, meals: mealsOfDay(added).filter(({ items }) => items.length > 0), totals: totalsOf([...day.items, ...added.items]) }] : []
  })
)

function add() {
  if (!proposal.value) return
  emit('add', proposal.value.days)
  open.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('mealPlans.propose.title')"
    :description="t('mealPlans.propose.lead')"
  >
    <template #body>
      <div class="grid gap-4">
        <UCheckbox
          v-model="meatless"
          :label="t('mealPlans.propose.meatless')"
          :description="meatless ? t('mealPlans.propose.meatlessNote') : undefined"
        />
        <UAlert
          v-if="errorKey"
          color="error"
          variant="subtle"
          icon="i-lucide-wifi-off"
          :title="t(errorKey)"
          :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void ask() }]"
        />
        <USkeleton
          v-else-if="!proposal"
          class="h-64 rounded-lg"
        />
        <p
          v-else-if="shown.length === 0"
          class="text-sm text-muted"
        >
          {{ t('mealPlans.propose.none') }}
        </p>
        <template v-else>
          <p class="text-sm text-muted tabular-nums">
            {{ proposal.ownTargets ? t('mealPlans.propose.aim', { kcal: formatDecimal(proposal.kcal, 0) }) : t('mealPlans.propose.aimUsual', { kcal: formatDecimal(proposal.kcal, 0) }) }}
          </p>
          <section
            v-for="day in shown"
            :key="day.id"
            :aria-label="t('mealPlans.day', { n: day.n })"
          >
            <div class="flex items-baseline justify-between gap-3">
              <h3 class="font-medium text-highlighted">
                {{ t('mealPlans.day', { n: day.n }) }}
              </h3>
              <p class="shrink-0 text-sm text-muted tabular-nums">
                {{ t('mealPlans.dayLine', { kcal: formatDecimal(day.totals.kcal, 0), protein: formatDecimal(day.totals.proteinG, 0) }) }}
              </p>
            </div>
            <dl class="mt-1 grid gap-1 text-sm">
              <div
                v-for="{ meal, items } in day.meals"
                :key="meal"
                class="grid grid-cols-[6rem_1fr] gap-2"
              >
                <dt class="text-muted">
                  {{ t(`meals.${meal}`) }}
                </dt>
                <dd class="text-default">
                  <span
                    v-for="item in items"
                    :key="item.id"
                    class="block"
                  >{{ item.name }} · {{ t('mealPlans.portions', { n: formatDecimal(item.portions) }, item.portions ?? 1) }}</span>
                </dd>
              </div>
            </dl>
          </section>
        </template>
      </div>
    </template>
    <template
      v-if="shown.length > 0"
      #footer
    >
      <UButton
        :label="t('mealPlans.propose.another')"
        icon="i-lucide-shuffle"
        color="neutral"
        variant="outline"
        :loading="asking"
        @click="ask"
      />
      <UButton
        :label="t('mealPlans.propose.confirm')"
        :disabled="asking"
        class="ml-auto"
        @click="add"
      />
    </template>
  </UModal>
</template>
