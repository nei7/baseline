<script setup lang="ts">
import { HABIT_FORMATION_SOURCES, HABIT_LIBRARY, HABIT_LIBRARY_VERIFIED_ON, HABIT_TOPICS, type HabitTemplate, type HabitTopic } from '@baseline/shared'

/** Habits to start from, each with how it works in practice, what the research found, what it did not, and where to read it. */
const { t, d } = useI18n()
const { data: habits } = useHabitList()

useHead({ title: () => `${t('library.title')} · ${t('app.name')}` })

const taken = computed(() => new Set((habits.value ?? []).map(habit => habit.templateId).filter(Boolean)))

const activeTopic = ref<HabitTopic | null>(null)

const groups = computed(() => {
  const topics = activeTopic.value ? [activeTopic.value] : HABIT_TOPICS
  return topics.map(topic => ({ topic, templates: HABIT_LIBRARY.filter(template => template.topic === topic) })).filter(group => group.templates.length > 0)
})

const templateMeta = (template: HabitTemplate) =>
  [
    scheduleLabel(template.schedule, t),
    template.target !== null && template.unit ? `${formatDecimal(template.target)} ${template.unit.pl}` : null,
    t(`areas.${template.area}`)
  ].filter(Boolean).join(' · ')

const verified = d(new Date(`${HABIT_LIBRARY_VERIFIED_ON}T12:00:00Z`), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
</script>

<template>
  <div>
    <PageHeader
      :title="t('library.title')"
      :description="t('library.lead')"
    >
      <UButton
        to="/habits/new"
        :label="t('habits.own')"
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
      />
    </PageHeader>

    <div class="grid gap-8">
      <UCard>
        <h2 class="font-medium text-highlighted">
          {{ t('library.howTitle') }}
        </h2>
        <ul class="mt-3 grid list-disc gap-2 pl-5 text-sm text-default">
          <li>{{ t('library.how1') }}</li>
          <li>{{ t('library.how2') }}</li>
          <li>{{ t('library.how3') }}</li>
        </ul>
        <ul class="mt-4 grid gap-1 text-xs text-muted">
          <li
            v-for="source in HABIT_FORMATION_SOURCES"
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

      <div class="flex flex-wrap gap-2">
        <UButton
          :label="t('library.allTopics')"
          size="sm"
          :color="activeTopic === null ? 'primary' : 'neutral'"
          :variant="activeTopic === null ? 'soft' : 'outline'"
          :aria-pressed="activeTopic === null"
          @click="activeTopic = null"
        />
        <UButton
          v-for="topic in HABIT_TOPICS"
          :key="topic"
          :label="t(`library.topics.${topic}`)"
          size="sm"
          :color="activeTopic === topic ? 'primary' : 'neutral'"
          :variant="activeTopic === topic ? 'soft' : 'outline'"
          :aria-pressed="activeTopic === topic"
          @click="activeTopic = activeTopic === topic ? null : topic"
        />
      </div>

      <section
        v-for="group in groups"
        :key="group.topic"
      >
        <h2 class="text-sm font-medium text-highlighted">
          {{ t(`library.topics.${group.topic}`) }}
        </h2>
        <ul class="mt-3 grid gap-4">
          <li
            v-for="template in group.templates"
            :key="template.id"
          >
            <UCard>
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <h3 class="flex items-center gap-2 font-medium text-highlighted">
                    <span
                      class="size-2 shrink-0 rounded-full"
                      :style="{ background: areaColor(template.area) }"
                      :title="t(`areas.${template.area}`)"
                    />
                    <span>{{ template.name.pl }}</span>
                  </h3>
                  <p class="mt-0.5 text-xs text-muted">
                    {{ templateMeta(template) }}
                  </p>
                </div>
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
              <div class="mt-4 flex items-center gap-3">
                <UButton
                  :to="{ path: '/habits/new', query: { template: template.id } }"
                  :label="t('library.add')"
                  icon="i-lucide-plus"
                  variant="soft"
                />
                <span
                  v-if="taken.has(template.id)"
                  class="inline-flex items-center gap-1 text-sm text-muted"
                >
                  <UIcon
                    name="i-lucide-check"
                    class="size-4"
                  />{{ t('library.taken') }}
                </span>
              </div>
            </UCard>
          </li>
        </ul>
      </section>

      <p class="text-sm text-dimmed">
        {{ t('library.verified', { date: verified }) }}
      </p>
    </div>
  </div>
</template>
