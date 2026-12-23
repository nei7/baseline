<script setup lang="ts">
import { ACTIVITY_RULES, AIM_RULES, type AimKind } from '@baseline/shared'

/**
 * The aims of a person for their days and weeks: each kind with a switch and, where it has a number
 * of its own, a control for it. A change holds from today on and is saved at once. A met aim earns
 * points; one that is not met costs nothing, and the card says both. Protein and energy go by the
 * targets of the food diary, so they have a link there in place of a number.
 */
const { t } = useI18n()
const toast = useToast()
const store = useAimsStore()
const progress = useProgressStore()

onMounted(() => void store.load())
useEventListener(document, 'visibilitychange', () => {
  // An answer that is on its way while something is being changed would be thrown away anyway.
  if (document.visibilityState === 'visible' && waiting.size === 0 && !sending) void store.load()
})

interface Setting {
  active: boolean
  amount: number | null
}

/** What has just been set here and the server does not have yet, by kind: the screen shows it at once. */
const drafts = reactive<Partial<Record<AimKind, Setting>>>({})
const waiting = new Map<AimKind, Setting>()
let sending = false

function set(kind: AimKind, setting: Setting) {
  drafts[kind] = setting
  waiting.set(kind, setting)
  void send()
}

/** One change at a time, in the order they were made. Of several to one aim only the last goes out: each says the whole of it. */
async function send() {
  if (sending) return
  sending = true
  let failed: unknown = null
  for (let next = waiting.entries().next().value; next; next = waiting.entries().next().value) {
    const [kind, setting] = next
    waiting.delete(kind)
    try {
      await store.save(kind, setting.active, setting.amount)
    } catch (error) {
      failed = error
    }
    // Back to what the server has, unless the person has changed it again meanwhile.
    if (!waiting.has(kind)) drafts[kind] = undefined
  }
  sending = false
  if (failed) {
    const refused = failed instanceof ApiProblem && failed.status === 422
    toast.add({ title: t('aims.form.failed'), description: refused ? undefined : t(problemMessageKey(failed)), color: 'error' })
  }
  // An aim that is already met today earns its points at once, and one put away gives them back: the level above follows.
  void progress.load()
}

const rows = computed(() =>
  store.items.map((aim) => {
    const kind = aim.kind
    const draft = drafts[kind]
    const rule = AIM_RULES[kind].amount
    /** What the control shows: the number that was set, or what the form begins with. null for an aim without a number of its own. */
    const number = rule ? ((draft ? draft.amount : aim.amount) ?? rule.start) : null
    return {
      kind,
      name: t(`aims.kinds.${kind}`),
      about: t(`aims.about.${kind}`),
      active: draft?.active ?? aim.active,
      number,
      text: number === null ? '' : aimAmountText(kind, number),
      least: rule !== null && number !== null && number <= rule.min,
      most: rule !== null && number !== null && number >= rule.max,
      xp: aim.period === 'week' ? t('aims.form.xpWeek', { xp: aim.xp }) : t('aims.form.xpDay', { xp: aim.xp })
    }
  })
)
type Row = (typeof rows.value)[number]

/** Put away, an aim keeps its last number, so that it comes back as it was. */
const toggle = (row: Row, active: boolean) => set(row.kind, { active, amount: row.number })

function nudge(row: Row, by: 1 | -1) {
  if (row.number !== null) set(row.kind, { active: true, amount: steppedAmount(row.kind, row.number, by) })
}

/** An hour that is still being typed is no hour yet. */
function setBedtime(row: Row, text: string) {
  const amount = bedtimeAmount(text)
  if (amount !== null && amount !== row.number) set(row.kind, { active: true, amount })
}
</script>

<template>
  <UCard
    as="section"
    :aria-label="t('aims.title')"
  >
    <h2 class="font-medium text-highlighted">
      {{ t('aims.title') }}
    </h2>
    <p class="mt-1 text-sm text-muted">
      {{ t('aims.lead', { day: ACTIVITY_RULES.aim_day.xp, week: ACTIVITY_RULES.aim_week.xp }) }}
    </p>

    <div
      v-if="!store.aims && store.errorKey"
      class="mt-3"
    >
      <p class="text-sm text-muted">
        {{ t('aims.today.failed') }}
      </p>
      <UButton
        :label="t('common.retry')"
        color="neutral"
        variant="outline"
        size="sm"
        class="mt-2"
        @click="store.load()"
      />
    </div>
    <USkeleton
      v-else-if="!store.aims"
      class="mt-3 h-64 rounded-lg"
    />
    <template v-else>
      <ul class="mt-2 divide-y divide-default">
        <li
          v-for="row in rows"
          :key="row.kind"
          class="py-4"
        >
          <USwitch
            :model-value="row.active"
            :label="row.name"
            :description="row.about"
            :aria-label="t('aims.form.switch', { name: row.name })"
            @update:model-value="toggle(row, $event)"
          />

          <!-- In line with the words of the switch. -->
          <div
            v-if="row.active"
            class="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pl-11"
          >
            <UInput
              v-if="row.kind === 'bedtime'"
              type="time"
              step="300"
              :model-value="row.text"
              :aria-label="t('aims.form.number.bedtime')"
              class="w-32"
              @change="setBedtime(row, ($event.target as HTMLInputElement).value)"
            />
            <div
              v-else-if="row.number !== null"
              role="group"
              :aria-label="t(`aims.form.number.${row.kind}`)"
              class="flex items-center gap-1"
            >
              <UButton
                icon="i-lucide-minus"
                color="neutral"
                variant="outline"
                :disabled="row.least"
                :aria-label="t('aims.form.less')"
                @click="nudge(row, -1)"
              />
              <span
                class="min-w-24 text-center text-sm font-medium text-highlighted tabular-nums"
                aria-live="polite"
              >{{ row.text }}</span>
              <UButton
                icon="i-lucide-plus"
                color="neutral"
                variant="outline"
                :disabled="row.most"
                :aria-label="t('aims.form.more')"
                @click="nudge(row, 1)"
              />
            </div>
            <p
              v-else
              class="text-sm text-default"
            >
              {{ t('aims.form.byTargets') }}
              <NuxtLink
                to="/nutrition/targets"
                class="underline decoration-1 underline-offset-2"
              >{{ t('aims.form.setTargets') }}</NuxtLink>
            </p>
            <p class="text-sm text-muted tabular-nums">
              {{ row.xp }}
            </p>
          </div>
        </li>
      </ul>

      <div class="grid gap-1 border-t border-default pt-4 text-sm text-muted">
        <p>{{ t('aims.form.fromToday') }}</p>
        <p>{{ t('aims.form.notScores') }}</p>
      </div>
    </template>
  </UCard>
</template>
