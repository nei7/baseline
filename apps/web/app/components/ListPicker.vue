<script setup lang="ts">
/**
 * Which shopping list: the main one, one with a name, or a new one that is named here and begun when
 * the things are put on it.
 */
const listId = defineModel<string | null>({ required: true })

const { t } = useI18n()
const shopping = useShoppingStore()

const MAIN = 'main'
const NEW = 'new'
const picked = ref<string>(listId.value ?? MAIN)
const name = ref('')
const problem = ref<string | null>(null)

const items = computed(() => [
  { label: t('shopping.lists.main'), value: MAIN },
  ...shopping.lists.map(list => ({ label: list.name, value: list.id })),
  { label: t('shopping.lists.new'), value: NEW }
])

watch(picked, (value) => {
  problem.value = null
  if (value !== NEW) listId.value = value === MAIN ? null : value
})

/** The one that is open is known only once the lists are. */
watch(listId, (id) => {
  if (picked.value !== NEW) picked.value = id ?? MAIN
})

/** The list to put things on; one that was only named is begun now. undefined when it still needs a name. */
async function settle(): Promise<string | null | undefined> {
  if (picked.value !== NEW) return listId.value
  if (name.value.trim() === '') {
    problem.value = t('shopping.lists.nameRequired')
    return undefined
  }
  // The model tells its new value only once the parent has it, so the id is kept here.
  const id = await shopping.begin(name.value.trim())
  name.value = ''
  listId.value = id
  picked.value = id
  return id
}

defineExpose({ settle })
</script>

<template>
  <div class="grid gap-3">
    <URadioGroup
      v-model="picked"
      :legend="t('shopping.lists.which')"
      :items="items"
      variant="card"
      :ui="{ fieldset: 'grid grid-cols-2 gap-2' }"
    />
    <UFormField
      v-if="picked === NEW"
      :label="t('shopping.lists.name')"
      :error="problem ?? undefined"
    >
      <UInput
        v-model="name"
        maxlength="60"
        autocomplete="off"
        class="w-full"
      />
    </UFormField>
  </div>
</template>
