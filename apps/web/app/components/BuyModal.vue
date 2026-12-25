<script setup lang="ts">
import type { WantedFood } from '@baseline/shared'

/** Which of the ingredients have to be bought: everything, minus what is at home already, and the list they go on. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{
  /** Each food once. */
  rows: WantedFood[]
}>()

const { t } = useI18n()
const toast = useToast()
const shopping = useShoppingStore()
const { amountText } = useKitchenText()

/** By their foods: the rows may change while the window is open. */
const atHome = ref<string[]>([])
const saving = ref(false)
const listId = ref<string | null>(null)
const picker = useTemplateRef('picker')

watch(open, (isOpen) => {
  if (!isOpen) return
  atHome.value = []
  void shopping.load().then(() => (listId.value = shopping.current))
}, { immediate: true })

const wanted = computed(() => props.rows.filter(({ foodId }) => !atHome.value.includes(foodId)))

async function save() {
  saving.value = true
  try {
    const to = await picker.value?.settle()
    if (to === undefined) return
    await shopping.addFoods(wanted.value, to)
    open.value = false
    toast.add({ title: t('recipes.buy.added'), icon: 'i-lucide-check', actions: [{ label: t('recipes.buy.open'), color: 'neutral', variant: 'outline', onClick: () => void navigateTo({ path: '/nutrition/shopping', query: { list: to ?? 'main' } }) }] })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('recipes.buy.title')"
    :description="t('recipes.buy.lead')"
  >
    <template #body>
      <!-- What the rows depend on, when there is something to choose. -->
      <slot />
      <ul class="divide-y divide-default">
        <li
          v-for="row in rows"
          :key="row.foodId"
          class="py-2.5"
        >
          <UCheckbox
            :model-value="!atHome.includes(row.foodId)"
            :label="row.name"
            :description="amountText(row)"
            @update:model-value="atHome = $event === true ? atHome.filter(other => other !== row.foodId) : [...atHome, row.foodId]"
          />
          <OfferMatches
            v-if="!atHome.includes(row.foodId)"
            :name="row.name"
            class="mt-1 pl-6"
          />
        </li>
      </ul>
      <ListPicker
        ref="picker"
        v-model="listId"
        class="mt-4"
      />
    </template>
    <template #footer>
      <UButton
        :label="t('recipes.buy.confirm')"
        icon="i-lucide-shopping-basket"
        :loading="saving"
        :disabled="wanted.length === 0"
        class="ml-auto"
        @click="save"
      />
    </template>
  </UModal>
</template>
