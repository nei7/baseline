declare module '#app' {
  interface PageMeta {
    /** Can be opened without logging in. */
    public?: boolean
    /** Only for people who are not logged in (login, registration); others are sent to the start page. */
    guestOnly?: boolean
    /** Uses the width of a large screen: for cards side by side, not for text. */
    wide?: boolean
  }
}

export {}
