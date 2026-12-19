/**
 * Where a person in crisis can get help right now. The app shows it in a conversation with the
 * assistant as soon as somebody writes of suicide or of hurting themselves, whatever the model
 * answers. It ships with the app, so it is there without a connection.
 *
 * Every entry was checked against the operator's own site on the date below. Check again before
 * changing anything here, and update the date. Texts are in the app's translation files under
 * `help.lines.<key>`.
 */
export interface CrisisLine {
  key: string
  /** As dialled. */
  phone: string
  /** As shown. */
  phoneLabel: string
  url: string
  /** Free and open 24 hours a day, 7 days a week. */
  alwaysOn: boolean
}

export interface CrisisResources {
  country: string
  verifiedOn: string
  emergencyNumber: string
  lines: CrisisLine[]
}

export const CRISIS_RESOURCES_PL: CrisisResources = {
  country: 'PL',
  verifiedOn: '2026-12-16',
  emergencyNumber: '112',
  lines: [
    // 116sos.pl: "dostępny 24/7", "Bezpłatne"; chat available on the site.
    { key: 'adults116123', phone: '116123', phoneLabel: '116 123', url: 'https://116sos.pl/', alwaysOn: true },
    // gov.pl and pacjent.gov.pl: free, 24 hours a day, 7 days a week; run by Fundacja Itaka.
    { key: 'itaka', phone: '800702222', phoneLabel: '800 70 2222', url: 'https://centrumwsparcia.pl/', alwaysOn: true }
  ]
}
