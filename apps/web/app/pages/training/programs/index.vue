<script setup lang="ts">
/** The person's plans. */
const { t } = useI18n()
const store = useTrainingStore()

useHead({ title: () => `${t('training.programs.title')} · ${t('app.name')}` })

onMounted(() => void store.load())

const programs = computed(() => store.pack?.programs ?? [])
</script>

<template>
  <div>
    <PageHeader
      :title="t('training.programs.title')"
      :description="t('training.programs.lead')"
    >
      <UButton
        to="/training/programs/new"
        :label="t('training.programs.newTitle')"
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
      />
    </PageHeader>

    <div class="grid gap-6">
      <UAlert
        v-if="store.errorKey"
        color="error"
        variant="subtle"
        icon="i-lucide-wifi-off"
        :title="t(store.errorKey)"
      />

      <UCard v-if="programs.length > 0">
        <template #header>
          <h2 class="font-medium text-highlighted">
            {{ t('training.programs.yours') }}
          </h2>
        </template>
        <ul class="divide-y divide-default">
          <li
            v-for="program in programs"
            :key="program.id"
            class="group/row"
          >
            <NuxtLink
              :to="`/training/programs/${program.id}`"
              class="flex items-center gap-3 py-3 group-first/row:pt-0 group-last/row:pb-0"
            >
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium text-highlighted">{{ program.name }}</span>
                <span class="block truncate text-sm text-muted">{{ program.days.map(day => day.name).join(' · ') }}</span>
              </span>
              <UBadge
                v-if="program.active"
                :label="t('training.programs.active')"
                color="primary"
                variant="subtle"
              />
              <UIcon
                name="i-lucide-chevron-right"
                class="size-5 shrink-0 text-dimmed"
              />
            </NuxtLink>
          </li>
        </ul>
      </UCard>

      <UCard v-else-if="store.pack">
        <p class="text-sm text-muted">
          {{ t('training.programs.none') }}
        </p>
      </UCard>
    </div>
  </div>
</template>
