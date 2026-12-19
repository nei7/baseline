<script setup lang="ts">
import { CRISIS_RESOURCES_PL } from '@baseline/shared'

/**
 * The help lines and the emergency number, shown in a conversation with the assistant when
 * somebody writes of suicide or of hurting themselves. Built from data that ships with the app,
 * so it is there without a connection.
 */
const { t } = useI18n()
const resources = CRISIS_RESOURCES_PL
</script>

<template>
  <div class="grid gap-4">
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
  </div>
</template>
