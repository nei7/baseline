<script setup lang="ts">
const { t } = useI18n()
const { data: habits, error, isPending } = useHabitList()

useHead({ title: () => `${t('habits.title')} · ${t('app.name')}` })

const active = computed(() => habits.value?.filter(habit => !habit.archivedAt) ?? [])
const archived = computed(() => habits.value?.filter(habit => habit.archivedAt) ?? [])
</script>

<template>
  <div>
    <PageHeader
      :title="t('habits.title')"
      :description="t('habits.lead')"
    >
      <UButton
        to="/habits/library"
        :label="t('habits.add')"
        icon="i-lucide-plus"
      />
    </PageHeader>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      :title="t(problemMessageKey(error))"
    />
    <USkeleton
      v-else-if="isPending"
      class="h-40 rounded-lg"
    />
    <UCard v-else-if="active.length === 0 && archived.length === 0">
      <p class="text-sm text-muted">
        {{ t('habits.empty') }}
      </p>
      <div class="mt-4 flex flex-wrap gap-2">
        <UButton
          to="/habits/library"
          :label="t('habits.fromLibrary')"
          icon="i-lucide-library"
        />
        <UButton
          to="/habits/new"
          :label="t('habits.own')"
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
        />
      </div>
    </UCard>

    <div
      v-else
      class="grid gap-6"
    >
      <UCard v-if="active.length > 0">
        <ul class="divide-y divide-default">
          <li
            v-for="habit in active"
            :key="habit.id"
            class="group/row"
          >
            <NuxtLink
              :to="`/habits/${habit.id}`"
              class="flex items-center gap-3 py-3 group-first/row:pt-0 group-last/row:pb-0"
            >
              <span
                class="size-2 shrink-0 rounded-full"
                :style="{ background: areaColor(habit.area) }"
              />
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium text-highlighted">{{ habit.name }}</span>
                <span class="block truncate text-sm text-muted">{{ [scheduleLabel(habit.schedule, t), habit.time, habit.cue].filter(Boolean).join(' · ') }}</span>
              </span>
              <UIcon
                name="i-lucide-chevron-right"
                class="size-5 shrink-0 text-dimmed"
              />
            </NuxtLink>
          </li>
        </ul>
      </UCard>

      <UCard v-if="archived.length > 0">
        <template #header>
          <h2 class="font-medium text-highlighted">
            {{ t('habits.archived') }}
          </h2>
        </template>
        <ul class="divide-y divide-default">
          <li
            v-for="habit in archived"
            :key="habit.id"
            class="group/row"
          >
            <NuxtLink
              :to="`/habits/${habit.id}`"
              class="flex items-center justify-between gap-3 py-3 text-muted group-first/row:pt-0 group-last/row:pb-0"
            >
              <span class="truncate">{{ habit.name }}</span>
              <UIcon
                name="i-lucide-chevron-right"
                class="size-5 shrink-0 text-dimmed"
              />
            </NuxtLink>
          </li>
        </ul>
      </UCard>

      <div class="flex flex-wrap gap-2">
        <UButton
          to="/habits/library"
          :label="t('habits.fromLibrary')"
          icon="i-lucide-library"
          color="neutral"
          variant="outline"
        />
        <UButton
          to="/habits/new"
          :label="t('habits.own')"
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
        />
      </div>
    </div>
  </div>
</template>
