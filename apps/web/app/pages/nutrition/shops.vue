<script setup lang="ts">
import type { Shop } from '@baseline/shared'

/** The shops a person goes to, and a way to find more of them. */
const { t } = useI18n()
const toast = useToast()
const store = useShopsStore()
const { hoursText, mapUrl } = useShopText()

useHead({ title: () => `${t('shops.title')} · ${t('app.name')}` })

onMounted(() => void store.load())

const removing = ref<string | null>(null)

async function remove(shop: Shop) {
  removing.value = shop.id
  try {
    await store.remove(shop.id)
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    removing.value = null
  }
}
</script>

<template>
  <div>
    <UButton
      to="/nutrition"
      :label="t('nutrition.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader
      :title="t('shops.title')"
      :description="t('shops.lead')"
    />

    <div class="grid gap-8">
      <UAlert
        v-if="store.errorKey"
        color="error"
        variant="subtle"
        icon="i-lucide-wifi-off"
        :title="t(store.errorKey)"
        :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void store.load() }]"
      />
      <USkeleton
        v-else-if="!store.loaded"
        class="h-24 rounded-lg"
      />
      <section
        v-else-if="store.items.length > 0"
        :aria-label="t('shops.mine')"
      >
        <h2 class="font-medium text-highlighted">
          {{ t('shops.mine') }}
        </h2>
        <ul class="mt-1 divide-y divide-default">
          <li
            v-for="shop in store.items"
            :key="shop.id"
            class="flex items-start justify-between gap-3 py-3"
          >
            <div class="min-w-0">
              <a
                :href="mapUrl(shop.sourceId)"
                target="_blank"
                rel="noopener noreferrer"
                class="font-medium text-highlighted underline decoration-1 underline-offset-2"
              >{{ shop.name }}</a>
              <p
                v-if="shop.address"
                class="text-sm text-muted"
              >
                {{ shop.address }}
              </p>
              <p
                v-if="hoursText(shop.openingHours)"
                class="text-sm text-muted tabular-nums"
              >
                {{ hoursText(shop.openingHours) }}
              </p>
              <UButton
                :to="{ path: '/nutrition/offers/new', query: { chain: shop.chain } }"
                :label="t('shops.leaflet')"
                :aria-label="t('shops.leafletNamed', { name: shop.name })"
                icon="i-lucide-newspaper"
                color="neutral"
                variant="link"
                size="sm"
                class="mt-1 px-0"
              />
            </div>
            <UButton
              icon="i-lucide-x"
              color="neutral"
              variant="ghost"
              :loading="removing === shop.id"
              :aria-label="t('shops.remove', { name: shop.name })"
              @click="remove(shop)"
            />
          </li>
        </ul>
      </section>

      <ShopFinder />
    </div>
  </div>
</template>
