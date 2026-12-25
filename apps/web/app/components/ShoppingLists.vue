<script setup lang="ts">
/** The shopping lists: which one is open, and beginning, naming and removing them. The main one always stays. */
const { t } = useI18n()
const router = useRouter()
const store = useShoppingStore()

const MAIN = 'main'
const items = computed(() => [{ label: t('shopping.lists.main'), value: MAIN }, ...store.lists.map(({ id, name }) => ({ label: name, value: id }))])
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
  <div class="flex flex-wrap items-center gap-2">
    <USelect
      v-if="store.lists.length > 0"
      :model-value="store.current ?? MAIN"
      :items="items"
      :aria-label="t('shopping.lists.which')"
      class="min-w-0 flex-1 sm:max-w-xs"
      @update:model-value="show($event === MAIN ? null : $event)"
    />
    <UDropdownMenu
      v-if="opened"
      :items="actions"
    >
      <UButton
        icon="i-lucide-ellipsis"
        color="neutral"
        variant="ghost"
        :aria-label="t('shopping.lists.more', { name: opened.name })"
      />
    </UDropdownMenu>
    <UButton
      :label="t('shopping.lists.new')"
      icon="i-lucide-list-plus"
      color="neutral"
      variant="outline"
      @click="ask('new')"
    />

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
