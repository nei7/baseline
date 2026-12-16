<script setup lang="ts">
import { CRISIS_RESOURCES_PL } from '@baseline/shared'

/**
 * Where to get help right now. Open to everybody, logged in or not, and built from data that
 * ships with the app, so it works without a connection.
 */
definePageMeta({ public: true, layout: false })

const { t, d } = useI18n()
const session = useSessionStore()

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

      <ul class="grid gap-4">
        <li
          v-for="line in resources.lines"
          :key="line.key"
        >
          <UCard>
            <h2 class="font-medium text-highlighted">
              {{ t(`help.lines.${line.key}.name`) }}
            </h2>
            <p class="mt-1 text-sm text-muted">
              {{ t(`help.lines.${line.key}.description`) }}
              <template v-if="line.alwaysOn">
                {{ t('help.alwaysOn') }}.
              </template>
            </p>
            <div class="mt-4 flex flex-wrap gap-2">
              <UButton
                :href="`tel:${line.phone}`"
                :label="t('help.call', { number: line.phoneLabel })"
                icon="i-lucide-phone"
                size="lg"
              />
              <UButton
                :href="line.url"
                target="_blank"
                rel="noopener noreferrer"
                :label="t('help.openSite')"
                icon="i-lucide-external-link"
                color="neutral"
                variant="outline"
                size="lg"
              />
            </div>
          </UCard>
        </li>
      </ul>

      <UAlert
        color="error"
        variant="subtle"
        icon="i-lucide-siren"
        :title="t('help.emergencyTitle')"
        :description="t('help.emergencyBody')"
        :actions="[{ label: t('help.call', { number: resources.emergencyNumber }), href: `tel:${resources.emergencyNumber}`, color: 'error', variant: 'solid' }]"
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
