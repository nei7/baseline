<script setup lang="ts">
/**
 * The shell of the app for a logged-in person: a sidebar on a wide screen, a tab bar at the
 * bottom on a phone, where the thumb is.
 */
const { t } = useI18n()
const route = useRoute()
const session = useSessionStore()
const assistant = useAssistantStore()

// Whether there is an assistant at all depends on the server: without a key nothing points to it.
onMounted(() => void assistant.loadState())

const links = computed(() => ({
  today: { label: t('nav.today'), icon: 'i-lucide-sun', to: '/' },
  plan: { label: t('nav.plan'), icon: 'i-lucide-calendar-check', to: '/plan' },
  habits: { label: t('nav.habits'), icon: 'i-lucide-repeat', to: '/habits' },
  training: { label: t('nav.training'), icon: 'i-lucide-dumbbell', to: '/training' },
  nutrition: { label: t('nav.nutrition'), icon: 'i-lucide-utensils', to: '/nutrition' },
  mind: { label: t('nav.mind'), icon: 'i-lucide-brain', to: '/mind' },
  progress: { label: t('nav.progress'), icon: 'i-lucide-chart-no-axes-column', to: '/progress' },
  assistant: { label: t('nav.assistant'), icon: 'i-lucide-sparkles', to: '/assistant' },
  settings: { label: t('nav.settings'), icon: 'i-lucide-settings', to: '/settings' }
}))

/**
 * The tabs at the bottom of a phone: five, which is what fits a thumb. Habits are ticked off on
 * the first screen and have their list one tap from there, so they give their place to the plan.
 */
const modules = computed(() => [links.value.today, links.value.plan, links.value.training, links.value.nutrition, links.value.mind])
/** The sidebar of a wide screen has room for everything. */
const items = computed(() => [links.value.today, links.value.plan, links.value.habits, links.value.training, links.value.nutrition, links.value.mind, links.value.progress, ...(assistant.state?.available ? [links.value.assistant] : []), links.value.settings])

const isActive = (to: string) => (to === '/' ? route.path === '/' : route.path.startsWith(to))
</script>

<template>
  <div class="min-h-dvh lg:flex">
    <aside class="hidden border-r border-default lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col">
      <NuxtLink
        to="/"
        class="flex h-16 items-center gap-2.5 px-5"
      >
        <AppLogo class="size-7" />
        <span class="font-semibold tracking-tight text-highlighted">{{ t('app.name') }}</span>
      </NuxtLink>

      <nav
        :aria-label="t('nav.main')"
        class="flex-1 overflow-y-auto px-3 py-2"
      >
        <UNavigationMenu
          orientation="vertical"
          :items="items"
        />
      </nav>

      <div class="grid gap-1 border-t border-default p-3">
        <UButton
          to="/help"
          :label="t('nav.help')"
          icon="i-lucide-life-buoy"
          color="neutral"
          variant="ghost"
          class="justify-start"
        />
        <p
          v-if="session.me"
          class="truncate px-2.5 py-1 text-sm text-muted"
        >
          {{ session.me.profile?.displayName ?? session.me.user.name }}
        </p>
      </div>
    </aside>

    <div class="min-w-0 flex-1">
      <!--
        On a phone the tabs are taken by what is done every day. Help in a crisis sits up here,
        named in words and on every screen; the settings are next to it.
      -->
      <header class="flex h-12 items-center justify-between px-4 lg:hidden">
        <NuxtLink
          to="/"
          class="flex items-center gap-2"
        >
          <AppLogo class="size-6" />
          <span class="font-semibold tracking-tight text-highlighted">{{ t('app.name') }}</span>
        </NuxtLink>
        <div class="flex items-center gap-1">
          <UButton
            v-if="assistant.state?.available"
            to="/assistant"
            icon="i-lucide-sparkles"
            color="neutral"
            variant="ghost"
            :aria-label="t('nav.assistant')"
          />
          <UButton
            to="/help"
            :label="t('nav.helpShort')"
            icon="i-lucide-life-buoy"
            color="neutral"
            variant="ghost"
            size="sm"
          />
          <UButton
            to="/settings"
            icon="i-lucide-settings"
            color="neutral"
            variant="ghost"
            :aria-label="t('nav.settings')"
          />
        </div>
      </header>
      <UAlert
        v-if="session.stale"
        color="warning"
        variant="subtle"
        icon="i-lucide-wifi-off"
        :title="t('errors.offlineTitle')"
        :description="t('errors.network')"
        class="rounded-none"
      />
      <!-- The bottom padding keeps the last element clear of the tab bar on a phone. -->
      <main class="mx-auto w-full max-w-3xl px-4 pt-3 pb-28 sm:px-6 lg:pt-10 lg:pb-12">
        <slot />
      </main>
    </div>

    <nav
      :aria-label="t('nav.main')"
      class="fixed inset-x-0 bottom-0 z-40 border-t border-default bg-default/90 pb-safe backdrop-blur lg:hidden"
    >
      <ul class="mx-auto flex max-w-3xl">
        <li
          v-for="item in modules"
          :key="item.to"
          class="flex-1"
        >
          <NuxtLink
            :to="item.to"
            :aria-current="isActive(item.to) ? 'page' : undefined"
            class="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium"
            :class="isActive(item.to) ? 'text-primary' : 'text-muted'"
          >
            <UIcon
              :name="item.icon"
              class="size-5.5"
            />
            {{ item.label }}
          </NuxtLink>
        </li>
      </ul>
    </nav>

    <!-- A pot on the stove does not care which screen is open. -->
    <KitchenTimers />

    <!-- The windows of the plan, opened from any list of it. -->
    <PlanDialogs />
  </div>
</template>
