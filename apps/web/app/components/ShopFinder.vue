<script setup lang="ts">
import type { NearbyShop, NearbyShops, Place } from '@baseline/shared'

/** Finds shops around a place that was typed in, or around where the person is. The place is kept nowhere. */
const { t, d } = useI18n()
const toast = useToast()
const store = useShopsStore()
const { distanceText, hoursText, mapUrl } = useShopText()

const query = ref('')
const places = ref<Place[] | null>(null)
const centre = ref<Place | null>(null)
const found = ref<NearbyShops | null>(null)
const radius = ref(2000)
const searching = ref(false)
const locating = ref(false)
/** Why nothing was found. */
const problem = ref<string | null>(null)

const RADII = [1000, 2000, 5000, 10_000]
const radiusItems = computed(() => RADII.map(value => ({ label: t('shops.find.within', { distance: distanceText(value) }), value })))

/** A later search must not be overwritten by the answer to an earlier one. */
let asked = 0

async function look(at: Place) {
  const mine = ++asked
  centre.value = at
  searching.value = true
  problem.value = null
  try {
    const answer = await store.nearby({ lat: at.lat, lon: at.lon, radiusM: radius.value })
    if (mine === asked) found.value = answer
  } catch (error) {
    if (mine === asked) problem.value = t(problemMessageKey(error))
  } finally {
    if (mine === asked) searching.value = false
  }
}

watch(radius, () => {
  if (centre.value) void look(centre.value)
})

async function search() {
  const typed = query.value.trim()
  if (typed.length < 2) return
  const mine = ++asked
  searching.value = true
  problem.value = null
  found.value = null
  centre.value = null
  places.value = null
  try {
    const answer = await store.places(typed)
    if (mine !== asked) return
    if (answer.length === 0) problem.value = t('shops.find.noPlace')
    else if (answer.length === 1) await look(answer[0]!)
    else places.value = answer
  } catch (error) {
    if (mine === asked) problem.value = t(problemMessageKey(error))
  } finally {
    if (mine === asked) searching.value = false
  }
}

/** About a hundred metres: enough to find a shop by, and no more than has to be said. */
const rounded = (degrees: number) => Math.round(degrees * 1000) / 1000

function locate() {
  locating.value = true
  problem.value = null
  places.value = null
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      locating.value = false
      void look({ label: t('shops.find.here'), lat: rounded(coords.latitude), lon: rounded(coords.longitude) })
    },
    () => {
      locating.value = false
      problem.value = t('shops.find.noLocation')
    },
    { timeout: 15_000, maximumAge: 300_000 }
  )
}

// ---- what was found ---------------------------------------------------------------------------

const mine = computed(() => new Set(store.items.map(shop => shop.sourceId)))
const saving = ref<string | null>(null)

async function add(shop: NearbyShop) {
  saving.value = shop.sourceId
  try {
    await store.add(shop)
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = null
  }
}

type Kind = NearbyShop['kind']
/** Leaflets come from supermarkets, so those are shown first when there are any. */
const kind = ref<Kind>('supermarket')
const ofKind = (which: Kind) => found.value?.items.filter(shop => shop.kind === which) ?? []
const kinds = computed(() => (['supermarket', 'convenience'] as const).map(value => ({ label: t(`shops.kinds.${value}`, { n: ofKind(value).length }), value })))
const shown = computed(() => ofKind(kind.value))

watch(found, () => (kind.value = ofKind('supermarket').length > 0 || ofKind('convenience').length === 0 ? 'supermarket' : 'convenience'))

const asOf = computed(() => (found.value ? d(new Date(`${found.value.asOf}T12:00:00Z`), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : null))
</script>

<template>
  <section
    class="grid gap-4"
    :aria-label="t('shops.find.title')"
  >
    <div>
      <h2 class="font-medium text-highlighted">
        {{ t('shops.find.title') }}
      </h2>
      <p class="mt-1 text-sm text-muted">
        {{ t('shops.find.lead') }}
      </p>
    </div>

    <form
      class="flex gap-2"
      novalidate
      @submit.prevent="search"
    >
      <UInput
        v-model="query"
        :placeholder="t('shops.find.placeholder')"
        :aria-label="t('shops.find.placeholder')"
        maxlength="80"
        autocomplete="off"
        enterkeyhint="search"
        class="min-w-0 flex-1"
      />
      <UButton
        type="submit"
        icon="i-lucide-search"
        :label="t('shops.find.search')"
        :loading="searching"
      />
    </form>
    <div class="flex flex-wrap items-center gap-2">
      <UButton
        :label="t('shops.find.locate')"
        icon="i-lucide-locate-fixed"
        color="neutral"
        variant="outline"
        :loading="locating"
        @click="locate"
      />
      <USelect
        v-model="radius"
        :items="radiusItems"
        :aria-label="t('shops.find.radius')"
        class="w-36"
      />
    </div>

    <UAlert
      v-if="problem"
      color="neutral"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="problem"
    />

    <div v-if="places && !centre">
      <h3 class="text-sm font-medium text-muted">
        {{ t('shops.find.which') }}
      </h3>
      <div class="mt-2 flex flex-wrap gap-2">
        <UButton
          v-for="place in places"
          :key="place.label"
          :label="place.label"
          color="neutral"
          variant="outline"
          @click="look(place)"
        />
      </div>
    </div>

    <div v-if="found && centre">
      <h3 class="text-sm font-medium text-muted">
        {{ t('shops.find.near', { place: centre.label }) }}
      </h3>
      <p
        v-if="found.items.length === 0"
        class="mt-2 text-sm text-muted"
      >
        {{ t('shops.find.none') }}
      </p>
      <UTabs
        v-else
        v-model="kind"
        :items="kinds"
        :content="false"
        class="mt-2 w-full"
      />
      <ul class="mt-1 divide-y divide-default">
        <li
          v-for="shop in shown"
          :key="shop.sourceId"
          class="flex items-center justify-between gap-3 py-3"
        >
          <div class="min-w-0">
            <a
              :href="mapUrl(shop.sourceId)"
              target="_blank"
              rel="noopener noreferrer"
              class="font-medium text-highlighted underline decoration-1 underline-offset-2"
            >{{ shop.name }}</a>
            <p class="text-sm text-muted tabular-nums">
              {{ [distanceText(shop.distanceM), shop.address].filter(Boolean).join(' · ') }}
            </p>
            <p
              v-if="hoursText(shop.openingHours)"
              class="text-sm text-muted tabular-nums"
            >
              {{ hoursText(shop.openingHours) }}
            </p>
          </div>
          <UButton
            :label="mine.has(shop.sourceId) ? t('shops.find.added') : t('shops.find.add')"
            :icon="mine.has(shop.sourceId) ? 'i-lucide-check' : 'i-lucide-plus'"
            :aria-label="mine.has(shop.sourceId) ? t('shops.find.addedNamed', { name: shop.name }) : t('shops.find.addNamed', { name: shop.name })"
            :disabled="mine.has(shop.sourceId)"
            :loading="saving === shop.sourceId"
            color="neutral"
            variant="outline"
            size="sm"
            @click="add(shop)"
          />
        </li>
      </ul>
    </div>

    <p class="text-xs text-muted">
      {{ t('shops.source') }}
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
        class="underline decoration-1 underline-offset-2"
      >{{ t('shops.attribution') }}</a><template v-if="asOf">
        · {{ t('shops.asOf', { date: asOf }) }}
      </template>
    </p>
  </section>
</template>
