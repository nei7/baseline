<script setup lang="ts">
import { PROGRAM_TEMPLATES } from '@baseline/shared'

/** The person's plans, and ready-made ones to start from. */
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
        :label="t('training.programs.empty')"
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

      <section :aria-labelledby="'ready-plans'">
        <h2
          id="ready-plans"
          class="font-medium text-highlighted"
        >
          {{ t('training.programs.ready') }}
        </h2>
        <p class="mt-1 text-sm text-muted">
          {{ t('training.programs.readyLead') }}
        </p>
        <ul class="mt-3 grid gap-3">
          <li
            v-for="template in PROGRAM_TEMPLATES"
            :key="template.key"
          >
            <UCard>
              <h3 class="font-medium text-highlighted">
                {{ template.name.pl }}
              </h3>
              <p class="mt-1 text-sm text-muted">
                {{ template.summary.pl }}
              </p>
              <p class="mt-2 text-sm text-muted">
                {{ template.days.map(day => day.name.pl).join(' · ') }}
              </p>
              <UButton
                :to="`/training/programs/new?template=${template.key}`"
                :label="t('training.programs.use')"
                :aria-label="t('training.programs.useNamed', { name: template.name.pl })"
                icon="i-lucide-plus"
                variant="soft"
                class="mt-3"
              />
            </UCard>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
