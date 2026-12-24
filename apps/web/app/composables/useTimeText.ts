/** The words that the rules of the page „Czas” name, as text: the message under the key, with what goes into it. */
export function useTimeText() {
  const { t } = useI18n()

  return ({ key, named, count }: TimeWords): string => (count === null ? t(key, named) : t(key, named, count))
}
