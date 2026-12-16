import { polishPlural } from '../app/utils/plural'

export default defineI18nConfig(() => ({
  legacy: false,
  fallbackLocale: 'pl',
  pluralRules: {
    // Messages with a count have three forms: "1 dzień | 2 dni | 5 dni".
    pl: polishPlural
  }
}))
