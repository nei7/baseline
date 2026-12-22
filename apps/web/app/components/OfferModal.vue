<script setup lang="ts">
import { type Offer, type OfferInput, newId } from '@baseline/shared'
import type { OfferFields } from '~/components/OfferForm.vue'

/** The form of an offer: a new one, or one to change. */
const { t } = useI18n()
const toast = useToast()
const offers = useOffersStore()
const shops = useShopsStore()

const open = ref(false)
/** null: a new one. */
const editing = ref<Offer | null>(null)
const id = ref('')
const saving = ref(false)

function edit(offer: Offer | null) {
  editing.value = offer
  id.value = offer?.id ?? newId()
  open.value = true
}
defineExpose({ edit })

async function save(offer: OfferFields) {
  saving.value = true
  try {
    // The form gives no offer without its days unless it is one of a leaflet.
    await offers.save([{ id: id.value, offer: offer as OfferInput }])
    open.value = false
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="editing ? t('offers.form.change') : t('offers.form.new')"
    :description="t('offers.form.lead')"
  >
    <template #body>
      <OfferForm
        :key="id"
        :initial="editing ?? undefined"
        :chains="shops.chains"
        :loading="saving"
        @submit="save"
        @cancel="open = false"
      />
    </template>
  </UModal>
</template>
