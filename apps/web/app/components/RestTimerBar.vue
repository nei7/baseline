<script setup lang="ts">
/** The rest timer, above the tab bar on a phone, where the thumb reaches it between sets. */
const { t } = useI18n()
const timer = useRestTimer()
</script>

<template>
  <div
    v-if="timer.running.value || timer.justEnded.value"
    class="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 px-3 pb-2 lg:bottom-4 lg:left-60"
  >
    <div
      class="mx-auto flex max-w-3xl items-center gap-3 overflow-hidden rounded-lg border border-default bg-default/95 px-4 py-2.5 shadow-lg backdrop-blur"
      role="timer"
      :aria-label="t('training.rest.label')"
    >
      <template v-if="timer.running.value">
        <div class="min-w-0 flex-1">
          <p class="text-xs text-muted">
            {{ t('training.rest.label') }}
          </p>
          <p class="text-2xl leading-tight font-semibold text-highlighted tabular-nums">
            {{ formatClock(timer.remaining.value) }}
          </p>
          <div class="mt-1 h-1 rounded-full bg-primary/20">
            <div
              class="h-full rounded-full bg-primary"
              :style="{ width: `${Math.round(timer.fraction.value * 100)}%` }"
            />
          </div>
        </div>
        <UButton
          :label="t('training.rest.less')"
          :aria-label="t('training.rest.lessLabel')"
          color="neutral"
          variant="soft"
          size="sm"
          @click="timer.add(-15)"
        />
        <UButton
          :label="t('training.rest.more')"
          :aria-label="t('training.rest.moreLabel')"
          color="neutral"
          variant="soft"
          size="sm"
          @click="timer.add(15)"
        />
        <UButton
          :label="t('training.rest.skip')"
          color="neutral"
          variant="ghost"
          size="sm"
          @click="timer.stop()"
        />
      </template>
      <p
        v-else
        class="flex-1 py-1 font-medium text-highlighted"
      >
        {{ t('training.rest.over') }}
      </p>
    </div>
  </div>
</template>
