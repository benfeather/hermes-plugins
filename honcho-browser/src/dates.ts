/** How the page shows an instant: the user's medium date and short time. */
export const DATE_TIME = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

/** How the page shows a day: the user's medium date. */
export const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
