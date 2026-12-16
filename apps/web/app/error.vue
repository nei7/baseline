<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()

const { t } = useI18n()

/** Three cases a person can meet: no connection, a wrong address, anything else. */
const kind = computed(() => (props.error.statusCode === 503 ? 'offline' : props.error.statusCode === 404 ? 'notFound' : 'other'))

const title = computed(() => t({ offline: 'errors.offlineTitle', notFound: 'errors.notFoundTitle', other: 'errors.pageTitle' }[kind.value]))
const body = computed(() => t({ offline: 'errors.offlineBody', notFound: 'errors.notFoundBody', other: 'errors.unknown' }[kind.value]))

useHead({ title: () => `${title.value} · ${t('app.name')}` })

// A full reload: after losing the connection the app's state cannot be trusted.
const retry = () => reloadNuxtApp({ path: '/', force: true })
</script>

<template>
  <UApp>
    <div class="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <AppLogo class="size-12" />
      <h1 class="mt-6 text-2xl font-semibold tracking-tight text-highlighted">
        {{ title }}
      </h1>
      <p class="mt-2 max-w-sm text-muted">
        {{ body }}
      </p>
      <div class="mt-6 flex flex-wrap justify-center gap-2">
        <UButton
          :label="kind === 'notFound' ? t('errors.goHome') : t('common.retry')"
          :icon="kind === 'notFound' ? 'i-lucide-house' : 'i-lucide-rotate-cw'"
          size="lg"
          @click="retry"
        />
        <UButton
          href="/help"
          :label="t('nav.help')"
          icon="i-lucide-life-buoy"
          color="neutral"
          variant="outline"
          size="lg"
        />
      </div>
    </div>
  </UApp>
</template>
