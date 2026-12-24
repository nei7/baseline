<script setup lang="ts">
import { type HabitInput, type HabitLogStatus, addDays, findHabitTemplate, sourceOf, startOfIsoWeek } from '@baseline/shared'
import { useQuery } from '@pinia/colada'

const { t, d } = useI18n()
const route = useRoute()
const toast = useToast()
const api = useApi()
const today = useTodayStore()
const { save, remove } = useHabitActions()

const id = computed(() => String(route.params.id))
const WEEKS = 12

const range = computed(() => {
  const to = today.currentDate()
  return { from: addDays(startOfIsoWeek(to), -7 * (WEEKS - 1)), to }
})

const { data: history, error, refetch } = useQuery({
  key: () => ['habit-history', id.value, range.value.to],
  query: () => unwrap(api.GET('/api/v1/habits/{id}/history', { params: { path: { id: id.value }, query: range.value } }))
})

const habit = computed(() => history.value?.habit ?? null)
const stats = computed(() => history.value?.stats ?? null)
const template = computed(() => findHabitTemplate(habit.value?.templateId))

useHead({ title: () => `${habit.value?.name ?? t('habits.title')} · ${t('app.name')}` })

/** Twelve columns of seven days, Monday on top; days after today are left empty. */
const weeks = computed(() => {
  const statuses = new Map<string, HabitLogStatus>((history.value?.logs ?? []).map(log => [log.date, log.status]))
  const { from, to } = range.value
  return Array.from({ length: WEEKS }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const date = addDays(from, week * 7 + weekday)
      return { date, future: date > to, beforeStart: habit.value ? date < habit.value.startDate : false, status: statuses.get(date) }
    })
  )
})

const dayLabel = (date: string) => d(new Date(`${date}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

function cellClass(cell: { future: boolean, beforeStart: boolean, status?: HabitLogStatus }): string {
  if (cell.future) return 'invisible'
  // One hue, lighter for less: the full version, the minimal one, a part of it.
  if (cell.status === 'done') return 'bg-primary'
  if (cell.status === 'minimal') return 'bg-primary/60'
  if (cell.status === 'partial') return 'bg-primary/25'
  if (cell.status === 'skipped') return 'border border-dashed border-accented'
  return cell.beforeStart ? 'bg-elevated/40' : 'bg-elevated'
}

const cellTitle = (cell: { date: string, status?: HabitLogStatus }) => `${dayLabel(cell.date)}: ${t(`habits.status.${cell.status ?? 'none'}`)}`

const consistency = computed(() => (stats.value?.consistency == null ? null : Math.round(stats.value.consistency * 100)))

// ---- the rule that keeps it ---------------------------------------------------------------------

/** The names of the apps a condition is narrowed to: the rule says them instead of their ids. */
const { appNames } = useRuleChoices(() => (habit.value?.rule?.all ?? []).some(condition => condition.only !== undefined && sourceOf(condition.of)?.only === 'apps'))
/** The habit on the list of today, which has what the rule counted so far. */
const todayItem = computed(() => today.day?.habits.find(item => item.habit.id === id.value) ?? null)
/** A line for each condition. Not next to a log by hand, which has the last word. */
const countedLines = computed(() => {
  const item = todayItem.value
  if (!habit.value || !item || (item.log && !item.log.auto)) return []
  return countedWords(habit.value, item.counted).map(words => wordsText(words, t))
})
const running = computed(() => countedLines.value.length > 0 && todayItem.value !== null && stillCounting(todayItem.value))
onMounted(() => {
  if (!today.day) void today.load()
})

const editing = ref(false)
const saving = ref(false)

async function run(action: () => Promise<unknown>, doneKey: string, after?: () => unknown) {
  saving.value = true
  try {
    await action()
    toast.add({ title: t(doneKey), icon: 'i-lucide-check' })
    await after?.()
  } catch (problem) {
    toast.add({ title: t(problemMessageKey(problem)), color: 'error' })
  } finally {
    saving.value = false
  }
}

const onSubmit = (input: Omit<HabitInput, 'effectiveFrom'>) =>
  run(
    () => save(id.value, input),
    'habits.saved',
    async () => {
      editing.value = false
      await refetch()
    }
  )

function setArchived(archived: boolean) {
  const current = habit.value
  if (!current) return
  const { id: _id, startDate: _start, position: _position, archivedAt: _archivedAt, createdAt: _createdAt, ...fields } = current
  return run(() => save(id.value, { ...fields, archived }), archived ? 'habits.archivedDone' : 'habits.restored', () => refetch())
}

const confirmingDelete = ref(false)

const onDelete = () => run(() => remove(id.value), 'habits.deleted', () => navigateTo('/habits', { replace: true }))

// Monday first, as in the calendar on the wall.
const weekdayLabels = [1, 2, 3, 4, 5, 6, 7].map(day => weekdayShort(day))
</script>

<template>
  <div>
    <UButton
      to="/habits"
      :label="t('habits.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 px-0"
    />

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      :title="t(problemMessageKey(error))"
    />
    <template v-else-if="habit && stats">
      <PageHeader
        :title="habit.name"
        :description="[scheduleLabel(habit.schedule, t), habit.time, habit.cue].filter(Boolean).join(' · ')"
      />

      <div class="grid gap-6">
        <UAlert
          v-if="habit.archivedAt"
          color="neutral"
          variant="subtle"
          icon="i-lucide-archive"
          :title="t('habits.archivedNote')"
        />

        <UCard>
          <dl class="grid grid-cols-3 gap-4 text-center">
            <div>
              <dt class="text-sm text-muted">
                {{ t('habits.consistency') }}
              </dt>
              <dd class="mt-1 text-2xl font-semibold text-highlighted">
                {{ consistency === null ? '–' : `${consistency}%` }}
              </dd>
            </div>
            <div>
              <dt class="text-sm text-muted">
                {{ t('habits.streak') }}
              </dt>
              <dd class="mt-1 text-2xl font-semibold text-highlighted">
                {{ stats.streak }}
                <span class="text-sm font-normal text-muted">{{ stats.streakUnit === 'weeks' ? t('habits.unitWeeks', stats.streak) : t('habits.unitDays', stats.streak) }}</span>
              </dd>
            </div>
            <div>
              <dt class="text-sm text-muted">
                {{ t('habits.kept30') }}
              </dt>
              <dd class="mt-1 text-2xl font-semibold text-highlighted">
                {{ stats.kept }}<span class="text-sm font-normal text-muted"> / {{ stats.expected }}</span>
              </dd>
            </div>
          </dl>
          <p class="mt-4 text-sm text-muted">
            {{ t('habits.statsNote') }}
          </p>
        </UCard>

        <UCard v-if="habit.rule">
          <h2 class="font-medium text-highlighted">
            {{ t('habits.rule.title') }}
          </h2>
          <HabitRuleWords
            :habit="habit"
            :apps="appNames"
            class="mt-3"
          />
          <template v-if="countedLines.length > 0">
            <p class="mt-4 text-xs font-medium text-muted">
              {{ t('today.title') }}<template v-if="running">
                · {{ t('habits.rule.running') }}
              </template>
            </p>
            <ul class="mt-1 grid gap-1 text-sm text-default tabular-nums">
              <li
                v-for="(line, index) in countedLines"
                :key="index"
              >
                {{ line }}
              </li>
            </ul>
          </template>
          <p class="mt-4 text-sm text-muted">
            {{ t('habits.rule.notes.byHand') }}
          </p>
        </UCard>

        <UCard>
          <h2 class="font-medium text-highlighted">
            {{ t('habits.last12Weeks') }}
          </h2>
          <div class="mt-4 flex gap-2">
            <div class="grid grid-rows-7 gap-1 text-xs text-muted">
              <span
                v-for="label in weekdayLabels"
                :key="label"
                class="flex h-5 items-center"
              >{{ label }}</span>
            </div>
            <div class="grid flex-1 grid-flow-col grid-rows-7 gap-1">
              <template
                v-for="(week, weekIndex) in weeks"
                :key="weekIndex"
              >
                <span
                  v-for="cell in week"
                  :key="cell.date"
                  class="h-5 rounded-sm"
                  :class="cellClass(cell)"
                  :title="cell.future ? undefined : cellTitle(cell)"
                />
              </template>
            </div>
          </div>
          <ul class="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            <li
              v-for="status in ['done', 'minimal', 'partial', 'skipped', 'none'] as const"
              :key="status"
              class="flex items-center gap-1.5"
            >
              <span
                class="size-3 rounded-sm"
                :class="cellClass({ future: false, beforeStart: false, status: status === 'none' ? undefined : status })"
              />{{ t(`habits.status.${status}`) }}
            </li>
          </ul>
        </UCard>

        <UCard v-if="template">
          <div class="flex items-start justify-between gap-3">
            <h2 class="font-medium text-highlighted">
              {{ t('habits.why') }}
            </h2>
            <EvidenceBadge
              :grade="template.evidence"
              class="shrink-0"
            />
          </div>
          <p class="mt-3 text-xs font-medium text-muted">
            {{ t('library.whatItIs') }}
          </p>
          <p class="mt-1 text-sm text-default">
            {{ template.how.pl }}
          </p>
          <p class="mt-3 text-xs font-medium text-muted">
            {{ t('library.research') }}
          </p>
          <p class="mt-1 text-sm text-default">
            {{ template.why.pl }}
          </p>
          <p class="mt-2 text-sm text-muted">
            {{ template.caveat.pl }}
          </p>
          <ul class="mt-3 grid gap-1 text-xs text-muted">
            <li
              v-for="source in template.sources"
              :key="source.url"
            >
              <ULink
                :to="source.url"
                target="_blank"
                rel="noopener noreferrer"
                class="underline underline-offset-2"
              >{{ source.citation }}</ULink>
            </li>
          </ul>
        </UCard>

        <UCard>
          <div class="flex items-center justify-between gap-3">
            <h2 class="font-medium text-highlighted">
              {{ t('habits.settings') }}
            </h2>
            <UButton
              v-if="!editing"
              :label="t('habits.edit')"
              icon="i-lucide-pencil"
              color="neutral"
              variant="outline"
              size="sm"
              @click="editing = true"
            />
          </div>
          <template v-if="editing">
            <p class="mt-2 mb-5 text-sm text-muted">
              {{ t('habits.editNote') }}
            </p>
            <HabitForm
              :habit="habit"
              :submit-label="t('common.save')"
              :loading="saving"
              @submit="onSubmit"
            />
          </template>
          <div
            v-else
            class="mt-4 flex flex-wrap gap-2"
          >
            <UButton
              :label="habit.archivedAt ? t('habits.restore') : t('habits.archive')"
              :icon="habit.archivedAt ? 'i-lucide-archive-restore' : 'i-lucide-archive'"
              color="neutral"
              variant="outline"
              :loading="saving"
              @click="setArchived(!habit.archivedAt)"
            />
            <UButton
              :label="t('habits.delete')"
              icon="i-lucide-trash-2"
              color="error"
              variant="ghost"
              @click="confirmingDelete = true"
            />
          </div>
        </UCard>
      </div>

      <UModal
        v-model:open="confirmingDelete"
        :title="t('habits.deleteTitle', { name: habit.name })"
        :description="t('habits.deleteBody')"
      >
        <template #footer>
          <div class="flex w-full justify-end gap-2">
            <UButton
              :label="t('common.cancel')"
              color="neutral"
              variant="ghost"
              @click="confirmingDelete = false"
            />
            <UButton
              :label="t('habits.delete')"
              color="error"
              :loading="saving"
              @click="onDelete"
            />
          </div>
        </template>
      </UModal>
    </template>
    <USkeleton
      v-else
      class="h-64 rounded-lg"
    />
  </div>
</template>
