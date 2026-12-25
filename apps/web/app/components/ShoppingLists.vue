<script setup lang="ts">
/** The shopping lists as cards: which one is open, how much each still has to buy, and beginning, naming and removing them. The main one always stays. */
const { t } = useI18n()
const router = useRouter()
const store = useShoppingStore()

const MAIN = 'main'
const cards = computed(() => [{ id: null, name: t('shopping.lists.main') }, ...store.lists].map(({ id, name }) => ({ id, name, waiting: store.waitingOn(id), isOpen: id === store.current })))
const opened = computed(() => store.lists.find(({ id }) => id === store.current) ?? null)

async function show(id: string | null) {
  await store.open(id)
  await router.replace({ query: { list: id ?? MAIN } })
}

// ---- naming, a new one or the open one --------------------------------------------------------

const naming = ref<'new' | 'open' | null>(null)
const name = ref('')
const problem = ref<string | null>(null)
const namingOpen = computed({
  get: () => naming.value !== null,
  set: (open) => {
    if (!open) naming.value = null
  }
})

function ask(what: 'new' | 'open') {
  name.value = what === 'open' ? (opened.value?.name ?? '') : ''
  problem.value = null
  naming.value = what
}

async function save() {
  const [what, called] = [naming.value, name.value.trim()]
  if (called === '') {
    problem.value = t('shopping.lists.nameRequired')
    return
  }
  naming.value = null
  if (what === 'open') {
    if (opened.value) await store.rename(opened.value.id, called)
    return
  }
  // Shown at once: sending it may take as long as the connection does.
  const begun = store.begin(called)
  const fresh = store.lists.at(-1)
  if (fresh) await show(fresh.id)
  await begun
}

// ---- removing ---------------------------------------------------------------------------------

const removing = ref(false)

async function remove() {
  removing.value = false
  const { value } = opened
  if (!value) return
  const gone = store.removeList(value.id)
  await show(null)
  await gone
}

const actions = computed(() => [
  { label: t('shopping.lists.rename'), icon: 'i-lucide-pencil', onSelect: () => ask('open') },
  { label: t('shopping.lists.remove'), icon: 'i-lucide-trash-2', onSelect: () => void (removing.value = true) }
])
</script>

<template>
  <div>
    <ul
      :aria-label="t('shopping.lists.all')"
      class="grid grid-cols-2 gap-2 sm:grid-cols-3"
    >
      <li
        v-for="card in cards"
        :key="card.id ?? MAIN"
        class="relative"
      >
        <button
          type="button"
          class="h-full w-full rounded-lg border p-3 text-left focus-visible:outline-3 focus-visible:outline-primary/40"
          :class="[card.isOpen ? 'border-primary bg-primary/10' : 'border-default hover:bg-elevated', card.isOpen && card.id !== null && 'pr-11']"
          :aria-pressed="card.isOpen"
          @click="show(card.id)"
        >
          <span class="block font-medium break-words text-highlighted">{{ card.name }}</span>
          <span class="block text-sm text-muted tabular-nums">{{ card.waiting > 0 ? t('shopping.lists.waiting', { n: card.waiting }) : t('shopping.lists.nothing') }}</span>
        </button>
        <UDropdownMenu
          v-if="card.isOpen && card.id !== null"
          :items="actions"
        >
          <UButton
            icon="i-lucide-ellipsis"
            color="neutral"
            variant="ghost"
            size="sm"
            class="absolute top-2 right-2"
            :aria-label="t('shopping.lists.more', { name: card.name })"
          />
        </UDropdownMenu>
      </li>
      <li>
        <button
          type="button"
          class="flex h-full min-h-16 w-full items-center gap-2 rounded-lg border border-dashed border-accented p-3 text-left font-medium text-default hover:bg-elevated focus-visible:outline-3 focus-visible:outline-primary/40"
          @click="ask('new')"
        >
          <UIcon
            name="i-lucide-plus"
            class="size-5 shrink-0"
          />{{ t('shopping.lists.new') }}
        </button>
      </li>
    </ul>

    <UModal
      v-model:open="namingOpen"
      :title="naming === 'open' ? t('shopping.lists.rename') : t('shopping.lists.new')"
      :description="t('shopping.lists.nameLead')"
    >
      <template #body>
        <form
          class="grid gap-4"
          novalidate
          @submit.prevent="save"
        >
          <UFormField
            :label="t('shopping.lists.name')"
            :error="problem ?? undefined"
          >
            <UInput
              v-model="name"
              maxlength="60"
              autocomplete="off"
              autofocus
              class="w-full"
            />
          </UFormField>
          <UButton
            type="submit"
            :label="t('common.save')"
            class="justify-self-end"
          />
        </form>
      </template>
    </UModal>

    <UModal
      v-model:open="removing"
      :title="t('shopping.lists.removeTitle', { name: opened?.name ?? '' })"
      :description="t('shopping.lists.removeLead')"
    >
      <template #footer>
        <UButton
          :label="t('common.cancel')"
          color="neutral"
          variant="outline"
          @click="removing = false"
        />
        <UButton
          :label="t('shopping.lists.remove')"
          color="error"
          class="ml-auto"
          @click="remove"
        />
      </template>
    </UModal>
  </div>
</template>
