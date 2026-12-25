export default defineAppConfig({
  ui: {
    colors: {
      // A calm interface: one quiet accent, neutral greys everywhere else. The four areas get
      // their own colours where they are shown side by side (see utils/areas.ts).
      primary: 'teal',
      neutral: 'zinc'
    },
    // With a long body the heading would be squeezed, and its words cut.
    modal: { slots: { header: 'shrink-0', footer: 'shrink-0' } }
  }
})
