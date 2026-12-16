<script setup lang="ts">
import { CRISIS_RESOURCES_PL } from '@baseline/shared'

/**
 * Where to get help right now. Open to everybody, logged in or not, and built from data that
 * ships with the app, so it works without a connection.
 */
definePageMeta({ public: true, layout: false })

const { t, d } = useI18n()
const session = useSessionStore()
const mind = useMindStore()

// The person's own plan comes first when they have one. It is kept on the device, so it is here
// without a connection too.
onMounted(() => {
  if (session.me) void mind.loadPlan()
})

useHead({ title: () => `${t('help.title')} · ${t('app.name')}` })

const resources = CRISIS_RESOURCES_PL
const layout = computed(() => (session.me?.profile ? 'default' : 'auth'))
const verified = computed(() => d(new Date(`${resources.verifiedOn}T12:00:00Z`), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }))
</script>

<template>
  <NuxtLayout :name="layout">
    <div class="grid gap-6">
      <header>
        <h1 class="text-2xl font-semibold tracking-tight text-highlighted">
          {{ t('help.title') }}
        </h1>
        <p class="mt-2 text-default">
          {{ t('help.lead') }}
        </p>
      </header>

      <UCard v-if="session.me && mind.plan">
        <div class="flex items-center justify-between gap-3">
          <h2 class="font-medium text-highlighted">
            {{ t('safetyPlan.yours') }}
          </h2>
          <UButton
            to="/mind/safety-plan"
            :label="t('safetyPlan.edit')"
            color="neutral"
            variant="link"
            size="sm"
          />
        </div>
        <SafetyPlanView
          :plan="mind.plan"
          class="mt-3"
        />
      </UCard>

      <CrisisLines />

      <UButton
        v-if="session.me?.profile && mind.plan === null"
        to="/mind/safety-plan"
        :label="t('safetyPlan.write')"
        icon="i-lucide-shield"
        color="neutral"
        variant="outline"
        class="justify-self-start"
      />

      <p class="text-sm text-muted">
        {{ t('help.note') }}
      </p>
      <p class="text-sm text-dimmed">
        {{ t('help.verified', { date: verified }) }}
      </p>
    </div>
  </NuxtLayout>
</template>
