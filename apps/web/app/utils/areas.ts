import type { Area } from '@baseline/shared'

/**
 * The four areas, in the order they are always shown, each with its colour.
 *
 * The colours are four slots of a categorical palette checked for colour-blind safety in this
 * order, for the light and the dark surface (the values live in assets/css/main.css as
 * --area-*). Three of them are too light to read as text on white, so a colour only ever fills a
 * mark (a bar, a dot); the name and the numbers next to it stay in the normal text colour.
 */
export const AREA_ORDER: readonly Area[] = ['strength', 'nutrition', 'mind', 'organisation']

export const AREA_ICONS: Record<Area, string> = {
  strength: 'i-lucide-dumbbell',
  nutrition: 'i-lucide-apple',
  mind: 'i-lucide-brain',
  organisation: 'i-lucide-calendar-check'
}

export const areaColor = (area: Area): string => `var(--area-${area})`
