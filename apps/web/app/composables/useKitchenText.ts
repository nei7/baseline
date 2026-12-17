import type { Measure } from '@baseline/shared'

const PARTS: Record<string, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' }

/** Amounts as a person says them in a kitchen: "220 g · 4 sztuki", "15 g · 1½ łyżki". */
export function useKitchenText() {
  const { t } = useI18n()

  function countText(count: number): string {
    const whole = Math.floor(count)
    const part = PARTS[count - whole]
    if (part === undefined) return formatDecimal(count)
    return whole === 0 ? part : `${whole}${part}`
  }

  const measureText = ({ count, unit }: Measure) => `${countText(count)} ${t(`recipes.units.${unit}`, count)}`
  const gramsText = (grams: number) => (grams >= 1000 ? `${formatDecimal(grams / 1000)} kg` : `${formatDecimal(grams, 1)} g`)
  const amountText = ({ grams, measure }: { grams: number | null, measure: Measure | null }) =>
    [grams === null ? null : gramsText(grams), measure ? measureText(measure) : null].filter(Boolean).join(' · ')

  /** How long something takes; half a minute is written as one. */
  const timeText = (minutes: number) => (Number.isInteger(minutes) ? formatMinutes(minutes) : `${formatDecimal(minutes)} min`)

  return { measureText, gramsText, amountText, timeText }
}
