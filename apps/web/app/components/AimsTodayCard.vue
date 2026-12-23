<script setup lang="ts">
/**
 * The aims a person set, on the first screen: how far each is today, or this week. One that is met
 * says so and shows the points it gave. One that is not shows only how far it is: an aim costs
 * nothing, and nothing here says what is missing. Somebody who set no aim sees no card.
 */
const { t } = useI18n()
const store = useAimsStore()
const today = useTodayStore()

async function load() {
  const before = store.aims ? store.earned : null
  if (!await store.load()) return
  // Reading the aims settles their points on the server, so the level on this screen may be behind them.
  if (store.earned > 0 && store.earned !== before) void today.load()
}
onMounted(() => void load())
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void load()
})

/** The empty part of a bar is a lighter step of the same hue, as in LevelCard. */
const track = (color: string) => `color-mix(in oklab, ${color} 22%, transparent)`

const rows = computed(() =>
  store.active.map((aim) => {
    const line = aimLine(aim)
    const share = aimShare(aim)
    return {
      aim,
      name: t(`aims.kinds.${aim.kind}`),
      text: line && t(`aims.amount.${line.key}`, { value: line.value ?? '', target: line.target ?? '' }),
      percent: share === null ? null : Math.round(share * 100),
      color: areaColor(aim.area),
      // Energy is judged once the day is over: until then it can only come nearer.
      later: aim.kind === 'energy' && aim.target !== null && !aim.met
    }
  })
)
</script>

<template>
  <UCard
    v-if="rows.length > 0"
    as="section"
    :aria-label="t('aims.today.title')"
  >
    <div class="flex items-center justify-between gap-3">
      <h2 class="font-medium text-highlighted">
        {{ t('aims.today.title') }}
      </h2>
      <UButton
        to="/progress"
        :label="t('aims.today.edit')"
        color="neutral"
        variant="link"
        size="sm"
        class="-mr-2.5 shrink-0"
      />
    </div>

    <ul class="mt-3 grid gap-4">
      <li
        v-for="row in rows"
        :key="row.aim.kind"
      >
        <div class="flex flex-wrap items-baseline justify-between gap-x-3">
          <p class="text-default">
            {{ row.name }}
          </p>
          <p
            v-if="row.aim.met"
            class="flex items-center gap-1.5 text-sm text-default"
          >
            <UIcon
              name="i-lucide-check"
              class="size-4 shrink-0 self-center text-muted"
            />
            {{ t('aims.today.met') }}
            <span class="font-medium text-highlighted tabular-nums">{{ t('aims.today.xp', { xp: row.aim.xp }) }}</span>
          </p>
        </div>
        <p
          v-if="row.text"
          class="text-sm text-muted tabular-nums"
        >
          {{ row.text }}
        </p>
        <div
          v-if="row.percent !== null"
          role="meter"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="row.percent"
          :aria-label="row.name"
          class="mt-1.5 h-2 rounded-full"
          :style="{ background: track(row.color) }"
        >
          <div
            class="h-full rounded-full transition-[width] duration-500"
            :style="{ width: `${row.percent}%`, background: row.color }"
          />
        </div>
        <p
          v-if="row.later"
          class="mt-1 text-sm text-muted"
        >
          {{ t('aims.today.energyLater') }}
        </p>
      </li>
    </ul>
  </UCard>
</template>
