<script setup lang="ts">
/** A conversation: what was said, the answer as it is written, proposals as cards, and a place to go on. */
const { t } = useI18n()
const toast = useToast()
const route = useRoute()
const store = useAssistantStore()

useHead({ title: () => `${store.conversation?.title ?? t('assistant.title')} · ${t('app.name')}` })

const id = computed(() => String(route.params.id))
const errorKey = ref<string | null>(null)

async function load() {
  errorKey.value = null
  try {
    await store.open(id.value)
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  }
}

onMounted(() => {
  // Just begun on the front page: the first answer is already on its way.
  if (store.messages.length === 0 || store.writing === null) void load()
  if (!store.state) void store.loadState()
})
onBeforeUnmount(() => store.leave())

useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible' && store.writing === null && !store.failure) void load()
})

const closed = computed(() => store.conversation !== null && !store.conversation.open)
/** Any word of danger in the conversation keeps the numbers on the screen. */
const crisis = computed(() => store.writing?.crisis === true || store.messages.some(message => message.crisis))

const activity = computed(() => {
  const tool = store.writing?.tool
  if (!tool) return t('assistant.writing.thinking')
  return t(tool.startsWith('propose_') ? 'assistant.writing.proposing' : tool === 'show_crisis_resources' ? 'assistant.writing.thinking' : 'assistant.writing.looking')
})

// The newest words stay in view, unless the person scrolled up to read.
const end = useTemplateRef<HTMLElement>('end')
const atEnd = ref(true)
useEventListener(window, 'scroll', () => {
  atEnd.value = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160
}, { passive: true })
watch(
  () => [store.messages.length, store.writing?.text, store.writing?.actions.length],
  async () => {
    if (!atEnd.value) return
    await nextTick()
    end.value?.scrollIntoView({ block: 'end' })
  }
)

function send(text: string) {
  atEnd.value = true
  void store.ask(text)
}

const removing = ref(false)

async function remove() {
  try {
    await store.removeConversation(id.value)
    await navigateTo('/assistant')
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    removing.value = false
  }
}
</script>

<template>
  <div>
    <div class="mb-3 flex items-center justify-between gap-2">
      <UButton
        to="/assistant"
        :label="t('assistant.title')"
        icon="i-lucide-chevron-left"
        color="neutral"
        variant="link"
        class="-ml-2.5"
      />
      <UButton
        v-if="store.conversation"
        icon="i-lucide-trash-2"
        color="neutral"
        variant="ghost"
        :aria-label="t('assistant.remove.open')"
        @click="removing = true"
      />
    </div>

    <UAlert
      v-if="errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void load() }]"
    />

    <ol
      class="grid gap-5"
      :aria-label="t('assistant.conversation')"
    >
      <li
        v-for="message in store.messages"
        :key="message.id"
        class="grid gap-3"
        :class="message.role === 'user' ? 'justify-items-end' : 'justify-items-start'"
      >
        <p
          v-if="message.text"
          class="max-w-full wrap-break-word whitespace-pre-line"
          :class="message.role === 'user' ? 'rounded-2xl bg-elevated px-4 py-2.5 text-highlighted sm:max-w-[85%]' : 'text-default'"
        >
          <span class="sr-only">{{ t(`assistant.from.${message.role}`) }}</span>{{ message.text }}
        </p>
        <AssistantActionCard
          v-for="action in message.actions"
          :key="action.id"
          :action="action"
        />
        <p
          v-if="message.stopped"
          class="text-sm text-muted"
        >
          {{ t(`assistant.stopped.${message.stopped}`) }}
        </p>
      </li>

      <li
        v-if="store.writing"
        class="grid justify-items-start gap-3"
      >
        <p
          v-if="store.writing.text"
          class="max-w-full wrap-break-word whitespace-pre-line text-default"
        >
          {{ store.writing.text }}
        </p>
        <AssistantActionCard
          v-for="action in store.writing.actions"
          :key="action.id"
          :action="action"
        />
        <p
          v-if="!store.writing.text || store.writing.tool"
          class="flex items-center gap-2 text-sm text-muted"
          role="status"
        >
          <UIcon
            name="i-lucide-loader-circle"
            class="size-4 animate-spin motion-reduce:animate-none"
          />
          {{ activity }}
        </p>
      </li>
    </ol>

    <!-- Shown by the app itself, at once, whatever the assistant answers. -->
    <section
      v-if="crisis"
      class="mt-6"
      :aria-label="t('assistant.crisis.title')"
    >
      <h2 class="text-lg font-medium text-highlighted">
        {{ t('assistant.crisis.title') }}
      </h2>
      <p class="mt-1 mb-4 text-default">
        {{ t('assistant.crisis.body') }}
      </p>
      <CrisisLines />
    </section>

    <UAlert
      v-if="store.failure || store.unanswered"
      color="neutral"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="store.failure ? t(store.failure) : t('assistant.unanswered')"
      :actions="store.unanswered && !closed ? [{ label: t('assistant.askAgain'), color: 'neutral', variant: 'outline', onClick: () => void store.retry() }] : []"
      class="mt-5"
    />

    <div
      v-if="closed"
      class="mt-6 grid justify-items-start gap-3"
    >
      <p class="text-sm text-muted">
        {{ t('assistant.closed') }}
      </p>
      <UButton
        to="/assistant"
        :label="t('assistant.startNew')"
        icon="i-lucide-plus"
      />
    </div>
    <div
      v-else
      class="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 mt-6 bg-default pt-2 pb-3 lg:bottom-0"
    >
      <AssistantComposer
        :placeholder="t('assistant.composer.next')"
        :disabled="store.writing !== null"
        @send="send"
      />
      <p class="mt-2 text-xs text-muted">
        {{ t('assistant.notAPerson') }}
        <NuxtLink
          to="/help"
          class="underline decoration-1 underline-offset-2"
        >{{ t('assistant.helpLink') }}</NuxtLink>
      </p>
    </div>
    <div ref="end" />

    <UModal
      v-model:open="removing"
      :title="t('assistant.remove.title')"
      :description="t('assistant.remove.body')"
    >
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="removing = false"
          />
          <UButton
            :label="t('assistant.remove.confirm')"
            color="error"
            @click="remove"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
