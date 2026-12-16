<script setup lang="ts">
/** Pages before the app proper: logging in, registering, onboarding. One column, the logo on top. */
const { t } = useI18n()
</script>

<template>
  <div class="flex min-h-dvh flex-col items-center px-4 py-10 sm:py-16">
    <div class="flex items-center gap-2.5">
      <AppLogo class="size-9" />
      <span class="text-xl font-semibold tracking-tight text-highlighted">{{ t('app.name') }}</span>
    </div>
    <p class="mt-2 text-sm text-muted">
      {{ t('app.tagline') }}
    </p>

    <main class="mt-8 w-full max-w-md">
      <slot />
    </main>

    <footer class="mt-auto pt-10 pb-safe">
      <UButton
        to="/help"
        :label="t('nav.help')"
        icon="i-lucide-life-buoy"
        color="neutral"
        variant="link"
      />
    </footer>
  </div>
</template>
