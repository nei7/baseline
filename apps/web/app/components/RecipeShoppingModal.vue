<script setup lang="ts">
import { type RecipeIngredient, TAP_WATER, kitchenName, scaleAmount } from '@baseline/shared'

/** Which ingredients have to be bought: everything, minus what is at home already. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ ingredients: RecipeIngredient[], factor: number }>()

const { t } = useI18n()
const toast = useToast()
const shopping = useShoppingStore()
const { amountText } = useKitchenText()

const rows = computed(() =>
  props.ingredients
    .filter(ingredient => ingredient.name !== TAP_WATER)
    .map(({ foodId, name, category, grams, measure }) => ({ foodId, category, name: kitchenName(name), ...scaleAmount({ grams, measure }, props.factor) }))
)
const atHome = ref<number[]>([])
const saving = ref(false)

watch(open, (isOpen) => {
  if (isOpen) atHome.value = []
})

const wanted = computed(() => rows.value.filter((_, index) => !atHome.value.includes(index)))

async function save() {
  saving.value = true
  try {
    await shopping.addFoods(wanted.value)
    open.value = false
    toast.add({ title: t('recipes.buy.added'), icon: 'i-lucide-check', actions: [{ label: t('recipes.buy.open'), color: 'neutral', variant: 'outline', onClick: () => void navigateTo('/nutrition/shopping') }] })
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
      <ul class="divide-y divide-default">
        <li
          v-for="(row, index) in rows"
          :key="index"
          class="py-2.5"
        >
          <UCheckbox
            :model-value="!atHome.includes(index)"
            :label="row.name"
            :description="amountText(row)"
            @update:model-value="atHome = $event === true ? atHome.filter(other => other !== index) : [...atHome, index]"
          />
          <OfferMatches
            v-if="!atHome.includes(index)"
            :name="row.name"
            class="mt-1 pl-6"
          />
        </li>
      </ul>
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
